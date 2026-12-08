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
const Reservar = require('../src/estoque/dist/application/usecases/reservar-estoque');
const Aplicar = require('../src/estoque/dist/application/usecases/aplicar-resultado-pagamento');
const Cobrar = require('../src/pagamento/dist/application/usecases/cobrar-pedido');
const Notificar = require('../src/notificacao/dist/application/usecases/notificar-mudanca-status');
const Item = require('../src/estoque/dist/domain/item-estoque');
for (const dados of [
  null,
  {},
  { pedidoId: 0, itens: [] },
  { pedidoId: 1, itens: [{ produtoId: 1, quantidade: -1 }] },
  { pedidoId: 1, itens: [{ produtoId: 1, quantidade: 1.5 }] },
  { pedidoId: 1, itens: [{ produtoId: '1', quantidade: 1 }] },
])
  test(`reserva rejeita ${JSON.stringify(dados)}`, async () => {
    const caso = new Reservar({ estoqueRepositorio: {} });
    await assert.rejects(caso.executar(dados), { status: 400 });
  });
test('reserva agrupa produtos repetidos e ordena locks', async () => {
  const caso = new Reservar({
    unidadeDeTrabalho: transacaoFake({
      estoque: { reservar: async (id, itens) => ({ id, itens }) },
    }),
  });
  assert.deepEqual(
    await caso.executar({
      pedidoId: 1,
      itens: [
        { produtoId: 2, quantidade: 1 },
        { produtoId: 1, quantidade: 1 },
        { produtoId: 2, quantidade: 2 },
      ],
    }),
    {
      id: 1,
      itens: [
        { produtoId: 1, quantidade: 1 },
        { produtoId: 2, quantidade: 3 },
      ],
    }
  );
});
test('evento desconhecido não libera estoque', async () => {
  await assert.rejects(
    new Aplicar({ estoqueRepositorio: {} }).executar({
      pedidoId: 1,
      evento: 'outro',
    }),
    { status: 400 }
  );
});
test('entidade impede movimentos negativos e acima da reserva', () => {
  const item = new Item({ produtoId: 1, saldo: 2, reservado: 1 });
  assert.equal(item.podeReservar(-1), false);
  assert.throws(() => item.baixar(2));
  assert.throws(() => item.liberar(-1));
  item.baixar(1);
  assert.equal(item.saldo, 1);
  assert.equal(item.reservado, 0);
});
for (const dados of [
  null,
  {},
  { pedidoId: 1, valor: 0 },
  { pedidoId: 1, valor: NaN },
  { pedidoId: 1, valor: 1.111 },
  { pedidoId: 1, valor: 1, simularRecusa: 'true' },
])
  test(`cobrança rejeita ${JSON.stringify(dados)}`, async () => {
    await assert.rejects(new Cobrar({}).executar(dados), { status: 400 });
  });
test('falha do gateway mantém intenção incerta sem cobrança nem evento de recusa', async () => {
  let incerta = false;
  let finalizou = false;
  const caso = new Cobrar({
    unidadeDeTrabalho: transacaoFake({
      cobrancas: {
        iniciar: async () => null,
        concluir: async () => {
          finalizou = true;
        },
        marcarIncerta: async () => {
          incerta = true;
        },
      },
    }),
    gatewayPagamento: {
      autorizar: async () => {
        throw new Error('gateway indisponivel');
      },
    },
  });
  await assert.rejects(
    caso.executar({ pedidoId: 1, valor: 10 }),
    /gateway indisponivel/
  );
  assert.equal(incerta, true);
  assert.equal(finalizou, false);
});
test('falha na publicação preserva resultado síncrono já persistido', async () => {
  const caso = new Cobrar({
    unidadeDeTrabalho: transacaoFake({
      cobrancas: { iniciar: async () => ({ id: 2, status: 'aprovada' }) },
      eventos: {
        listarPendentes: async () => {
          throw new Error('broker indisponivel');
        },
      },
    }),
  });
  assert.deepEqual(await caso.executar({ pedidoId: 1, valor: 10 }), {
    cobrancaId: 2,
    status: 'aprovado',
  });
});
test('notificação propaga falha e libera posse para nova tentativa', async () => {
  let liberou = false;
  const caso = new Notificar({
    unidadeDeTrabalho: transacaoFake({
      notificacoes: {
        prepararEnvio: async () => ({ id: 1, versao: 1 }),
        liberarEnvio: async () => {
          liberou = true;
        },
      },
    }),
    canalEnvio: {
      enviar: async () => {
        throw new Error('falha de envio');
      },
    },
  });
  await assert.rejects(
    caso.executar({
      evento: 'PedidoStatusAlterado',
      pedidoId: 1,
      status: 'Pago',
    }),
    /falha de envio/
  );
  assert.equal(liberou, true);
});
test('notificação rejeita evento inválido', async () => {
  await assert.rejects(new Notificar({}).executar({}), { status: 400 });
});
for (const servico of ['estoque', 'notificacao'])
  for (const modo of [
    'sucesso',
    'transitorio',
    'invalido',
    'esgotado',
    'falha-publicar',
  ])
    test(`${servico}: consumidor ${modo} confirma ou preserva mensagem`, async () => {
      let callback,
        acks = 0,
        nacks = 0,
        destino;
      const canal = {
        assertQueue: async () => {},
        bindQueue: async () => {},
        prefetch: async () => {},
        consume: async (f, cb) => {
          callback = cb;
        },
        ack: () => acks++,
        nack: (msg, multiple, requeue) => {
          assert.equal(requeue, true);
          nacks++;
        },
        sendToQueue: (fila, body, opcoes, cb) => {
          destino = fila;
          cb(modo === 'falha-publicar' ? new Error('broker caiu') : null);
        },
      };
      const caso = {
        executar: async () => {
          if (modo !== 'sucesso')
            throw Object.assign(new Error('falha simulada'), {
              status: modo === 'invalido' ? 400 : 500,
            });
        },
      };
      const consumir = require(
        servico === 'estoque'
          ? '../src/estoque/dist/adapters/in/consumidor-resultado-pagamento'
          : '../src/notificacao/dist/adapters/in/consumidor-mudanca-status'
      );
      await consumir({
        canal,
        fila: 'teste',
        aplicarResultadoPagamento: caso,
        notificarMudancaStatus: caso,
      });
      await callback({
        content: Buffer.from(JSON.stringify({ evento: 'PagamentoAprovado' })),
        fields: { routingKey: 'pagamento.aprovado' },
        properties: { headers: { tentativas: modo === 'esgotado' ? 3 : 0 } },
      });
      if (modo === 'falha-publicar') {
        assert.equal(acks, 0);
        assert.equal(nacks, 1);
      } else {
        assert.equal(acks, 1);
        assert.equal(nacks, 0);
        if (modo !== 'sucesso')
          assert.equal(
            destino,
            modo === 'transitorio' ? 'teste.retry' : 'teste.erro'
          );
      }
    });

test('pedidos: falha técnica de reserva ou cobrança preserva pedido para reconciliação', async () => {
  const FinalizarCompra = require('../src/pedidos/dist/application/usecases/finalizar-compra');
  for (const falha of ['estoque', 'pagamento']) {
    let removido = null;
    const caso = criarFinalizar({
      pedidoRepositorio: {
        buscarProdutos: async () => [{ id: 1, nome: 'Livro', preco: 50 }],
        inserir: async () => 99,
        inserirItens: async () => {},
        remover: async (id) => {
          removido = id;
        },
      },
      estoqueApi: {
        reservar: async () => {
          if (falha === 'estoque') throw new Error('estoque fora do ar');
          return { ok: true };
        },
      },
      pagamentoApi: {
        cobrar: async () => {
          if (falha === 'pagamento') throw new Error('pagamento fora do ar');
          return { status: 'aprovado' };
        },
      },
    });
    await assert.rejects(() =>
      caso.executar({ clienteId: 'cliente-1', itens: [{ produtoId: 1, quantidade: 1 }] })
    );
    assert.equal(removido, null);
  }
});

test('pedidos: checkout valida e normaliza a entrada antes de tocar no banco', async () => {
  let inseridos = [];
  let pedidoCriado = null;
  const caso = criarFinalizar({
    pedidoRepositorio: {
      buscarProdutos: async () => [{ id: 1, nome: 'Livro', preco: 50 }],
      inserir: async (pedido) => {
        pedidoCriado = pedido;
        return 7;
      },
      inserirItens: async (_id, itens) => {
        inseridos = itens;
      },
      remover: async () => {},
    },
    estoqueApi: { reservar: async () => ({ ok: true }) },
    pagamentoApi: { cobrar: async () => ({ status: 'aprovado' }) },
  });
  for (const invalido of [
    undefined,
    null,
    [],
    { itens: [{ produtoId: 1, quantidade: 1 }] },
    { clienteId: '   ', itens: [{ produtoId: 1, quantidade: 1 }] },
    { clienteId: 'a'.repeat(65), itens: [{ produtoId: 1, quantidade: 1 }] },
    { clienteId: 'c', itens: [] },
    { clienteId: 'c', itens: [{ produtoId: 1, quantidade: 0 }] },
    { clienteId: 'c', itens: [{ produtoId: 1, quantidade: 1.5 }] },
    { clienteId: 'c', itens: [{ produtoId: '1', quantidade: 1 }] },
    { clienteId: 'c', itens: [{ produtoId: 1, quantidade: true }] },
    { clienteId: 'c', itens: [{ produtoId: 1, quantidade: [2] }] },
    { clienteId: 'c', itens: [{ produtoId: 1, quantidade: 2147483648 }] },
    {
      clienteId: 'c',
      itens: [{ produtoId: 1, quantidade: 1 }],
      simularRecusa: 'false',
    },
  ])
    await assert.rejects(() => caso.executar(invalido), { status: 400 });
  assert.deepEqual(inseridos, []);
  const r = await caso.executar({
    clienteId: ' cliente-1 ',
    itens: [{ produtoId: 1, quantidade: '2' }],
  });
  assert.equal(r.pedidoId, 7);
  assert.equal(pedidoCriado.clienteId, 'cliente-1');
  assert.equal(inseridos[0].quantidade, 2);
});

test('pedidos: verificarAcesso consulta apenas dono valido no repositorio', async () => {
  const ConsultarPedido = require('../src/pedidos/dist/application/usecases/consultar-pedido');
  const chamadas = [];
  const caso = new ConsultarPedido({
    pedidoRepositorio: {
      pertenceAoCliente: async (id, clienteId) => {
        chamadas.push({ id, clienteId });
        return id === 12 && clienteId === 'cliente-1';
      },
    },
  });
  assert.equal(await caso.verificarAcesso(NaN, 'cliente-1'), false);
  assert.equal(await caso.verificarAcesso(0, 'cliente-1'), false);
  assert.equal(await caso.verificarAcesso(12, '   '), false);
  assert.equal(chamadas.length, 0);
  assert.equal(await caso.verificarAcesso(12, 'cliente-1'), true);
  assert.equal(await caso.verificarAcesso(12, 'outro-cliente'), false);
  assert.deepEqual(chamadas, [
    { id: 12, clienteId: 'cliente-1' },
    { id: 12, clienteId: 'outro-cliente' },
  ]);
});

test('pedidos: rota GET /pedidos/:pedidoId/acesso retorna 204, 403 e propaga erro 500', async () => {
  const express = require('../src/pedidos/node_modules/express');
  const rotaPedidos = require('../src/pedidos/dist/adapters/in/rota-pedidos');
  const chamadas = [];
  const app = express();
  app.use(
    rotaPedidos({
      finalizarCompra: { executar: async () => ({}) },
      consultarPedido: {
        executar: async () => ({}),
        verificarAcesso: async (id, clienteId) => {
          chamadas.push({ id, clienteId });
          if (id === 999) throw new Error('falha no banco');
          return id === 12 && clienteId === 'cliente-1';
        },
      },
    })
  );
  app.use((err, _req, res, _next) => {
    res.status(500).json({ erro: err.message });
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const { port } = server.address();
    const ok = await fetch(
      `http://127.0.0.1:${port}/pedidos/12/acesso?clienteId=cliente-1`
    );
    assert.equal(ok.status, 204);
    for (const url of [
      `/pedidos/12/acesso?clienteId=outro`,
      `/pedidos/12/acesso`,
      `/pedidos/12/acesso?clienteId=a&clienteId=b`,
      `/pedidos/abc/acesso?clienteId=cliente-1`,
    ]) {
      const negado = await fetch(`http://127.0.0.1:${port}${url}`);
      assert.equal(negado.status, 403, url);
    }
    const erro = await fetch(
      `http://127.0.0.1:${port}/pedidos/999/acesso?clienteId=cliente-1`
    );
    assert.equal(erro.status, 500);
    assert.deepEqual(chamadas, [
      { id: 12, clienteId: 'cliente-1' },
      { id: 12, clienteId: 'outro' },
      { id: 12, clienteId: '' },
      { id: 12, clienteId: '' },
      { id: NaN, clienteId: 'cliente-1' },
      { id: 999, clienteId: 'cliente-1' },
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('pedidos: falha ao inserir outbox propaga erro e permite nova transação', async () => {
  const ProcessarResultadoPagamento = require('../src/pedidos/dist/application/usecases/processar-resultado-pagamento');
  let tentativas = 0;
  const caso = criarProcessar({
    pedidoRepositorio: {
      buscarPorId: async () => ({ id: 10, status: 'Aguardando pagamento' }),
      atualizarStatusSePendente: async () => true,
    },
    eventosPublicador: {
      publicar: async () => {
        tentativas += 1;
        if (tentativas === 1) throw new Error('broker indisponivel');
      },
    },
  });
  await assert.rejects(() =>
    caso.executar({ evento: 'PagamentoAprovado', pedidoId: 10 })
  );
  await caso.executar({ evento: 'PagamentoAprovado', pedidoId: 10 });
  assert.equal(tentativas, 2);
});

const { Pedido, STATUS } = require('../src/pedidos/dist/domain/pedido');
const ProcessarPagamento = require('../src/pedidos/dist/application/usecases/processar-resultado-pagamento');
function repositorioEstado(inicial = STATUS.AGUARDANDO_PAGAMENTO) {
  let status = inicial;
  let transicoes = 0;
  return {
    buscarPorId: async () => ({ id: 1, status }),
    atualizarStatusSePendente: async (_id, novo) => {
      if (status !== STATUS.AGUARDANDO_PAGAMENTO) return false;
      status = novo;
      transicoes++;
      return true;
    },
    estado: () => ({ status, transicoes }),
  };
}
for (const primeiro of ['PagamentoAprovado', 'PagamentoRecusado']) {
  test(`pedido: ${primeiro} é terminal, inclusive após nova instância`, async () => {
    const repo = repositorioEstado();
    const avisos = [];
    const deps = {
      pedidoRepositorio: repo,
      eventosPublicador: { publicar: async (_k, msg) => avisos.push(msg) },
    };
    await criarProcessar(deps).executar({
      evento: primeiro,
      pedidoId: 1,
    });
    for (const evento of ['PagamentoAprovado', 'PagamentoRecusado', primeiro])
      await criarProcessar(deps).executar({ evento, pedidoId: 1 });
    assert.deepEqual(repo.estado(), {
      status: primeiro === 'PagamentoAprovado' ? STATUS.PAGO : STATUS.CANCELADO,
      transicoes: 1,
    });
    assert.equal(avisos.length, 1);
    if (primeiro === 'PagamentoRecusado')
      assert.equal(avisos[0].motivo, 'pagamento recusado');
  });
}
test('pedido: conclusões concorrentes alteram estado e notificam uma vez', async () => {
  const repo = repositorioEstado();
  let avisos = 0;
  const deps = {
    pedidoRepositorio: repo,
    eventosPublicador: {
      publicar: async () => {
        avisos++;
      },
    },
  };
  await Promise.all(
    ['PagamentoRecusado', 'PagamentoAprovado', 'PagamentoRecusado'].map(
      (evento) => criarProcessar(deps).executar({ evento, pedidoId: 1 })
    )
  );
  assert.equal(repo.estado().transicoes, 1);
  assert.equal(avisos, 1);
});
test('pedido: falha técnica/resultado desconhecido não cancela', async () => {
  const repo = repositorioEstado();
  const caso = criarProcessar({
    pedidoRepositorio: repo,
    eventosPublicador: {
      publicar: async () => assert.fail('não deve notificar'),
    },
  });
  await assert.rejects(caso.executar({ evento: 'FalhaTecnica', pedidoId: 1 }), {
    status: 400,
  });
  assert.deepEqual(repo.estado(), {
    status: STATUS.AGUARDANDO_PAGAMENTO,
    transicoes: 0,
  });
});
test('pedido: erro de persistência é propagado sem publicar recusa', async () => {
  const repo = repositorioEstado();
  const caso = criarProcessar({
    pedidoRepositorio: {
      ...repo,
      atualizarStatusSePendente: async () => {
        throw new Error('mysql indisponivel');
      },
    },
    eventosPublicador: {
      publicar: async () => assert.fail('não deve notificar'),
    },
  });
  await assert.rejects(
    caso.executar({ evento: 'PagamentoRecusado', pedidoId: 1 }),
    /mysql indisponivel/
  );
  assert.equal(repo.estado().status, STATUS.AGUARDANDO_PAGAMENTO);
});
test('domínio: pedido nasce pendente e estados finais não aceitam outra conclusão', () => {
  const pedido = Pedido.criar({
    clienteId: 'teste-cancelamento',
    itens: [
      { produtoId: 1, nomeProduto: 'Livro', precoUnitario: 10, quantidade: 1 },
    ],
  });
  assert.equal(pedido.status, STATUS.AGUARDANDO_PAGAMENTO);
  pedido.cancelar();
  assert.throws(() => pedido.pagar(), { status: 409 });
  assert.throws(() => pedido.cancelar(), { status: 409 });
  const pago = Pedido.criar({ clienteId: 'teste', itens: pedido.itens });
  pago.pagar();
  assert.throws(() => pago.cancelar(), { status: 409 });
});
test('notificação: recusa informa cancelamento e motivo', async () => {
  let aviso;
  const caso = new Notificar({
    unidadeDeTrabalho: transacaoFake({
      notificacoes: {
        prepararEnvio: async (_k, n) => {
          aviso = n;
          return { id: 1, versao: 1 };
        },
        confirmarEnvio: async () => {},
      },
    }),
    canalEnvio: { enviar: async () => ({ ok: true }) },
  });
  await caso.executar({
    evento: 'PedidoStatusAlterado',
    pedidoId: 1,
    status: 'Cancelado',
    motivo: 'pagamento recusado',
  });
  assert.match(aviso.mensagem, /Cancelado.*pagamento recusado/);
});
