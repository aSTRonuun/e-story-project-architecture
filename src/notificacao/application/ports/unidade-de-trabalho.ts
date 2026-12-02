import type { NotificacaoRepositorio } from './index';
// O contexto contém apenas repositórios inscritos na mesma transação local.
export interface ContextoTransacional {
  notificacoes: NotificacaoRepositorio;
}
export interface UnidadeDeTrabalho {
  executar<T>(
    operacao: (contexto: ContextoTransacional) => Promise<T>
  ): Promise<T>;
}
