import type { Pool } from 'mysql2/promise';
import type {
  UnidadeDeTrabalho,
  ContextoTransacional,
} from '../../application/ports/unidade-de-trabalho';
import EstoqueRepositorioMysql = require('./estoque-repositorio-mysql');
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
        estoque: new EstoqueRepositorioMysql({ pool: conexao }),
      });
      await conexao.commit();
      return resultado;
    } catch (erro) {
      if (iniciada) {
        try {
          await conexao.rollback();
        } catch (falha) {
          descartar = true;
          console.error('[estoque] falha no rollback:', falha);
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
