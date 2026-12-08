// Contexto de teste: somente substitutos de repositórios; rollback real é testado em integração.
const transacaoFake = (contexto) => ({
  executar: (operacao) => operacao(contexto),
});
function criarFinalizar(deps) {
  const Caso = require('../src/pedidos/dist/application/usecases/finalizar-compra');
  return new Caso({
    unidadeDeTrabalho: transacaoFake({ pedidos: deps.pedidoRepositorio }),
    estoqueApi: deps.estoqueApi,
    pagamentoApi: deps.pagamentoApi,
  });
}
function criarProcessar(deps) {
  const Caso = require('../src/pedidos/dist/application/usecases/processar-resultado-pagamento');
  return new Caso({
    unidadeDeTrabalho: transacaoFake({
      pedidos: deps.pedidoRepositorio,
      eventos: {
        adicionar: async (id, msg) =>
          deps.eventosPublicador.publicar('pedido.status.alterado', msg),
      },
    }),
  });
}
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join, resolve } = require('node:path');
const ts = require('../src/pagamento/node_modules/typescript');
const Finalizar = require('../src/pedidos/dist/application/usecases/finalizar-compra');
const ConsultarPedido = require('../src/pedidos/dist/application/usecases/consultar-pedido');
const Processar = require('../src/pedidos/dist/application/usecases/processar-resultado-pagamento');
function arquivos(pasta) {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivos(join(pasta, e.name)) : [join(pasta, e.name)]
  );
}
for (const servico of [
  'pedidos',
  'estoque',
  'pagamento',
  'notificacao',
]) {
  test(`${servico}: domínio e aplicação respeitam as dependências hexagonais`, () => {
    for (const camada of ['domain', 'application']) {
      for (const arquivo of arquivos(
        resolve(__dirname, '..', 'src', servico, camada)
      )) {
        assert.ok(arquivo.endsWith('.ts'), arquivo);
        const fonte = ts.createSourceFile(
          arquivo,
          readFileSync(arquivo, 'utf8'),
          ts.ScriptTarget.Latest,
          true
        );
        function visitar(no) {
          assert.notEqual(
            no.kind,
            ts.SyntaxKind.AnyKeyword,
            `${arquivo}: any explícito`
          );
          let dependencia;
          if (ts.isImportDeclaration(no)) dependencia = no.moduleSpecifier.text;
          if (
            ts.isImportEqualsDeclaration(no) &&
            ts.isExternalModuleReference(no.moduleReference)
          )
            dependencia = no.moduleReference.expression.text;
          if (dependencia) {
            assert.ok(
              dependencia.startsWith('.'),
              `${arquivo}: depende de biblioteca externa ${dependencia}`
            );
            assert.doesNotMatch(
              dependencia,
              /adapters|infrastructure/,
              arquivo
            );
            if (camada === 'domain')
              assert.doesNotMatch(dependencia, /application/, arquivo);
          }
          ts.forEachChild(no, visitar);
        }
        visitar(fonte);
      }
    }
  });
}

test('Pedidos consulta pedido e itens apenas para o cliente correspondente', async () => {
  let consultado;
  const caso = new ConsultarPedido({
    pedidoRepositorio: {
      buscarPorIdDoCliente: async (id, clienteId) => {
        consultado = { id, clienteId };
        return {
          id,
          cliente_id: clienteId,
          status: 'Pago',
          total: '99.95',
          criado_em: new Date('2026-11-22T10:00:00Z'),
          atualizado_em: new Date('2026-11-22T10:01:00Z'),
          itens: [
            {
              produto_id: 1,
              nome_produto: 'Teclado',
              preco_unitario: '99.95',
              quantidade: 1,
            },
          ],
        };
      },
    },
  });
  assert.deepEqual(await caso.executar(12, 'cliente-1'), {
    pedidoId: 12,
    clienteId: 'cliente-1',
    status: 'Pago',
    total: 99.95,
    criadoEm: new Date('2026-11-22T10:00:00Z'),
    atualizadoEm: new Date('2026-11-22T10:01:00Z'),
    itens: [
      {
        produtoId: 1,
        nome: 'Teclado',
        precoUnitario: 99.95,
        quantidade: 1,
      },
    ],
  });
  assert.deepEqual(consultado, { id: 12, clienteId: 'cliente-1' });
});
test('Pedidos oculta pedidos inexistentes ou de outro cliente', async () => {
  const caso = new ConsultarPedido({
    pedidoRepositorio: { buscarPorIdDoCliente: async () => null },
  });
  await assert.rejects(caso.executar(12, 'outro-cliente'), { status: 404 });
});

test('Pedidos preserva sequência REST e não altera estado pela resposta de pagamento', async () => {
  const chamadas = [];
  const caso = criarFinalizar({
    pedidoRepositorio: {
      buscarProdutos: async () => [{ id: 1, nome: 'Teclado', preco: '99.95' }],
      inserir: async () => {
        chamadas.push('pedido');
        return 7;
      },
      inserirItens: async () => {
        chamadas.push('itens');
      },
      atualizarStatus: async () => {
        throw new Error('estado síncrono não permitido');
      },
    },
    estoqueApi: {
      reservar: async () => {
        chamadas.push('reserva');
        return { ok: true };
      },
    },
    pagamentoApi: {
      cobrar: async () => {
        chamadas.push('cobrança');
        return { status: 'aprovado' };
      },
    },
  });
  assert.deepEqual(
    await caso.executar({
      clienteId: 'cliente-1',
      itens: [{ produtoId: 1, quantidade: 2 }],
    }),
    {
      pedidoId: 7,
      status: 'Aguardando pagamento',
      total: 199.9,
      pagamentoSolicitado: 'aprovado',
    }
  );
  assert.deepEqual(chamadas, ['pedido', 'itens', 'reserva', 'cobrança']);
});
test('Pedidos remove pedido quando a porta de estoque recusa e não cobra', async () => {
  let removido;
  const caso = criarFinalizar({
    pedidoRepositorio: {
      buscarProdutos: async () => [{ id: 1, nome: 'Mouse', preco: 10 }],
      inserir: async () => 7,
      inserirItens: async () => {},
      remover: async (id) => {
        removido = id;
      },
    },
    estoqueApi: {
      reservar: async () => ({ ok: false, motivo: 'estoque_insuficiente' }),
    },
    pagamentoApi: {
      cobrar: async () => {
        throw new Error('não deve cobrar');
      },
    },
  });
  await assert.rejects(
    caso.executar({
      clienteId: 'cliente-1',
      itens: [{ produtoId: 1, quantidade: 1 }],
    }),
    { status: 409 }
  );
  assert.equal(removido, 7);
});
for (const aprovado of [true, false])
  test(`Pedidos reage ao evento ${aprovado ? 'aprovado' : 'recusado'} por portas`, async () => {
    const estados = [],
      eventos = [];
    let statusAtual = 'Aguardando pagamento';
    const caso = criarProcessar({
      pedidoRepositorio: {
        buscarPorId: async () => ({ status: statusAtual }),
        atualizarStatusSePendente: async (id, status) => {
          if (statusAtual !== 'Aguardando pagamento') return false;
          statusAtual = status;
          estados.push(status);
          return true;
        },
      },
      eventosPublicador: {
        publicar: async (key, msg) => eventos.push({ key, msg }),
      },
    });
    const evento = {
      evento: aprovado ? 'PagamentoAprovado' : 'PagamentoRecusado',
      pedidoId: 7,
    };
    await caso.executar(evento);
    await caso.executar(evento);
    assert.deepEqual(estados, [aprovado ? 'Pago' : 'Cancelado']);
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0].key, 'pedido.status.alterado');
    assert.equal(eventos[0].msg.status, aprovado ? 'Pago' : 'Cancelado');
  });
