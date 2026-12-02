const { test } = require('node:test');
const assert = require('node:assert/strict');
for (const servico of ['pedidos', 'estoque', 'pagamento', 'notificacao'])
  for (const modo of ['sucesso', 'operacao', 'begin', 'commit', 'rollback']) {
    test(`${servico}: UoW ${modo} encerra conexão corretamente`, async () => {
      const chamadas = [];
      const conexao = {
        beginTransaction: async () => {
          chamadas.push('begin');
          if (modo === 'begin') throw new Error('begin falhou');
        },
        commit: async () => {
          chamadas.push('commit');
          if (modo === 'commit') throw new Error('commit falhou');
        },
        rollback: async () => {
          chamadas.push('rollback');
          if (modo === 'rollback') throw new Error('rollback falhou');
        },
        release: () => chamadas.push('release'),
        destroy: () => chamadas.push('destroy'),
        execute: async () => {
          chamadas.push('sql-conexao');
          return [{ insertId: 7, affectedRows: 1 }];
        },
      };
      const pool = {
        getConnection: async () => conexao,
        execute: async () => assert.fail('não usar o pool global'),
      };
      const Uow = require(
        `../src/${servico}/dist/adapters/out/unidade-de-trabalho-mysql`
      );
      const operacao = async (ctx) => {
        chamadas.push('operacao');
        if (servico === 'pedidos') {
          await ctx.pedidos.inserir({
            clienteId: 'uow',
            status: 'Aguardando pagamento',
            total: 10,
          });
          await ctx.eventos.adicionar(7, {
            evento: 'PedidoStatusAlterado',
            pedidoId: 7,
            status: 'Pago',
            data: new Date().toISOString(),
          });
        }
        if (modo === 'operacao' || modo === 'rollback')
          throw new Error('operacao falhou');
        return 42;
      };
      if (modo === 'sucesso')
        assert.equal(await new Uow({ pool }).executar(operacao), 42);
      else
        await assert.rejects(
          new Uow({ pool }).executar(operacao),
          new RegExp(modo === 'rollback' ? 'operacao falhou' : modo + ' falhou')
        );
      assert.equal(
        chamadas.at(-1),
        modo === 'rollback' ? 'destroy' : 'release'
      );
      assert.equal(
        chamadas.filter((x) => x === 'rollback').length,
        ['operacao', 'commit', 'rollback'].includes(modo) ? 1 : 0
      );
      assert.equal(
        chamadas.filter((x) => x === 'commit').length,
        ['sucesso', 'commit'].includes(modo) ? 1 : 0
      );
      if (servico === 'pedidos' && modo !== 'begin')
        assert.equal(chamadas.filter((x) => x === 'sql-conexao').length, 2);
    });
  }
test('gateway de pagamento e publicação de outbox ocorrem fora de UoW', async () => {
  const Cobrar = require('../src/pagamento/dist/application/usecases/cobrar-pedido');
  let ativa = 0;
  let outbox = [];
  let salva;
  const contexto = {
    cobrancas: {
      iniciar: async () => null,
      concluir: async (c) => {
        salva = { id: 1, status: 'aprovada', pedido_id: c.pedidoId };
        return salva;
      },
      marcarIncerta: async () => {},
    },
    eventos: {
      adicionar: async (id, key, mensagem) => {
        outbox = [{ id, routingKey: key, mensagem }];
      },
      listarPendentes: async () => outbox,
      marcarPublicado: async () => {},
    },
  };
  const unidadeDeTrabalho = {
    executar: async (operacao) => {
      ativa++;
      try {
        return await operacao(contexto);
      } finally {
        ativa--;
      }
    },
  };
  const caso = new Cobrar({
    unidadeDeTrabalho,
    gatewayPagamento: {
      autorizar: async () => {
        assert.equal(ativa, 0);
        return { aprovado: true };
      },
    },
    eventosPublicador: { publicar: async () => assert.equal(ativa, 0) },
  });
  assert.equal(
    (await caso.executar({ pedidoId: 1, valor: 10 })).status,
    'aprovado'
  );
  assert.equal(ativa, 0);
});
test('envio de notificação ocorre fora de UoW e só depois é confirmado', async () => {
  const Caso = require('../src/notificacao/dist/application/usecases/notificar-mudanca-status');
  let ativa = 0;
  const ordem = [];
  const unidadeDeTrabalho = {
    executar: async (operacao) => {
      ativa++;
      try {
        return await operacao({
          notificacoes: {
            prepararEnvio: async () => {
              ordem.push('preparar');
              return { id: 1, versao: 1 };
            },
            confirmarEnvio: async () => ordem.push('confirmar'),
          },
        });
      } finally {
        ativa--;
      }
    },
  };
  await new Caso({
    unidadeDeTrabalho,
    canalEnvio: {
      enviar: async () => {
        assert.equal(ativa, 0);
        ordem.push('enviar');
        return { ok: true };
      },
    },
  }).executar({
    evento: 'PedidoStatusAlterado',
    pedidoId: 1,
    status: 'Cancelado',
    motivo: 'pagamento recusado',
  });
  assert.deepEqual(ordem, ['preparar', 'enviar', 'confirmar']);
});
test('HTTP de estoque e pagamento ocorrem depois do commit da criação', async () => {
  const Caso = require('../src/pedidos/dist/application/usecases/finalizar-compra');
  let ativa = 0;
  const ordem = [];
  const unidadeDeTrabalho = {
    executar: async (operacao) => {
      ativa++;
      try {
        return await operacao({
          pedidos: {
            buscarProdutos: async () => [{ id: 1, nome: 'Livro', preco: 10 }],
            inserir: async () => 1,
            inserirItens: async () => {},
          },
        });
      } finally {
        ativa--;
        ordem.push('fim-uow');
      }
    },
  };
  await new Caso({
    unidadeDeTrabalho,
    estoqueApi: {
      reservar: async () => {
        assert.equal(ativa, 0);
        ordem.push('estoque');
        return { ok: true };
      },
    },
    pagamentoApi: {
      cobrar: async () => {
        assert.equal(ativa, 0);
        ordem.push('pagamento');
        return { status: 'aprovado' };
      },
    },
  }).executar({ clienteId: 'uow', itens: [{ produtoId: 1, quantidade: 1 }] });
  assert.deepEqual(ordem, ['fim-uow', 'estoque', 'pagamento']);
});
test('transações são gerenciadas somente nos adaptadores UoW', () => {
  const { readdirSync, readFileSync } = require('node:fs');
  const { join } = require('node:path');
  function files(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? ['node_modules', 'dist'].includes(e.name)
          ? []
          : files(join(dir, e.name))
        : [join(dir, e.name)]
    );
  }
  for (const s of ['gateway', 'pedidos', 'estoque', 'pagamento', 'notificacao'])
    for (const f of files(join(__dirname, '../src', s)).filter((f) =>
      f.endsWith('.ts')
    )) {
      if (f.endsWith('unidade-de-trabalho-mysql.ts')) continue;
      assert.doesNotMatch(
        readFileSync(f, 'utf8'),
        /\.(beginTransaction|commit|rollback|getConnection)\(/,
        f
      );
    }
});
