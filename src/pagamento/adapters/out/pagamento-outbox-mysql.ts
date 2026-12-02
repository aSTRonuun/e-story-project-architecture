import type { Pool, RowDataPacket } from 'mysql2/promise';
import type {
  PagamentoOutboxRepositorio,
  PagamentoEventoPendente,
  EventoPagamento,
  RoutingPagamento,
} from '../../application/ports';
interface Linha extends RowDataPacket {
  id: number;
  routing_key: RoutingPagamento;
  mensagem: string | EventoPagamento;
}
class PagamentoOutboxMysql implements PagamentoOutboxRepositorio {
  constructor(private readonly dependencias: { pool: Pick<Pool, 'execute'> }) {}
  async adicionar(
    pedidoId: number,
    routingKey: RoutingPagamento,
    mensagem: EventoPagamento
  ): Promise<void> {
    await this.dependencias.pool.execute(
      'INSERT INTO pagamento_eventos (pedido_id,routing_key,mensagem) VALUES (?,?,?)',
      [pedidoId, routingKey, JSON.stringify(mensagem)]
    );
  }
  async listarPendentes(): Promise<PagamentoEventoPendente[]> {
    const [linhas] = await this.dependencias.pool.execute<Linha[]>(
      'SELECT id,routing_key,mensagem FROM pagamento_eventos WHERE publicado=FALSE ORDER BY id LIMIT 100'
    );
    return linhas.map((l) => ({
      id: l.id,
      routingKey: l.routing_key,
      mensagem:
        typeof l.mensagem === 'string' ? JSON.parse(l.mensagem) : l.mensagem,
    }));
  }
  async marcarPublicado(id: number): Promise<void> {
    await this.dependencias.pool.execute(
      'UPDATE pagamento_eventos SET publicado=TRUE WHERE id=?',
      [id]
    );
  }
}
export = PagamentoOutboxMysql;
