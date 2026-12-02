import type { Aviso } from '../../application/ports';
interface NotificacaoLinha extends RowDataPacket {
  id: number;
  pedido_id: number;
  canal: 'email' | 'push';
  mensagem: string;
  enviado_em: Date;
}
import type {
  Pool,
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from 'mysql2/promise';
import type { NotificacaoRepositorio } from '../../application/ports';
import Notificacao = require('../../domain/notificacao');

// Adaptador de saida: persistencia em MySQL.
class NotificacaoRepositorioMysql implements NotificacaoRepositorio {
  private readonly pool: Pick<Pool, 'execute'>;

  constructor({ pool }: { pool: Pick<Pool, 'execute'> }) {
    this.pool = pool;
  }

  async prepararEnvio(
    chave: string,
    notificacao: Aviso
  ): Promise<{ id: number; versao: number } | null> {
    const c = this.pool;
    await c.execute(
      'INSERT INTO notificacoes (chave,pedido_id,canal,mensagem) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE chave=chave',
      [chave, notificacao.pedidoId, notificacao.canal, notificacao.mensagem]
    );
    const [[linha]] = await c.execute<NotificacaoLinha[]>(
      'SELECT * FROM notificacoes WHERE chave=? FOR UPDATE',
      [chave]
    );
    if (linha.enviado_em) return null;
    await c.execute(
      'INSERT IGNORE INTO notificacao_entregas (chave) VALUES (?)',
      [chave]
    );
    const [r] = await c.execute<ResultSetHeader>(
      'UPDATE notificacao_entregas SET versao=versao+1,bloqueado_ate=DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 30 SECOND) WHERE chave=? AND (bloqueado_ate IS NULL OR bloqueado_ate<=UTC_TIMESTAMP(3))',
      [chave]
    );
    if (!r.affectedRows)
      throw Object.assign(new Error('notificacao em envio; tentar novamente'), {
        status: 503,
      });
    const [[entrega]] = await c.execute<(RowDataPacket & { versao: number })[]>(
      'SELECT versao FROM notificacao_entregas WHERE chave=?',
      [chave]
    );
    return { id: linha.id, versao: entrega.versao };
  }
  async confirmarEnvio(
    chave: string,
    versao: number,
    enviadoEm: string
  ): Promise<void> {
    const c = this.pool;
    await c.execute('SELECT id FROM notificacoes WHERE chave=? FOR UPDATE', [
      chave,
    ]);
    const [entrega] = await c.execute<RowDataPacket[]>(
      'SELECT chave FROM notificacao_entregas WHERE chave=? AND versao=? FOR UPDATE',
      [chave, versao]
    );
    if (!entrega.length) throw new Error('posse do envio expirou');
    await c.execute(
      'UPDATE notificacoes SET enviado_em=? WHERE chave=? AND enviado_em IS NULL',
      [new Date(enviadoEm), chave]
    );
    await this.liberarEnvio(chave, versao);
  }
  async liberarEnvio(chave: string, versao: number): Promise<void> {
    await this.pool.execute(
      'UPDATE notificacao_entregas SET bloqueado_ate=NULL WHERE chave=? AND versao=?',
      [chave, versao]
    );
  }

  async listar(pedidoId?: number) {
    const [linhas] =
      pedidoId === undefined
        ? await this.pool.execute<NotificacaoLinha[]>(
            'SELECT * FROM notificacoes WHERE enviado_em IS NOT NULL ORDER BY id DESC'
          )
        : await this.pool.execute<NotificacaoLinha[]>(
            'SELECT * FROM notificacoes WHERE enviado_em IS NOT NULL AND pedido_id = ? ORDER BY id DESC',
            [pedidoId]
          );
    return linhas.map(
      (l) =>
        new Notificacao({
          id: l.id,
          pedidoId: l.pedido_id,
          canal: l.canal,
          mensagem: l.mensagem,
          enviadoEm: l.enviado_em,
        })
    );
  }
}

export = NotificacaoRepositorioMysql;
