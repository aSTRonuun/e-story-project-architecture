import type { PedidoRepositorio, PedidoOutboxRepositorio } from './index';
// O contexto contém apenas repositórios inscritos na mesma transação local.
export interface ContextoTransacional {
  pedidos: PedidoRepositorio;
  eventos: PedidoOutboxRepositorio;
}
export interface UnidadeDeTrabalho {
  executar<T>(
    operacao: (contexto: ContextoTransacional) => Promise<T>
  ): Promise<T>;
}
