import type Cobranca = require('../../domain/cobranca');
export type StatusCobranca = 'aprovada' | 'recusada';
export type RoutingPagamento = 'pagamento.aprovado' | 'pagamento.recusado';
export interface EventoPagamento {
  evento: 'PagamentoAprovado' | 'PagamentoRecusado';
  pedidoId: number;
  valor: number;
  data: string;
}
export interface CobrancaPersistida {
  id: number;
  pedido_id: number;
  valor: string | number;
  status: StatusCobranca;
  simular_recusa: number;
  criado_em: Date;
}
export interface EventosPublicador {
  publicar(
    routingKey: RoutingPagamento,
    mensagem: EventoPagamento
  ): Promise<void>;
}
export interface PagamentoEventoPendente {
  id: number;
  routingKey: RoutingPagamento;
  mensagem: EventoPagamento;
}
export interface PagamentoOutboxRepositorio {
  adicionar(
    pedidoId: number,
    routingKey: RoutingPagamento,
    mensagem: EventoPagamento
  ): Promise<void>;
  listarPendentes(): Promise<PagamentoEventoPendente[]>;
  marcarPublicado(id: number): Promise<void>;
}
export interface CobrancaRepositorio {
  iniciar(
    cobranca: Pick<Cobranca, 'pedidoId' | 'valor'>,
    simularRecusa: boolean
  ): Promise<CobrancaPersistida | null>;
  concluir(
    cobranca: Pick<Cobranca, 'pedidoId' | 'valor'>,
    simularRecusa: boolean,
    aprovado: boolean
  ): Promise<CobrancaPersistida>;
  marcarIncerta(pedidoId: number): Promise<void>;
}
export interface GatewayPagamento {
  autorizar(
    valor: number,
    opcoes?: { simularRecusa?: boolean }
  ): Promise<{ aprovado: boolean }>;
}
export interface ResultadoCobranca {
  cobrancaId: number;
  status: 'aprovado' | 'recusado';
}
export interface CobrarPedidoPorta {
  executar(dados: unknown): Promise<ResultadoCobranca>;
}
