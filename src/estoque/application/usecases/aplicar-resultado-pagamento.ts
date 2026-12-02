import type { UnidadeDeTrabalho } from '../ports/unidade-de-trabalho';
import { registro } from '../../domain/erro';
import type { AplicarResultadoPagamentoPorta } from '../ports';
import { validarId, erro } from '../../domain/reserva';
class AplicarResultadoPagamento implements AplicarResultadoPagamentoPorta {
  private readonly unidadeDeTrabalho: UnidadeDeTrabalho;

  constructor({ unidadeDeTrabalho }: { unidadeDeTrabalho: UnidadeDeTrabalho }) {
    this.unidadeDeTrabalho = unidadeDeTrabalho;
  }
  async executar(dados: unknown) {
    if (
      !registro(dados) ||
      !validarId(dados.pedidoId) ||
      (dados.evento !== 'PagamentoAprovado' &&
        dados.evento !== 'PagamentoRecusado')
    )
      throw erro(400, 'evento de pagamento invalido');
    const { pedidoId, evento } = dados;
    return this.unidadeDeTrabalho.executar(({ estoque }) =>
      estoque.aplicarResultado(pedidoId, evento)
    );
  }
}
export = AplicarResultadoPagamento;
