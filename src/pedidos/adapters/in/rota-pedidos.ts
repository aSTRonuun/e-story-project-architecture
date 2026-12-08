import type {
  FinalizarCompraPorta,
  Checkout,
  ConsultarPedidoPorta,
} from '../../application/ports';
import { Router } from 'express';

// Adaptador de entrada (transport layer): HTTP -> caso de uso.
// POST /pedidos, GET /pedidos/:id e GET /pedidos/:id/acesso (usado pelo
// auth_request do Nginx antes de liberar as notificacoes - ADR-0006)
function rotaPedidos({
  finalizarCompra,
  consultarPedido,
}: {
  finalizarCompra: FinalizarCompraPorta;
  consultarPedido: ConsultarPedidoPorta;
}) {
  const router = Router();

  router.post<Record<string, string>, unknown, Checkout>(
    '/pedidos',
    async (req, res, next) => {
      try {
        const resultado = await finalizarCompra.executar(req.body);
        res.status(201).json(resultado);
      } catch (erro) {
        next(erro);
      }
    }
  );

  router.get('/pedidos/:pedidoId', async (req, res, next) => {
    try {
      const pedidoId = Number(req.params.pedidoId);
      const clienteId = req.query.clienteId;
      if (typeof clienteId !== 'string') {
        res.status(400).json({ erro: 'clienteId e obrigatorio' });
        return;
      }
      const pedido = await consultarPedido.executar(pedidoId, clienteId);
      res.status(200).json(pedido);
    } catch (erro) {
      next(erro);
    }
  });

  // Verificacao de dono para o auth_request do Nginx: ele so entende 2xx,
  // 401 e 403, entao pedido inexistente, de outro cliente ou parametro invalido viram 403.
  router.get('/pedidos/:pedidoId/acesso', async (req, res, next) => {
    try {
      const clienteId = req.query.clienteId;
      const autorizado = await consultarPedido.verificarAcesso(
        Number(req.params.pedidoId),
        typeof clienteId === 'string' ? clienteId : ''
      );
      res.status(autorizado ? 204 : 403).end();
    } catch (erro) {
      next(erro);
    }
  });

  return router;
}

export = rotaPedidos;
