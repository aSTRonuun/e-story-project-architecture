const { test } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('/app/node_modules/mysql2/promise');
const criarBanco = require('./helpers/banco.cjs');
const root = '/projeto/src/';
const UowP = require(
  root + 'pedidos/dist/adapters/out/unidade-de-trabalho-mysql'
);
const UowC = require(
  root + 'pagamento/dist/adapters/out/unidade-de-trabalho-mysql'
);
const UowE = require(
  root + 'estoque/dist/adapters/out/unidade-de-trabalho-mysql'
);
const UowN = require(
  root + 'notificacao/dist/adapters/out/unidade-de-trabalho-mysql'
);
const Finalizar = require(
  root + 'pedidos/dist/application/usecases/finalizar-compra'
);
const Processar = require(
  root + 'pedidos/dist/application/usecases/processar-resultado-pagamento'
);
const Cobrar = require(
  root + 'pagamento/dist/application/usecases/cobrar-pedido'
);
const Reservar = require(
  root + 'estoque/dist/application/usecases/reservar-estoque'
);
const Notificar = require(
  root + 'notificacao/dist/application/usecases/notificar-mudanca-status'
);
const Relay = require(
  root + 'pedidos/dist/application/usecases/publicar-eventos-pendentes'
);
const { readFileSync } = require('node:fs');
test('UoW: integridade real MySQL e limites de operações externas', async (t) => {
  const pool = await criarBanco('uow');
  t.after(() => pool.end());
  const sql = async (q, p = []) => (await pool.execute(q, p))[0];
  const up = new UowP({ pool }),
    uc = new UowC({ pool }),
    ue = new UowE({ pool }),
    un = new UowN({ pool });
  const publico = { publicar: async () => {} };
  const novoPedido = (cliente) =>
    up.executar(async ({ pedidos }) => {
      const id = await pedidos.inserir({
        clienteId: cliente,
        status: 'Aguardando pagamento',
        total: 10,
      });
      await pedidos.inserirItens(id, [
        { produtoId: 1, nomeProduto: 'UOW', precoUnitario: 10, quantidade: 1 },
      ]);
      return id;
    });
  const erroOutbox = (uow) => ({
    executar: (operacao) =>
      uow.executar((ctx) =>
        operacao({
          ...ctx,
          eventos: {
            ...ctx.eventos,
            adicionar: async (...args) => {
              await ctx.eventos.adicionar(...args);
              throw new Error('falha depois da outbox');
            },
          },
        })
      ),
  });
  await t.test('pedido e múltiplos itens fazem commit juntos', async () => {
    const id = await up.executar(async ({ pedidos }) => {
      const id = await pedidos.inserir({
        clienteId: 'uow-commit',
        status: 'Aguardando pagamento',
        total: 20,
      });
      await pedidos.inserirItens(
        id,
        [1, 2].map((produtoId) => ({
          produtoId,
          nomeProduto: 'UOW',
          precoUnitario: 10,
          quantidade: 1,
        }))
      );
      return id;
    });
    assert.equal(
      (await sql('SELECT * FROM pedido_itens WHERE pedido_id=?', [id])).length,
      2
    );
  });
  await t.test(
    'falha intermediária reverte pedido e primeiro item',
    async () => {
      await assert.rejects(
        up.executar(async ({ pedidos }) => {
          const id = await pedidos.inserir({
            clienteId: 'uow-rollback',
            status: 'Aguardando pagamento',
            total: 20,
          });
          await pedidos.inserirItens(id, [
            {
              produtoId: 1,
              nomeProduto: 'OK',
              precoUnitario: 10,
              quantidade: 1,
            },
            {
              produtoId: 2,
              nomeProduto: undefined,
              precoUnitario: 10,
              quantidade: 1,
            },
          ]);
        })
      );
      assert.equal(
        (await sql("SELECT * FROM pedidos WHERE cliente_id='uow-rollback'"))
          .length,
        0
      );
      assert.equal(
        (
          await sql(
            'SELECT i.* FROM pedido_itens i LEFT JOIN pedidos p ON p.id=i.pedido_id WHERE p.id IS NULL'
          )
        ).length,
        0
      );
    }
  );
  let idStatus;
  await t.test(
    'status e outbox fazem rollback integral se a gravação do evento falhar',
    async () => {
      idStatus = await novoPedido('uow-status');
      await assert.rejects(
        new Processar({ unidadeDeTrabalho: erroOutbox(up) }).executar({
          evento: 'PagamentoRecusado',
          pedidoId: idStatus,
        }),
        /depois da outbox/
      );
      assert.equal(
        (await sql('SELECT status FROM pedidos WHERE id=?', [idStatus]))[0]
          .status,
        'Aguardando pagamento'
      );
      assert.equal(
        (
          await sql('SELECT * FROM pedidos_eventos WHERE pedido_id=?', [
            idStatus,
          ])
        ).length,
        0
      );
    }
  );
  await t.test(
    'cancelamento e evento persistem juntos; duplicatas não alteram terminal',
    async () => {
      for (const evento of [
        'PagamentoRecusado',
        'PagamentoRecusado',
        'PagamentoAprovado',
      ])
        await new Processar({ unidadeDeTrabalho: up }).executar({
          evento,
          pedidoId: idStatus,
        });
      assert.equal(
        (await sql('SELECT status FROM pedidos WHERE id=?', [idStatus]))[0]
          .status,
        'Cancelado'
      );
      const eventos = await sql(
        'SELECT * FROM pedidos_eventos WHERE pedido_id=?',
        [idStatus]
      );
      assert.equal(eventos.length, 1);
      assert.equal(eventos[0].publicado, 0);
    }
  );
  await t.test(
    'falha do broker mantém outbox de Pedidos, recuperável sem perder evento',
    async () => {
      await assert.rejects(
        new Relay({
          unidadeDeTrabalho: up,
          eventosPublicador: {
            publicar: async () => {
              throw new Error('broker offline');
            },
          },
        }).executar(),
        /broker offline/
      );
      assert.equal(
        (
          await sql('SELECT publicado FROM pedidos_eventos WHERE pedido_id=?', [
            idStatus,
          ])
        )[0].publicado,
        0
      );
      let envios = 0;
      await new Relay({
        unidadeDeTrabalho: up,
        eventosPublicador: {
          publicar: async (k, m) => {
            envios++;
            assert.equal(m.status, 'Cancelado');
          },
        },
      }).executar();
      assert.equal(envios, 1);
      assert.equal(
        (
          await sql('SELECT publicado FROM pedidos_eventos WHERE pedido_id=?', [
            idStatus,
          ])
        )[0].publicado,
        1
      );
    }
  );
  await t.test(
    'cobrança e outbox fazem rollback integral após autorização externa',
    async () => {
      let autorizacoes = 0;
      const caso = new Cobrar({
        unidadeDeTrabalho: erroOutbox(uc),
        gatewayPagamento: {
          autorizar: async () => {
            autorizacoes++;
            return { aprovado: true };
          },
        },
        eventosPublicador: publico,
      });
      await assert.rejects(
        caso.executar({ pedidoId: 2001, valor: 10 }),
        /depois da outbox/
      );
      assert.equal(
        (await sql('SELECT * FROM cobrancas WHERE pedido_id=2001')).length,
        0
      );
      assert.equal(
        (await sql('SELECT * FROM pagamento_eventos WHERE pedido_id=2001'))
          .length,
        0
      );
      assert.equal(
        (
          await sql(
            'SELECT estado FROM pagamento_processamentos WHERE pedido_id=2001'
          )
        )[0].estado,
        'incerto'
      );
      await assert.rejects(caso.executar({ pedidoId: 2001, valor: 10 }), {
        status: 503,
      });
      assert.equal(autorizacoes, 1);
    }
  );
  await t.test(
    'primeiras cobranças concorrentes não repetem autorização',
    async () => {
      let autorizacoes = 0;
      const caso = new Cobrar({
        unidadeDeTrabalho: uc,
        gatewayPagamento: {
          autorizar: async () => {
            autorizacoes++;
            await new Promise((r) => setTimeout(r, 60));
            return { aprovado: true };
          },
        },
        eventosPublicador: publico,
      });
      const rs = await Promise.allSettled(
        Array.from({ length: 10 }, () =>
          caso.executar({ pedidoId: 2002, valor: 10 })
        )
      );
      assert.ok(rs.some((r) => r.status === 'fulfilled'));
      for (const r of rs)
        if (r.status === 'rejected') assert.equal(r.reason.status, 503);
      assert.equal(autorizacoes, 1);
      assert.equal(
        (await sql('SELECT * FROM cobrancas WHERE pedido_id=2002')).length,
        1
      );
      assert.equal(
        (await sql('SELECT * FROM pagamento_eventos WHERE pedido_id=2002'))
          .length,
        1
      );
    }
  );
  await t.test(
    'recusa continua definitiva e nova cobrança é bloqueada',
    async () => {
      let autorizacoes = 0;
      const caso = new Cobrar({
        unidadeDeTrabalho: uc,
        gatewayPagamento: {
          autorizar: async () => {
            autorizacoes++;
            return { aprovado: false };
          },
        },
        eventosPublicador: publico,
      });
      assert.equal(
        (await caso.executar({ pedidoId: 2003, valor: 10 })).status,
        'recusado'
      );
      await assert.rejects(caso.executar({ pedidoId: 2003, valor: 10 }), {
        status: 409,
      });
      assert.equal(autorizacoes, 1);
    }
  );
  await t.test(
    'reserva multitem reverte saldo reservado quando item intermediário falha',
    async () => {
      const antes = (
        await sql('SELECT reservado FROM estoque WHERE produto_id=1')
      )[0].reservado;
      const caso = new Reservar({ unidadeDeTrabalho: ue });
      assert.deepEqual(
        await caso.executar({
          pedidoId: 3001,
          itens: [
            { produtoId: 1, quantidade: 1 },
            { produtoId: 99999, quantidade: 1 },
          ],
        }),
        { ok: false, motivo: 'estoque_insuficiente' }
      );
      assert.equal(
        (await sql('SELECT reservado FROM estoque WHERE produto_id=1'))[0]
          .reservado,
        antes
      );
      assert.equal(
        (await sql('SELECT * FROM estoque_reservas WHERE pedido_id=3001'))
          .length,
        0
      );
    }
  );
  await t.test('20 UoWs concorrentes disputam a última unidade', async () => {
    await sql('INSERT INTO estoque (produto_id,saldo) VALUES (3002,1)');
    const caso = new Reservar({ unidadeDeTrabalho: ue });
    const rs = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        caso.executar({
          pedidoId: 3100 + i,
          itens: [{ produtoId: 3002, quantidade: 1 }],
        })
      )
    );
    assert.equal(rs.filter((r) => r.ok).length, 1);
    assert.equal(
      (await sql('SELECT reservado FROM estoque WHERE produto_id=3002'))[0]
        .reservado,
      1
    );
  });
  await t.test(
    'falha de transporte após reserva mantém pedido correspondente',
    async () => {
      const estoque = new Reservar({ unidadeDeTrabalho: ue });
      let id;
      const caso = new Finalizar({
        unidadeDeTrabalho: up,
        estoqueApi: {
          reservar: async (pedidoId, itens) => {
            id = pedidoId;
            await estoque.executar({ pedidoId, itens });
            throw new TypeError('resposta da reserva perdida');
          },
        },
        pagamentoApi: { cobrar: async () => assert.fail('não deve cobrar') },
      });
      await assert.rejects(
        caso.executar({
          clienteId: 'uow-reserva-incerta',
          itens: [{ produtoId: 2, quantidade: 1 }],
        }),
        /perdida/
      );
      assert.equal(
        (await sql('SELECT * FROM pedidos WHERE id=?', [id])).length,
        1
      );
      assert.equal(
        (await sql('SELECT * FROM estoque_reservas WHERE pedido_id=?', [id]))
          .length,
        1
      );
    }
  );
  await t.test(
    'falha de resposta após cobrança aprovada não apaga pedido',
    async () => {
      const estoque = new Reservar({ unidadeDeTrabalho: ue });
      const cobrar = new Cobrar({
        unidadeDeTrabalho: uc,
        gatewayPagamento: { autorizar: async () => ({ aprovado: true }) },
        eventosPublicador: publico,
      });
      let id;
      const caso = new Finalizar({
        unidadeDeTrabalho: up,
        estoqueApi: {
          reservar: async (pedidoId, itens) =>
            estoque.executar({ pedidoId, itens }),
        },
        pagamentoApi: {
          cobrar: async (pedidoId, valor) => {
            id = pedidoId;
            await cobrar.executar({ pedidoId, valor });
            throw new TypeError('resposta da cobranca perdida');
          },
        },
      });
      await assert.rejects(
        caso.executar({
          clienteId: 'uow-cobranca-incerta',
          itens: [{ produtoId: 2, quantidade: 1 }],
        }),
        /perdida/
      );
      assert.equal(
        (await sql('SELECT * FROM pedidos WHERE id=?', [id])).length,
        1
      );
      assert.equal(
        (await sql('SELECT * FROM cobrancas WHERE pedido_id=?', [id])).length,
        1
      );
    }
  );
  await t.test(
    'falha de envio mantém pendência, libera posse e permite recuperar',
    async () => {
      const evento = {
        evento: 'PedidoStatusAlterado',
        pedidoId: 4001,
        status: 'Cancelado',
        motivo: 'pagamento recusado',
      };
      let envios = 0;
      await assert.rejects(
        new Notificar({
          unidadeDeTrabalho: un,
          canalEnvio: {
            enviar: async () => {
              throw new Error('provedor offline');
            },
          },
        }).executar(evento),
        /provedor offline/
      );
      assert.equal(
        (
          await sql(
            'SELECT * FROM notificacoes WHERE pedido_id=4001 AND enviado_em IS NOT NULL'
          )
        ).length,
        0
      );
      for (let i = 0; i < 2; i++)
        await new Notificar({
          unidadeDeTrabalho: un,
          canalEnvio: {
            enviar: async () => {
              envios++;
              return { ok: true };
            },
          },
        }).executar(evento);
      assert.equal(envios, 1);
      assert.equal(
        (
          await sql(
            'SELECT * FROM notificacoes WHERE pedido_id=4001 AND enviado_em IS NOT NULL'
          )
        ).length,
        1
      );
    }
  );
  await t.test(
    'notificações concorrentes usam posse curta sem repetir envio',
    async () => {
      const evento = {
        evento: 'PedidoStatusAlterado',
        pedidoId: 4002,
        status: 'Pago',
      };
      let envios = 0;
      const deps = {
        unidadeDeTrabalho: un,
        canalEnvio: {
          enviar: async () => {
            envios++;
            await new Promise((r) => setTimeout(r, 60));
            return { ok: true };
          },
        },
      };
      const resultados = await Promise.allSettled(
        Array.from({ length: 5 }, () => new Notificar(deps).executar(evento))
      );
      assert.ok(resultados.some((r) => r.status === 'fulfilled'));
      for (const r of resultados)
        if (r.status === 'rejected') assert.equal(r.reason.status, 503);
      await new Notificar(deps).executar(evento);
      assert.equal(envios, 1);
      assert.equal(
        (
          await sql(
            'SELECT * FROM notificacoes WHERE pedido_id=4002 AND enviado_em IS NOT NULL'
          )
        ).length,
        1
      );
    }
  );
  await t.test(
    'pool com uma conexão continua utilizável após sucesso e erro de todas UoWs',
    async () => {
      const unico = mysql.createPool({
        host: 'mysql',
        user: 'root',
        password: 'root',
        database: pool.pool.config.connectionConfig.database,
        connectionLimit: 1,
      });
      try {
        for (const U of [UowP, UowC, UowE, UowN]) {
          const u = new U({ pool: unico });
          assert.equal(await u.executar(async () => 7), 7);
          await assert.rejects(
            u.executar(async () => {
              throw new Error('teste');
            }),
            /teste/
          );
          const [[r]] = await unico.execute('SELECT 1 AS ok');
          assert.equal(r.ok, 1);
        }
      } finally {
        await unico.end();
      }
    }
  );
  await t.test(
    'migração adicional é idempotente e preserva dados existentes',
    async () => {
      const antes = (await sql('SELECT COUNT(*) AS n FROM pedidos'))[0].n;
      const script = readFileSync(
        root + 'mysql/init/005_unit_of_work.sql',
        'utf8'
      );
      await pool.query(script);
      await pool.query(script);
      assert.equal(
        (await sql('SELECT COUNT(*) AS n FROM pedidos'))[0].n,
        antes
      );
      assert.equal(
        (await sql('SELECT status FROM pedidos WHERE id=?', [idStatus]))[0]
          .status,
        'Cancelado'
      );
    }
  );
  console.log('BANCO_UOW=' + pool.pool.config.connectionConfig.database);
});
