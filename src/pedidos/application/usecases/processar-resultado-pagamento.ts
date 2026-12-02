import type { UnidadeDeTrabalho } from '../ports/unidade-de-trabalho';
import type { EventoPagamento } from '../ports';
import type { ProcessarResultadoPagamentoPorta } from '../ports';
import { STATUS } from '../../domain/pedido';
import { erro } from '../../domain/erro';

// RF06 - Reagir ao resultado do pagamento (evento PagamentoAprovado / PagamentoRecusado).
// Consumidor idempotente: entrega do RabbitMQ pode ser repetida (ADR-0003).
class ProcessarResultadoPagamento implements ProcessarResultadoPagamentoPorta {
  constructor(
    private readonly dependencias: { unidadeDeTrabalho: UnidadeDeTrabalho }
  ) {}

  async executar({ evento, pedidoId }: EventoPagamento) {
    if (evento !== 'PagamentoAprovado' && evento !== 'PagamentoRecusado')
      throw erro(400, 'evento de pagamento invalido');

    await this.dependencias.unidadeDeTrabalho.executar(
      async ({ pedidos, eventos }) => {
        const pedido = await pedidos.buscarPorId(pedidoId);
        if (!pedido || pedido.status !== STATUS.AGUARDANDO_PAGAMENTO) return;
        const recusado = evento === 'PagamentoRecusado';
        const status = recusado ? STATUS.CANCELADO : STATUS.PAGO;
        if (!(await pedidos.atualizarStatusSePendente(pedidoId, status)))
          return;
        await eventos.adicionar(pedidoId, {
          evento: 'PedidoStatusAlterado',
          pedidoId,
          status,
          ...(recusado ? { motivo: 'pagamento recusado' } : {}),
          data: new Date().toISOString(),
        });
      }
    );
  }
}
export = ProcessarResultadoPagamento;
