import { mensagemErro } from '../../domain/erro';
import type { ResultadoReserva } from '../ports';
import type { UnidadeDeTrabalho } from '../ports/unidade-de-trabalho';
import type { ReservarEstoquePorta } from '../ports';
import { normalizarReserva } from '../../domain/reserva';
class ReservarEstoque implements ReservarEstoquePorta {
  private readonly unidadeDeTrabalho: UnidadeDeTrabalho;

  constructor({ unidadeDeTrabalho }: { unidadeDeTrabalho: UnidadeDeTrabalho }) {
    this.unidadeDeTrabalho = unidadeDeTrabalho;
  }
  async executar(dados: unknown): Promise<ResultadoReserva> {
    const { pedidoId, itens } = normalizarReserva(dados);
    try {
      return await this.unidadeDeTrabalho.executar(({ estoque }) =>
        estoque.reservar(pedidoId, itens)
      );
    } catch (erro) {
      if (mensagemErro(erro) === 'estoque_insuficiente')
        return { ok: false, motivo: 'estoque_insuficiente' };
      throw erro;
    }
  }
}
export = ReservarEstoque;
