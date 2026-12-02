import { randomUUID } from 'node:crypto';
import type { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import type {
  CobrancaRepositorio,
  CobrancaPersistida,
} from '../../application/ports';
import { erro } from '../../domain/erro';
type Linha = RowDataPacket & CobrancaPersistida;
class CobrancaRepositorioMysql implements CobrancaRepositorio {
  constructor(private readonly dependencias: { pool: Pick<Pool, 'execute'> }) {}
  async iniciar(
    cobranca: { pedidoId: number; valor: number },
    simularRecusa: boolean
  ): Promise<CobrancaPersistida | null> {
    const c = this.dependencias.pool;
    // Inscrição durável impede outra instância de autorizar o mesmo pedido.
    const token = randomUUID();
    await c.execute<ResultSetHeader>(
      'INSERT INTO pagamento_processamentos (pedido_id,valor,simular_recusa,estado,token) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE pedido_id=pedido_id',
      [cobranca.pedidoId, cobranca.valor, simularRecusa, 'processando', token]
    );
    const [[processamento]] = await c.execute<
      (RowDataPacket & { token: string })[]
    >('SELECT token FROM pagamento_processamentos WHERE pedido_id=?', [
      cobranca.pedidoId,
    ]);
    const [[linha]] = await c.execute<Linha[]>(
      'SELECT * FROM cobrancas WHERE pedido_id=? FOR UPDATE',
      [cobranca.pedidoId]
    );
    if (linha) {
      if (linha.status === 'recusada')
        throw erro(
          409,
          'pedido cancelado por pagamento recusado; crie um novo pedido'
        );
      if (
        Number(linha.valor) !== cobranca.valor ||
        Boolean(linha.simular_recusa) !== simularRecusa
      )
        throw erro(409, 'pedidoId ja cobrado com outros parametros');
      await c.execute(
        'UPDATE pagamento_processamentos SET estado=? WHERE pedido_id=?',
        ['concluido', cobranca.pedidoId]
      );
      return linha;
    }
    if (processamento.token !== token)
      throw erro(
        503,
        'cobranca em processamento ou resultado incerto; reconciliar antes de tentar novamente'
      );
    return null;
  }
  async concluir(
    cobranca: { pedidoId: number; valor: number },
    simularRecusa: boolean,
    aprovado: boolean
  ): Promise<CobrancaPersistida> {
    const c = this.dependencias.pool;
    const [processos] = await c.execute<RowDataPacket[]>(
      'SELECT pedido_id FROM pagamento_processamentos WHERE pedido_id=? AND estado=? FOR UPDATE',
      [cobranca.pedidoId, 'processando']
    );
    if (!processos.length)
      throw erro(409, 'autorizacao sem processamento ativo');
    await c.execute(
      'INSERT INTO cobrancas (pedido_id,valor,status,simular_recusa) VALUES (?,?,?,?)',
      [
        cobranca.pedidoId,
        cobranca.valor,
        aprovado ? 'aprovada' : 'recusada',
        simularRecusa,
      ]
    );
    await c.execute(
      'UPDATE pagamento_processamentos SET estado=? WHERE pedido_id=?',
      ['concluido', cobranca.pedidoId]
    );
    const [[linha]] = await c.execute<Linha[]>(
      'SELECT * FROM cobrancas WHERE pedido_id=?',
      [cobranca.pedidoId]
    );
    return linha;
  }
  async marcarIncerta(pedidoId: number): Promise<void> {
    await this.dependencias.pool.execute(
      'UPDATE pagamento_processamentos SET estado=? WHERE pedido_id=? AND estado=?',
      ['incerto', pedidoId, 'processando']
    );
  }
}
export = CobrancaRepositorioMysql;
