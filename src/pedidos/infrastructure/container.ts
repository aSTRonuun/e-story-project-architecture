import type { Request, Response, NextFunction } from 'express';
import { mensagemErro, statusErro } from '../domain/erro';
// Composicao: monta as dependencias (injecao manual) e devolve o app + consumidor.
import express = require('express');
import conectarRabbit = require('./rabbit');
import UnidadeDeTrabalhoMysql = require('../adapters/out/unidade-de-trabalho-mysql');
import PublicarEventosPendentes = require('../application/usecases/publicar-eventos-pendentes');
import mysql = require('mysql2/promise');
import config = require('./config');
import PedidoRepositorioMysql = require('../adapters/out/pedido-repositorio-mysql');
import EstoqueApiHttp = require('../adapters/out/estoque-api-http');
import PagamentoApiHttp = require('../adapters/out/pagamento-api-http');
import EventosPublicadorRabbit = require('../adapters/out/eventos-publicador-rabbit');
import FinalizarCompra = require('../application/usecases/finalizar-compra');
import ConsultarPedido = require('../application/usecases/consultar-pedido');
import ProcessarResultadoPagamento = require('../application/usecases/processar-resultado-pagamento');
import rotaPedidos = require('../adapters/in/rota-pedidos');
import consumidorResultadoPagamento = require('../adapters/in/consumidor-resultado-pagamento');

async function criarApp() {
  const pool = await mysql.createPool({
    ...config.mysql,
    waitForConnections: true,
  });

  const pedidoRepositorio = new PedidoRepositorioMysql({ pool });
  const estoqueApi = new EstoqueApiHttp({ baseUrl: config.urls.estoque });
  const pagamentoApi = new PagamentoApiHttp({ baseUrl: config.urls.pagamento });

  const unidadeDeTrabalho = new UnidadeDeTrabalhoMysql({ pool });
  const processarResultadoPagamento = new ProcessarResultadoPagamento({
    unidadeDeTrabalho,
  });
  const rabbit = await conectarRabbit(config.rabbitmq, async (canal) => {
    await canal.assertQueue('notificacao.mudanca-status', { durable: true });
    await canal.bindQueue(
      'notificacao.mudanca-status',
      config.rabbitmq.exchange,
      'pedido.status.alterado'
    );
    await consumidorResultadoPagamento({
      canal,
      fila: config.rabbitmq.filaResultadoPagamento,
      processarResultadoPagamento,
    });
  });
  const eventosPublicador = new EventosPublicadorRabbit({
    exchange: config.rabbitmq.exchange,
    publicar: (...args) => rabbit.publicar(...args),
  });

  const finalizarCompra = new FinalizarCompra({
    unidadeDeTrabalho,
    estoqueApi,
    pagamentoApi,
  });
  const consultarPedido = new ConsultarPedido({ pedidoRepositorio });

  const app = express();
  app.use(express.json());
  app.use(rotaPedidos({ finalizarCompra, consultarPedido }));

  // Handler unico de erros: mapeia erro de dominio (erro.status) para resposta HTTP.
  // eslint-disable-next-line no-unused-vars
  app.use((erro: unknown, req: Request, res: Response, next: NextFunction) => {
    const status = statusErro(erro);
    if (status >= 500) console.error('[pedidos]', erro);
    res.status(status).json({ erro: mensagemErro(erro) });
  });

  const publicador = new PublicarEventosPendentes({
    unidadeDeTrabalho,
    eventosPublicador,
  });
  let executando = false;
  const worker = setInterval(async () => {
    if (executando) return;
    executando = true;
    try {
      await publicador.executar();
    } catch (e) {
      console.error('[pedidos] outbox:', mensagemErro(e));
    } finally {
      executando = false;
    }
  }, 1000);
  app.locals.fechar = async () => {
    clearInterval(worker);
    await rabbit.fechar();
    await pool.end();
  };
  return app;
}

export { criarApp };
