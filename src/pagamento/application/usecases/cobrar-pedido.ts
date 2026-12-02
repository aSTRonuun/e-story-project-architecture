import { registro, mensagemErro } from '../../domain/erro';
import type { UnidadeDeTrabalho } from '../ports/unidade-de-trabalho';
import type {
  CobrarPedidoPorta,
  GatewayPagamento,
  EventosPublicador,
  ResultadoCobranca,
  EventoPagamento,
} from '../ports';
import Cobranca = require('../../domain/cobranca');
import PublicarEventosPendentes = require('./publicar-eventos-pendentes');
class CobrarPedido implements CobrarPedidoPorta {
  constructor(
    private readonly dependencias: {
      unidadeDeTrabalho: UnidadeDeTrabalho;
      gatewayPagamento: GatewayPagamento;
      eventosPublicador: EventosPublicador;
    }
  ) {}
  async executar(dados: unknown): Promise<ResultadoCobranca> {
    const {
      pedidoId,
      valor,
      simularRecusa = false,
    } = registro(dados) ? dados : {};
    const cobranca = new Cobranca({ pedidoId, valor });
    if (typeof simularRecusa !== 'boolean')
      throw Object.assign(new Error('simularRecusa deve ser booleano'), {
        status: 400,
      });
    let salva = await this.dependencias.unidadeDeTrabalho.executar(
      ({ cobrancas }) => cobrancas.iniciar(cobranca, simularRecusa)
    );
    if (!salva) {
      try {
        // Não há conexão/transação MySQL retida durante o gateway.
        const resultado = await this.dependencias.gatewayPagamento.autorizar(
          cobranca.valor,
          { simularRecusa }
        );
        if (typeof resultado?.aprovado !== 'boolean')
          throw new Error('resposta invalida do gateway');
        const aprovado = resultado.aprovado;
        salva = await this.dependencias.unidadeDeTrabalho.executar(
          async ({ cobrancas, eventos }) => {
            const salva = await cobrancas.concluir(
              cobranca,
              simularRecusa,
              aprovado
            );
            const mensagem: EventoPagamento = {
              evento: aprovado ? 'PagamentoAprovado' : 'PagamentoRecusado',
              pedidoId: cobranca.pedidoId,
              valor: cobranca.valor,
              data: new Date().toISOString(),
            };
            await eventos.adicionar(
              cobranca.pedidoId,
              aprovado ? 'pagamento.aprovado' : 'pagamento.recusado',
              mensagem
            );
            return salva;
          }
        );
      } catch (e) {
        // Não reautorizar automaticamente um resultado externo desconhecido.
        try {
          await this.dependencias.unidadeDeTrabalho.executar(({ cobrancas }) =>
            cobrancas.marcarIncerta(cobranca.pedidoId)
          );
        } catch (falha) {
          console.error(
            '[pagamento] falha ao registrar incerteza:',
            mensagemErro(falha)
          );
        }
        throw e;
      }
    }
    try {
      await this.republicarPendentes();
    } catch (e) {
      console.error('[pagamento] outbox pendente:', mensagemErro(e));
    }
    return {
      cobrancaId: salva.id,
      status: salva.status === 'aprovada' ? 'aprovado' : 'recusado',
    };
  }
  async republicarPendentes(): Promise<void> {
    await new PublicarEventosPendentes(this.dependencias).executar();
  }
}
export = CobrarPedido;
