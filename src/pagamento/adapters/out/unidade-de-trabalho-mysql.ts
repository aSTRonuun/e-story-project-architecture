import type { Pool } from 'mysql2/promise';
import type {
  UnidadeDeTrabalho,
  ContextoTransacional,
} from '../../application/ports/unidade-de-trabalho';
import CobrancaRepositorioMysql = require('./cobranca-repositorio-mysql');
import PagamentoOutboxMysql = require('./pagamento-outbox-mysql');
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
        cobrancas: new CobrancaRepositorioMysql({ pool: conexao }),
        eventos: new PagamentoOutboxMysql({ pool: conexao }),
      });
      await conexao.commit();
      return resultado;
    } catch (erro) {
      if (iniciada) {
        try {
          await conexao.rollback();
        } catch (falha) {
          descartar = true;
          console.error('[pagamento] falha no rollback:', falha);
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
