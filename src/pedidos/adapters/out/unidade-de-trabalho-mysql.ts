import type { Pool } from 'mysql2/promise';
import type {
  UnidadeDeTrabalho,
  ContextoTransacional,
} from '../../application/ports/unidade-de-trabalho';
import PedidoRepositorioMysql = require('./pedido-repositorio-mysql');
import PedidoOutboxMysql = require('./pedido-outbox-mysql');
class UnidadeDeTrabalhoMysql implements UnidadeDeTrabalho {
  constructor(private readonly dependencias: { pool: Pool }) {}
  async executar<T>(
    operacao: (contexto: ContextoTransacional) => Promise<T>
  ): Promise<T> {
    const conexao = await this.dependencias.pool.getConnection();
    let iniciada = false;
    let descartar = false;
    try {
      await conexao.beginTransaction();
      iniciada = true;
      const resultado = await operacao({
        pedidos: new PedidoRepositorioMysql({ pool: conexao }),
        eventos: new PedidoOutboxMysql({ pool: conexao }),
      });
      await conexao.commit();
      return resultado;
    } catch (erro) {
      if (iniciada) {
        try {
          await conexao.rollback();
        } catch (falha) {
          descartar = true;
          console.error('[pedidos] falha no rollback:', falha);
        }
      }
      throw erro;
    } finally {
      if (descartar) conexao.destroy();
      else conexao.release();
    }
  }
}
export = UnidadeDeTrabalhoMysql;
