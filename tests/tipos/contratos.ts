// Este arquivo é compilado com noEmit; as expectativas negativas também precisam falhar.
import type {
  GatewayPagamento,
  EventosPublicador,
  CobrancaRepositorio,
} from '../../src/pagamento/application/ports';
import type CobrarPedido = require('../../src/pagamento/application/usecases/cobrar-pedido');
import type { EstoqueRepositorio } from '../../src/estoque/application/ports';
import type { CanalEnvio } from '../../src/notificacao/application/ports';
import type { FinalizarCompraPorta } from '../../src/pedidos/application/ports';

class GatewaySubstituto implements GatewayPagamento {
  async autorizar(_valor: number, opcoes: { simularRecusa?: boolean } = {}) {
    return { aprovado: !opcoes.simularRecusa };
  }
}
const publicador: EventosPublicador = { publicar: async () => {} };
const repositorio: CobrancaRepositorio = {
  iniciar: async () => null,
  concluir: async (cobranca, simularRecusa, aprovado) => ({
    id: 1,
    pedido_id: cobranca.pedidoId,
    valor: cobranca.valor,
    status: aprovado ? 'aprovada' : 'recusada',
    simular_recusa: Number(simularRecusa),
    criado_em: new Date(),
  }),
  marcarIncerta: async () => {},
};
const dependencias: ConstructorParameters<typeof CobrarPedido>[0] = {
  gatewayPagamento: new GatewaySubstituto(),
  eventosPublicador: publicador,
  unidadeDeTrabalho: {
    executar: async (operacao) =>
      operacao({
        cobrancas: repositorio,
        eventos: {
          adicionar: async () => {},
          listarPendentes: async () => [],
          marcarPublicado: async () => {},
        },
      }),
  },
};
void dependencias;
// @ts-expect-error Gateway deve retornar um resultado assíncrono com aprovado booleano.
const gatewayInvalido: GatewayPagamento = { autorizar: async () => 'aprovado' };
// @ts-expect-error Publicador de pagamento não aceita eventos internos de Pedidos.
publicador.publicar('pedido.status.alterado', {
  evento: 'PedidoStatusAlterado',
  pedidoId: 1,
  status: 'Pago',
});
const estoque: EstoqueRepositorio = {
  reservar: async () => ({ ok: true }),
  aplicarResultado: async () => {},
};
// @ts-expect-error Evento desconhecido não pode movimentar uma reserva.
estoque.aplicarResultado(1, 'PagamentoDesconhecido');
const envio: CanalEnvio = { enviar: async () => ({ ok: true }) };
// @ts-expect-error Canal de envio precisa de mensagem e canal, não só pedidoId.
envio.enviar({ pedidoId: 1 });
const pedidosInvalido: FinalizarCompraPorta = {
  // @ts-expect-error O checkout deve devolver status, total e resultado da cobrança.
  executar: async () => ({ pedidoId: 1 }),
};
void gatewayInvalido;
void pedidosInvalido;

import type { PedidoRepositorio } from '../../src/pedidos/application/ports';
const conclusao: Pick<PedidoRepositorio, 'atualizarStatusSePendente'> = {
  atualizarStatusSePendente: async () => true,
};
conclusao.atualizarStatusSePendente(1, 'Cancelado');
conclusao.atualizarStatusSePendente(1, 'Pago');
// @ts-expect-error A conclusão de pagamento só aceita estados terminais.
conclusao.atualizarStatusSePendente(1, 'Aguardando pagamento');

import type { UnidadeDeTrabalho } from '../../src/pedidos/application/ports/unidade-de-trabalho';
declare const unidadeDeTrabalho: UnidadeDeTrabalho;
unidadeDeTrabalho.executar(async (contexto) => {
  // @ts-expect-error A aplicação recebe repositórios, nunca uma conexão SQL.
  contexto.getConnection();
});
