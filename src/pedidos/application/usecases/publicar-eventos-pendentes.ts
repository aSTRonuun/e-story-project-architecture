import type { UnidadeDeTrabalho } from '../ports/unidade-de-trabalho';
import type { EventosPublicador } from '../ports';
class PublicarEventosPendentes {
  constructor(
    private readonly dependencias: {
      unidadeDeTrabalho: UnidadeDeTrabalho;
      eventosPublicador: EventosPublicador;
    }
  ) {}
  async executar(): Promise<void> {
    const lote = await this.dependencias.unidadeDeTrabalho.executar(
      ({ eventos }) => eventos.listarPendentes()
    );
    for (const evento of lote) {
      // Entrega pelo menos uma vez: consumidores continuam idempotentes.
      await this.dependencias.eventosPublicador.publicar(
        evento.routingKey,
        evento.mensagem
      );
      await this.dependencias.unidadeDeTrabalho.executar(({ eventos }) =>
        eventos.marcarPublicado(evento.id)
      );
    }
  }
}
export = PublicarEventosPendentes;
