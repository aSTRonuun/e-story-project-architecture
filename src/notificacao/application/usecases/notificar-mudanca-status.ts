import type { UnidadeDeTrabalho } from '../ports/unidade-de-trabalho';
import { mensagemErro } from '../../domain/erro';
import { registro } from '../../domain/erro';
import type { Aviso } from '../ports';
import type { NotificarMudancaStatusPorta, CanalEnvio } from '../ports';
class NotificarMudancaStatus implements NotificarMudancaStatusPorta {
  private readonly unidadeDeTrabalho: UnidadeDeTrabalho;
  private readonly canalEnvio: CanalEnvio;

  constructor({
    unidadeDeTrabalho,
    canalEnvio,
  }: {
    unidadeDeTrabalho: UnidadeDeTrabalho;
    canalEnvio: CanalEnvio;
  }) {
    this.unidadeDeTrabalho = unidadeDeTrabalho;
    this.canalEnvio = canalEnvio;
  }
  async executar(dados: unknown) {
    const { evento, pedidoId, status, motivo } = registro(dados) ? dados : {};
    if (
      evento !== 'PedidoStatusAlterado' ||
      typeof pedidoId !== 'number' ||
      !Number.isInteger(pedidoId) ||
      pedidoId <= 0 ||
      pedidoId > 2147483647 ||
      typeof status !== 'string' ||
      ![
        'Aguardando pagamento',
        'Pago',
        'Cancelado',
        'Enviado',
        'Entregue',
      ].includes(status) ||
      (motivo !== undefined &&
        (typeof motivo !== 'string' || motivo.length > 120))
    )
      throw Object.assign(new Error('evento de status invalido'), {
        status: 400,
      });
    // Chave de efeito estável: independe do timestamp e sobrevive ao reinício.
    const chave = JSON.stringify([pedidoId, status, motivo || '']);
    const notificacao: Aviso = {
      pedidoId,
      canal: 'email',
      mensagem: `Seu pedido ${pedidoId} mudou para "${status}"${motivo ? `: ${motivo}` : ''}`,
      enviadoEm: new Date().toISOString(),
    };
    const entrega = await this.unidadeDeTrabalho.executar(({ notificacoes }) =>
      notificacoes.prepararEnvio(chave, notificacao)
    );
    if (!entrega) return;
    try {
      // O provedor recebe a chave de idempotência, sem transação SQL aberta.
      const resultado = await this.canalEnvio.enviar({ ...notificacao, chave });
      if (!resultado?.ok) throw new Error('envio nao confirmado');
      await this.unidadeDeTrabalho.executar(({ notificacoes }) =>
        notificacoes.confirmarEnvio(
          chave,
          entrega.versao,
          notificacao.enviadoEm
        )
      );
    } catch (e) {
      try {
        await this.unidadeDeTrabalho.executar(({ notificacoes }) =>
          notificacoes.liberarEnvio(chave, entrega.versao)
        );
      } catch (falha) {
        console.error(
          '[notificacao] falha ao liberar envio:',
          mensagemErro(falha)
        );
      }
      throw e;
    }
  }
}
export = NotificarMudancaStatus;
