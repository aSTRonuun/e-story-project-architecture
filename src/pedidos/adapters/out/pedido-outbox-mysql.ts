import type { Pool, RowDataPacket } from 'mysql2/promise';
import type {
  PedidoOutboxRepositorio,
  PedidoEventoPendente,
  EventoStatus,
} from '../../application/ports';
interface Linha extends RowDataPacket {
  id: number;
  routing_key: 'pedido.status.alterado';
  mensagem: string | EventoStatus;
}
class PedidoOutboxMysql implements PedidoOutboxRepositorio {
  constructor(private readonly dependencias: { pool: Pick<Pool, 'execute'> }) {}
  async adicionar(pedidoId: number, mensagem: EventoStatus): Promise<void> {
    await this.dependencias.pool.execute(
      'INSERT INTO pedidos_eventos (pedido_id,routing_key,mensagem) VALUES (?,?,?)',
      [pedidoId, 'pedido.status.alterado', JSON.stringify(mensagem)]
    );
  }
  async listarPendentes(): Promise<PedidoEventoPendente[]> {
    const [linhas] = await this.dependencias.pool.execute<Linha[]>(
      'SELECT id,routing_key,mensagem FROM pedidos_eventos WHERE publicado=FALSE ORDER BY id LIMIT 100'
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
      'UPDATE pedidos_eventos SET publicado=TRUE WHERE id=?',
      [id]
    );
  }
}
export = PedidoOutboxMysql;
