// Executar no contêiner de teste com o repositório montado em /projeto (ver relatório).
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('/app/node_modules/mysql2/promise');
const amqp = require('/app/node_modules/amqplib');
const root = '/projeto/src/';
const criarBancoTeste = require('./helpers/banco.cjs');
const CobrancaUow = require(
  root + 'pagamento/dist/adapters/out/unidade-de-trabalho-mysql'
);
const PedidosUow = require(
  root + 'pedidos/dist/adapters/out/unidade-de-trabalho-mysql'
);
const NotificacaoUow = require(
  root + 'notificacao/dist/adapters/out/unidade-de-trabalho-mysql'
);
const CobrarLocal = require(
  root + 'pagamento/dist/application/usecases/cobrar-pedido'
);
const poolsAux = [];
async function bancoAux() {
  const p = await criarBancoTeste('regressao');
  poolsAux.push(p);
  return p;
}

const pool = mysql.createPool({
  host: 'mysql',
  user: 'root',
  password: 'root',
  database: 'loja_virtual',
  timezone: 'Z',
});
const base = 100000000 + Math.floor(Math.random() * 500000000);
const produto = base;
let canal, conexao;
async function sql(q, args = []) {
  return (await pool.execute(q, args))[0];
}
async function esperar(fn) {
  const fim = Date.now() + 20000;
  let ultimo;
  while (Date.now() < fim) {
    ultimo = await fn();
    if (ultimo) return ultimo;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('tempo excedido: ' + JSON.stringify(ultimo));
}
async function post(servico, porta, path, body) {
  const r = await fetch(`http://${servico}:${porta}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
}
const reserva = (id, itens) =>
  post('estoque', 3002, '/reservas', { pedidoId: id, itens });
const item = (id, q) => ({ produtoId: id, quantidade: q });
const pagamento = (id, recusa = false) =>
  post('pagamento', 3003, '/cobrancas', {
    pedidoId: id,
    valor: 10,
    simularRecusa: recusa,
  });
async function publicar(key, body) {
  await new Promise((resolve, reject) =>
    canal.publish(
      'loja.eventos',
      key,
      Buffer.from(JSON.stringify(body)),
      { persistent: true },
      (e) => (e ? reject(e) : resolve())
    )
  );
}
test('integração com MySQL e RabbitMQ', async (t) => {
  t.after(async () => {
    if (conexao) await conexao.close();
    await pool.end();
    for (const p of poolsAux) await p.end();
  });
  const test = (...args) => t.test(...args);
  await test('preparação: fixtures próprias e assinatura da exchange', async () => {
    await sql(
      'INSERT INTO estoque (produto_id,saldo) VALUES (?,10),(?,1),(?,5)',
      [produto, produto + 1, produto + 2]
    );
    conexao = await amqp.connect('amqp://loja:loja@rabbitmq');
    canal = await conexao.createConfirmChannel();
    await canal.assertExchange('loja.eventos', 'topic', { durable: true });
  });
  await test('reserva válida e repetição concorrente não duplicam quantidades', async () => {
    const respostas = await Promise.all(
      Array.from({ length: 5 }, () => reserva(base, [item(produto, 2)]))
    );
    respostas.forEach((r) => assert.deepEqual(r.body, { ok: true }));
    assert.equal(
      (
        await sql('SELECT reservado FROM estoque WHERE produto_id=?', [produto])
      )[0].reservado,
      2
    );
  });
  await test('mesmo pedido com itens diferentes é conflito', async () => {
    assert.equal((await reserva(base, [item(produto, 3)])).status, 409);
  });
  await test('insuficiente e produto inexistente preservam contrato', async () => {
    for (const itens of [[item(produto, 99)], [item(produto + 99, 1)]])
      assert.deepEqual((await reserva(base + 3, itens)).body, {
        ok: false,
        motivo: 'estoque_insuficiente',
      });
  });
  await test('quantidade inválida retorna 400', async () => {
    assert.equal((await reserva(base + 3, [item(produto, -1)])).status, 400);
  });
  await test('rollback de múltiplos itens restaura primeira atualização', async () => {
    assert.equal(
      (await reserva(base + 3, [item(produto, 1), item(produto + 99, 1)])).body
        .ok,
      false
    );
    assert.equal(
      (
        await sql('SELECT reservado FROM estoque WHERE produto_id=?', [produto])
      )[0].reservado,
      2
    );
    assert.equal(
      (
        await sql('SELECT * FROM estoque_reservas WHERE pedido_id=?', [
          base + 3,
        ])
      ).length,
      0
    );
  });
  await test('itens repetidos são somados e reserva multitem é atômica', async () => {
    assert.equal(
      (
        await reserva(base + 4, [
          item(produto, 1),
          item(produto, 1),
          item(produto + 2, 1),
        ])
      ).body.ok,
      true
    );
    const linhas = await sql(
      'SELECT produto_id,quantidade FROM reservas WHERE pedido_id=? ORDER BY produto_id',
      [base + 4]
    );
    assert.deepEqual(linhas, [
      { produto_id: produto, quantidade: 2 },
      { produto_id: produto + 2, quantidade: 1 },
    ]);
  });
  await test('20 concorrentes disputam a última unidade: somente um vence', async () => {
    const rs = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        reserva(base + 10 + i, [item(produto + 1, 1)])
      )
    );
    assert.equal(rs.filter((r) => r.body.ok).length, 1);
    assert.equal(
      (
        await sql('SELECT reservado FROM estoque WHERE produto_id=?', [
          produto + 1,
        ])
      )[0].reservado,
      1
    );
  });
  await test('aprovação: persistência, evento no formato existente e baixa única', async () => {
    const fila = await canal.assertQueue('', { exclusive: true });
    await canal.bindQueue(fila.queue, 'loja.eventos', 'pagamento.aprovado');
    const r = await pagamento(base);
    assert.equal(r.body.status, 'aprovado');
    const msg = await esperar(() => canal.get(fila.queue, { noAck: true }));
    const body = JSON.parse(msg.content.toString());
    assert.equal(body.evento, 'PagamentoAprovado');
    assert.equal(body.pedidoId, base);
    assert.equal(body.valor, 10);
    assert.ok(Date.parse(body.data));
    await esperar(
      async () =>
        (
          await sql('SELECT status FROM estoque_reservas WHERE pedido_id=?', [
            base,
          ])
        )[0].status === 'baixada'
    );
    for (let i = 0; i < 3; i++) await publicar('pagamento.aprovado', body);
    await new Promise((r) => setTimeout(r, 400));
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produto,
        ])
      )[0],
      { saldo: 8, reservado: 2 }
    );
    await canal.deleteQueue(fila.queue);
  });
  await test('recusa libera todos os itens, inclusive evento duplicado', async () => {
    assert.equal((await pagamento(base + 4, true)).body.status, 'recusado');
    await esperar(
      async () =>
        (
          await sql('SELECT status FROM estoque_reservas WHERE pedido_id=?', [
            base + 4,
          ])
        )[0].status === 'liberada'
    );
    await publicar('pagamento.recusado', {
      evento: 'PagamentoRecusado',
      pedidoId: base + 4,
    });
    await new Promise((r) => setTimeout(r, 300));
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produto,
        ])
      )[0],
      { saldo: 8, reservado: 0 }
    );
  });
  await test('cobranças concorrentes repetidas retornam mesmo id e não publicam novo evento', async () => {
    const rs = await Promise.all(
      Array.from({ length: 5 }, () => pagamento(base))
    );
    assert.equal(new Set(rs.map((r) => r.body.cobrancaId)).size, 1);
    assert.equal(
      (await sql('SELECT * FROM cobrancas WHERE pedido_id=?', [base])).length,
      1
    );
    assert.equal(
      (await sql('SELECT * FROM pagamento_eventos WHERE pedido_id=?', [base]))
        .length,
      1
    );
    assert.equal(
      (
        await post('pagamento', 3003, '/cobrancas', {
          pedidoId: base,
          valor: 20,
        })
      ).status,
      409
    );
  });
  await test('falha de gateway não confirma cobrança/outbox no MySQL', async () => {
    const isolado = await bancoAux();
    const caso = new CobrarLocal({
      unidadeDeTrabalho: new CobrancaUow({ pool: isolado }),
      gatewayPagamento: {
        autorizar: async () => {
          throw new Error('gateway falhou');
        },
      },
      eventosPublicador: { publicar: async () => {} },
    });
    await assert.rejects(
      caso.executar({ pedidoId: base + 40, valor: 10 }),
      /gateway falhou/
    );
    assert.equal(
      (await isolado.execute('SELECT * FROM cobrancas'))[0].length,
      0
    );
    assert.equal(
      (await isolado.execute('SELECT * FROM pagamento_eventos'))[0].length,
      0
    );
    assert.equal(
      (
        await isolado.execute('SELECT estado FROM pagamento_processamentos')
      )[0][0].estado,
      'incerto'
    );
  });
  await test('outbox conserva evento em falha de publicação e permite recuperação', async () => {
    const isolado = await bancoAux();
    const unidadeDeTrabalho = new CobrancaUow({ pool: isolado });
    const caso = new CobrarLocal({
      unidadeDeTrabalho,
      gatewayPagamento: { autorizar: async () => ({ aprovado: true }) },
      eventosPublicador: {
        publicar: async () => {
          throw new Error('broker falhou');
        },
      },
    });
    assert.equal(
      (await caso.executar({ pedidoId: base + 41, valor: 10 })).status,
      'aprovado'
    );
    assert.equal(
      (await isolado.execute('SELECT publicado FROM pagamento_eventos'))[0][0]
        .publicado,
      0
    );
    const Relay = require(
      root + 'pagamento/dist/application/usecases/publicar-eventos-pendentes'
    );
    await new Relay({
      unidadeDeTrabalho,
      eventosPublicador: {
        publicar: async (key, m) => assert.equal(m.pedidoId, base + 41),
      },
    }).executar();
    assert.equal(
      (await isolado.execute('SELECT publicado FROM pagamento_eventos'))[0][0]
        .publicado,
      1
    );
  });
  await test('notificação consome evento real, persiste e expõe API', async () => {
    const evento = {
      evento: 'PedidoStatusAlterado',
      pedidoId: base,
      status: 'Pago',
      data: new Date().toISOString(),
    };
    await publicar('pedido.status.alterado', evento);
    await esperar(
      async () =>
        (
          await sql(
            'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
            [base]
          )
        ).length === 1
    );
    for (let i = 0; i < 3; i++)
      await publicar('pedido.status.alterado', evento);
    await new Promise((r) => setTimeout(r, 300));
    const { notificacoes } = await (
      await fetch('http://notificacao:3004/notificacoes')
    ).json();
    const ns = notificacoes.filter((n) => n.pedidoId === base);
    assert.equal(ns.length, 1);
    assert.equal(ns[0].canal, 'email');
    assert.ok(Date.parse(ns[0].enviadoEm));
  });
  await test('falha de envio mantém intenção pendente e nova instância recupera sem duplicar', async () => {
    const Repo = require(
      root + 'notificacao/dist/adapters/out/notificacao-repositorio-mysql'
    );
    const Caso = require(
      root + 'notificacao/dist/application/usecases/notificar-mudanca-status'
    );
    const repo = new Repo({ pool });
    const evento = {
      evento: 'PedidoStatusAlterado',
      pedidoId: base + 50,
      status: 'Pago',
    };
    await assert.rejects(
      new Caso({
        unidadeDeTrabalho: new NotificacaoUow({ pool }),
        canalEnvio: {
          enviar: async () => {
            throw new Error('falha');
          },
        },
      }).executar(evento),
      /falha/
    );
    assert.equal(
      (
        await sql(
          'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
          [base + 50]
        )
      ).length,
      0
    );
    let envios = 0;
    const canalEnvio = {
      enviar: async () => {
        envios++;
        return { ok: true };
      },
    };
    for (let i = 0; i < 2; i++)
      await new Caso({
        unidadeDeTrabalho: new NotificacaoUow({ pool }),
        canalEnvio,
      }).executar(evento);
    assert.equal(envios, 1);
    assert.equal(
      (await repo.listar()).filter((n) => n.pedidoId === base + 50).length,
      1
    );
  });
  await test('evento inválido fica na fila durável de erro', async () => {
    await publicar('pedido.status.alterado', {
      evento: 'incorreto',
      pedidoId: base,
    });
    await esperar(
      async () =>
        (await canal.checkQueue('notificacao.mudanca-status.erro'))
          .messageCount > 0
    );
  });
  for (const recusa of [false, true])
    await test(`ponta a ponta pelo Gateway: ${recusa ? 'recusado' : 'aprovado'}`, async () => {
      const antes = (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=5')
      )[0];
      const r = await post('gateway', 3000, '/checkout', {
        clienteId: 'teste-rafael',
        itens: [item(5, 1)],
        simularRecusa: recusa,
      });
      assert.equal(r.status, 201);
      assert.equal(
        r.body.pagamentoSolicitado,
        recusa ? 'recusado' : 'aprovado'
      );
      const id = r.body.pedidoId;
      await esperar(
        async () =>
          (
            await sql('SELECT status FROM estoque_reservas WHERE pedido_id=?', [
              id,
            ])
          )[0]?.status === (recusa ? 'liberada' : 'baixada')
      );
      await esperar(
        async () =>
          (
            await sql(
              'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
              [id]
            )
          ).length === 1
      );
      assert.equal(
        (await sql('SELECT status FROM pedidos WHERE id=?', [id]))[0].status,
        recusa ? 'Cancelado' : 'Pago'
      );
      const pedidoConsultado = await fetch(
        `http://gateway:3000/pedidos/${id}?clienteId=teste-rafael`
      );
      assert.equal(pedidoConsultado.status, 200);
      assert.equal(
        (await pedidoConsultado.json()).status,
        recusa ? 'Cancelado' : 'Pago'
      );
      const pedidoDeOutroCliente = await fetch(
        `http://gateway:3000/pedidos/${id}?clienteId=outro-cliente`
      );
      assert.equal(pedidoDeOutroCliente.status, 404);
      const respostaNotificacoes = await fetch(
        `http://gateway:3000/notificacoes?pedidoId=${id}&clienteId=teste-rafael`
      );
      assert.equal(respostaNotificacoes.status, 200);
      const { notificacoes } = await respostaNotificacoes.json();
      assert.equal(notificacoes.length, 1);
      assert.equal(notificacoes[0].pedidoId, id);
      if (recusa) {
        assert.match(notificacoes[0].mensagem, /Cancelado/);
        assert.match(notificacoes[0].mensagem, /pagamento recusado/);
        for (const simularRecusa of [true, false]) {
          const tentativa = await post('pagamento', 3003, '/cobrancas', {
            pedidoId: id,
            valor: r.body.total,
            simularRecusa,
          });
          assert.equal(tentativa.status, 409);
          assert.match(tentativa.body.erro, /cancelado/);
        }
        assert.equal(
          (await sql('SELECT * FROM cobrancas WHERE pedido_id=?', [id])).length,
          1
        );
        assert.equal(
          (await sql('SELECT * FROM pagamento_eventos WHERE pedido_id=?', [id]))
            .length,
          1
        );
      }
      const notificacoesDeOutroCliente = await fetch(
        `http://gateway:3000/notificacoes?pedidoId=${id}&clienteId=outro-cliente`
      );
      assert.equal(notificacoesDeOutroCliente.status, 404);
      assert.deepEqual(
        (
          await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=5')
        )[0],
        { saldo: antes.saldo - (recusa ? 0 : 1), reservado: antes.reservado }
      );
    });
  const produtoCancelamento = base + 1000;
  let pedidoCancelado, pedidoNovo;
  const clienteCancelamento = `cancelamento-${base}`;
  await test('recusa cancela pedido, libera estoque e bloqueia toda nova cobrança do mesmo pedido', async () => {
    await sql('INSERT INTO produtos (id,nome,preco) VALUES (?,?,10)', [
      produtoCancelamento,
      'TESTE cancelamento',
    ]);
    await sql('INSERT INTO estoque (produto_id,saldo) VALUES (?,1)', [
      produtoCancelamento,
    ]);
    const resposta = await post('gateway', 3000, '/checkout', {
      clienteId: clienteCancelamento,
      itens: [item(produtoCancelamento, 1)],
      simularRecusa: true,
    });
    assert.equal(resposta.status, 201);
    assert.equal(resposta.body.status, 'Aguardando pagamento');
    pedidoCancelado = resposta.body.pedidoId;
    await esperar(
      async () =>
        (
          await sql('SELECT status FROM pedidos WHERE id=?', [pedidoCancelado])
        )[0]?.status === 'Cancelado'
    );
    await esperar(
      async () =>
        (
          await sql('SELECT status FROM estoque_reservas WHERE pedido_id=?', [
            pedidoCancelado,
          ])
        )[0]?.status === 'liberada'
    );
    await esperar(
      async () =>
        (
          await sql(
            'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
            [pedidoCancelado]
          )
        ).length === 1
    );
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produtoCancelamento,
        ])
      )[0],
      { saldo: 1, reservado: 0 }
    );
    for (const simularRecusa of [true, false]) {
      const r = await post('pagamento', 3003, '/cobrancas', {
        pedidoId: pedidoCancelado,
        valor: 10,
        simularRecusa,
      });
      assert.equal(r.status, 409);
    }
    assert.equal(
      (
        await sql('SELECT * FROM cobrancas WHERE pedido_id=?', [
          pedidoCancelado,
        ])
      ).length,
      1
    );
    assert.equal(
      (
        await sql('SELECT * FROM pagamento_eventos WHERE pedido_id=?', [
          pedidoCancelado,
        ])
      ).length,
      1
    );
    const msg = (
      await sql('SELECT mensagem FROM notificacoes WHERE pedido_id=?', [
        pedidoCancelado,
      ])
    )[0].mensagem;
    assert.match(msg, /Cancelado.*pagamento recusado/);
  });
  await test('duplicatas e aprovação contraditória não reabrem pedido cancelado nem baixam estoque', async () => {
    for (const evento of [
      'PagamentoRecusado',
      'PagamentoAprovado',
      'PagamentoRecusado',
    ])
      await publicar(
        evento === 'PagamentoAprovado'
          ? 'pagamento.aprovado'
          : 'pagamento.recusado',
        { evento, pedidoId: pedidoCancelado }
      );
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(
      (await sql('SELECT status FROM pedidos WHERE id=?', [pedidoCancelado]))[0]
        .status,
      'Cancelado'
    );
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produtoCancelamento,
        ])
      )[0],
      { saldo: 1, reservado: 0 }
    );
    assert.equal(
      (
        await sql(
          'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
          [pedidoCancelado]
        )
      ).length,
      1
    );
  });
  await test('nova compra após cancelamento passa por reserva e pode ser aprovada', async () => {
    const r = await post('gateway', 3000, '/checkout', {
      clienteId: clienteCancelamento,
      itens: [item(produtoCancelamento, 1)],
    });
    assert.equal(r.status, 201);
    pedidoNovo = r.body.pedidoId;
    assert.notEqual(pedidoNovo, pedidoCancelado);
    await esperar(
      async () =>
        (await sql('SELECT status FROM pedidos WHERE id=?', [pedidoNovo]))[0]
          ?.status === 'Pago'
    );
    await esperar(
      async () =>
        (
          await sql('SELECT status FROM estoque_reservas WHERE pedido_id=?', [
            pedidoNovo,
          ])
        )[0]?.status === 'baixada'
    );
    await esperar(
      async () =>
        (
          await sql(
            'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
            [pedidoNovo]
          )
        ).length === 1
    );
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produtoCancelamento,
        ])
      )[0],
      { saldo: 0, reservado: 0 }
    );
  });
  await test('recusa contraditória e aprovação duplicada não cancelam nem liberam pedido pago', async () => {
    for (const evento of [
      'PagamentoRecusado',
      'PagamentoAprovado',
      'PagamentoRecusado',
    ])
      await publicar(
        evento === 'PagamentoAprovado'
          ? 'pagamento.aprovado'
          : 'pagamento.recusado',
        { evento, pedidoId: pedidoNovo }
      );
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(
      (await sql('SELECT status FROM pedidos WHERE id=?', [pedidoNovo]))[0]
        .status,
      'Pago'
    );
    assert.equal(
      (
        await sql('SELECT status FROM estoque_reservas WHERE pedido_id=?', [
          pedidoNovo,
        ])
      )[0].status,
      'baixada'
    );
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produtoCancelamento,
        ])
      )[0],
      { saldo: 0, reservado: 0 }
    );
    assert.equal(
      (
        await sql(
          'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
          [pedidoNovo]
        )
      ).length,
      1
    );
  });
  await test('nova compra sem estoque após cancelamento é bloqueada antes de cobrar', async () => {
    const antes = (await sql('SELECT COUNT(*) AS total FROM cobrancas'))[0]
      .total;
    const r = await post('gateway', 3000, '/checkout', {
      clienteId: clienteCancelamento + '-sem-saldo',
      itens: [item(produtoCancelamento, 1)],
    });
    assert.equal(r.status, 409);
    assert.equal(
      (await sql('SELECT COUNT(*) AS total FROM cobrancas'))[0].total,
      antes
    );
    assert.equal(
      (
        await sql('SELECT * FROM pedidos WHERE cliente_id=?', [
          clienteCancelamento + '-sem-saldo',
        ])
      ).length,
      0
    );
  });
  await test('conclusões concorrentes usam transição atômica persistida e sobrevivem a nova instância', async () => {
    const Repo = require(
      root + 'pedidos/dist/adapters/out/pedido-repositorio-mysql'
    );
    const Caso = require(
      root + 'pedidos/dist/application/usecases/processar-resultado-pagamento'
    );
    const inserido = await sql(
      'INSERT INTO pedidos (cliente_id,status,total) VALUES (?,?,10)',
      [clienteCancelamento + '-concorrencia', 'Aguardando pagamento']
    );
    const id = inserido.insertId;
    const mensagens = [];
    const deps = {
      unidadeDeTrabalho: {
        executar: (operacao) =>
          new PedidosUow({ pool }).executar((ctx) =>
            operacao({
              ...ctx,
              eventos: {
                adicionar: async (id, msg) => {
                  await ctx.eventos.adicionar(id, msg);
                  mensagens.push(msg);
                },
              },
            })
          ),
      },
    };
    await Promise.all(
      ['PagamentoRecusado', 'PagamentoAprovado', 'PagamentoRecusado'].map(
        (evento) => new Caso(deps).executar({ evento, pedidoId: id })
      )
    );
    const status = (await sql('SELECT status FROM pedidos WHERE id=?', [id]))[0]
      .status;
    assert.ok(['Pago', 'Cancelado'].includes(status));
    for (const evento of ['PagamentoAprovado', 'PagamentoRecusado'])
      await new Caso(deps).executar({ evento, pedidoId: id });
    assert.equal(
      (await sql('SELECT status FROM pedidos WHERE id=?', [id]))[0].status,
      status
    );
    assert.equal(mensagens.length, 1);
    assert.equal(mensagens[0].status, status);
  });
  await test('falha técnica do gateway reverte cobrança/outbox sem transformar o pedido em cancelado', async () => {
    const Repo = require(
      root + 'pagamento/dist/adapters/out/cobranca-repositorio-mysql'
    );
    const inserido = await sql(
      'INSERT INTO pedidos (cliente_id,status,total) VALUES (?,?,10)',
      [clienteCancelamento + '-falha-tecnica', 'Aguardando pagamento']
    );
    const id = inserido.insertId;
    await assert.rejects(
      new CobrarLocal({
        unidadeDeTrabalho: new CobrancaUow({ pool }),
        gatewayPagamento: {
          autorizar: async () => {
            throw new TypeError('falha técnica de comunicação');
          },
        },
        eventosPublicador: { publicar: async () => {} },
      }).executar({ pedidoId: id, valor: 10 }),
      /falha técnica/
    );
    assert.equal(
      (await sql('SELECT status FROM pedidos WHERE id=?', [id]))[0].status,
      'Aguardando pagamento'
    );
    assert.equal(
      (await sql('SELECT * FROM cobrancas WHERE pedido_id=?', [id])).length,
      0
    );
    assert.equal(
      (await sql('SELECT * FROM pagamento_eventos WHERE pedido_id=?', [id]))
        .length,
      0
    );
    assert.equal(
      (
        await sql(
          'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
          [id]
        )
      ).length,
      0
    );
  });
  await test('gateway Nginx: roteamento, validação de borda e proteção de rotas internas', async () => {
    const lerJson = async (url, opcoes) => {
      const r = await fetch(`http://gateway:3000${url}`, opcoes);
      assert.match(
        r.headers.get('content-type') || '',
        /application\/json/,
        url
      );
      assert.ok(r.headers.get('x-request-id'), `sem x-request-id em ${url}`);
      return { status: r.status, body: await r.json() };
    };
    for (const [metodo, url] of [
      ['GET', '/checkout'],
      ['POST', '/pedidos/1'],
      ['POST', '/notificacoes?pedidoId=1&clienteId=c1'],
    ]) {
      const r = await lerJson(url, { method: metodo });
      assert.equal(r.status, 405, `${metodo} ${url}`);
      assert.deepEqual(r.body, { erro: 'metodo nao permitido' });
    }
    for (const url of [
      '/rota-inexistente',
      '/_acesso-pedido',
      '/pedidos/1/acesso?clienteId=teste-rafael',
    ]) {
      const r = await lerJson(url);
      assert.equal(r.status, 404, url);
      assert.deepEqual(r.body, { erro: 'rota nao encontrada' });
    }
    for (const url of [
      '/pedidos/abc?clienteId=teste-rafael',
      '/pedidos/0?clienteId=teste-rafael',
    ]) {
      const r = await lerJson(url);
      assert.equal(r.status, 400, url);
      assert.deepEqual(r.body, { erro: 'pedidoId invalido' });
    }
    for (const url of [
      '/notificacoes?pedidoId=1',
      '/notificacoes?pedidoId=1&clienteId=%20%20',
      '/notificacoes?pedidoId=1&clienteId=a&clienteId=b',
    ]) {
      const r = await lerJson(url);
      assert.equal(r.status, 400, url);
      assert.deepEqual(r.body, { erro: 'pedidoId e clienteId sao obrigatorios' });
    }
    {
      const r = await lerJson('/notificacoes?pedidoId=abc&clienteId=teste-rafael');
      assert.equal(r.status, 400);
      assert.deepEqual(r.body, { erro: 'pedidoId invalido' });
    }
    {
      const r = await lerJson('/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ clienteId: '   ', itens: [] }),
      });
      assert.equal(r.status, 400);
    }
    const corpoGrande = 'a'.repeat(70 * 1024);
    for (const url of [
      '/checkout',
      '/notificacoes?pedidoId=1&clienteId=c1',
    ]) {
      const r = await lerJson(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: corpoGrande,
      });
      assert.equal(r.status, 413, url);
      assert.deepEqual(r.body, { erro: 'corpo da requisicao muito grande' });
    }
    const rajada = await Promise.all(
      Array.from({ length: 25 }, () =>
        lerJson('/checkout', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        })
      )
    );
    const limitadas = rajada.filter((r) => r.status === 429);
    assert.ok(limitadas.length > 0, 'esperava ao menos uma resposta 429');
    limitadas.forEach((r) =>
      assert.deepEqual(r.body, {
        erro: 'muitas requisicoes, tente novamente em instantes',
      })
    );
  });
  await test('invariante global: nenhum saldo negativo ou reserva acima do saldo', async () => {
    assert.equal(
      (
        await sql(
          'SELECT * FROM estoque WHERE saldo<0 OR reservado<0 OR reservado>saldo'
        )
      ).length,
      0
    );
  });
  console.log('FIXTURE_BASE=' + base);
});
