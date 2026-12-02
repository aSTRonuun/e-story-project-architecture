import type { CobrancaRepositorio, PagamentoOutboxRepositorio } from './index';
// O contexto contém apenas repositórios inscritos na mesma transação local.
export interface ContextoTransacional {
  cobrancas: CobrancaRepositorio;
  eventos: PagamentoOutboxRepositorio;
}
export interface UnidadeDeTrabalho {
  executar<T>(
    operacao: (contexto: ContextoTransacional) => Promise<T>
  ): Promise<T>;
}
