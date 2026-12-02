import type { EstoqueRepositorio } from './index';
// O contexto contém apenas repositórios inscritos na mesma transação local.
export interface ContextoTransacional {
  estoque: EstoqueRepositorio;
}
export interface UnidadeDeTrabalho {
  executar<T>(
    operacao: (contexto: ContextoTransacional) => Promise<T>
  ): Promise<T>;
}
