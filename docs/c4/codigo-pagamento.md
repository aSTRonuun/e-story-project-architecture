# C4 — Diagrama de Código: serviço de Pagamento (nível 4)

Detalha em **UML (diagrama de classes)** a implementação real do serviço de **Pagamento** em `src/pagamento/`, alinhado ao [diagrama de Componentes do Pagamento](componentes-pagamento.md) e ao [workspace.dsl](workspace.dsl).

O serviço segue Clean Architecture + Arquitetura Hexagonal ([ADR-0001](../adr/0001-estilo-arquitetural.md)): o núcleo (`domain/` e `application/`) depende apenas de abstrações (`ports/`), nunca de Express, MySQL, RabbitMQ ou do gateway simulado (DIP).

O diagrama está dividido em duas visões conectadas pelas interfaces de `application/ports`:

1. **Núcleo:** domínio, portas de entrada/saída, DTOs e caso de uso (`CobrarPedido`).
2. **Adaptadores e composição:** rota HTTP, repositório MySQL com Outbox, gateway mock, publicador RabbitMQ e composição em `infrastructure/container.ts`.

## Visão 1 — Núcleo (`domain`, `ports`, `usecases`)

```mermaid
classDiagram
    namespace domain {
        class Cobranca {
            +id?: number
            +pedidoId: number
            +valor: number
            +status?: StatusCobranca
            +criadoEm?: Date
            +aprovar() void
            +recusar() void
        }
        class StatusCobranca {
            <<enumeration>>
            aprovada
            recusada
        }
        class RoutingPagamento {
            <<enumeration>>
            pagamento.aprovado
            pagamento.recusado
        }
    }

    namespace ports {
        class CobrarPedidoPorta {
            <<interface>>
            +executar(dados: unknown) Promise~ResultadoCobranca~
        }
        class PersistenciaOutbox {
            <<interface>>
            +publicarPendentes(publicador: EventosPublicador) Promise~void~
        }
        class CobrancaRepositorio {
            <<interface>>
            +obterOuCriar(cobranca: Cobranca, simularRecusa: boolean, autorizar: Function) Promise~CobrancaPersistida~
        }
        class GatewayPagamento {
            <<interface>>
            +autorizar(valor: number, opcoes?: OpcoesAutorizacao) Promise~ResultadoAutorizacao~
        }
        class EventosPublicador {
            <<interface>>
            +publicar(routingKey: RoutingPagamento, mensagem: EventoPagamento) Promise~void~
        }
        class ResultadoCobranca {
            <<DTO>>
            +cobrancaId: number
            +status: string
        }
        class CobrancaPersistida {
            <<DTO>>
            +id: number
            +pedido_id: number
            +valor: number
            +status: StatusCobranca
            +simular_recusa: number
            +criado_em: Date
        }
        class EventoPagamento {
            <<DTO>>
            +evento: string
            +pedidoId: number
            +valor: number
            +data: string
        }
        class OpcoesAutorizacao {
            <<DTO>>
            +simularRecusa?: boolean
        }
        class ResultadoAutorizacao {
            <<DTO>>
            +aprovado: boolean
        }
    }

    namespace usecases {
        class CobrarPedido {
            -cobrancaRepositorio: CobrancaRepositorio
            -gatewayPagamento: GatewayPagamento
            -eventosPublicador: EventosPublicador
            +executar(dados: unknown) Promise~ResultadoCobranca~
            +republicarPendentes() Promise~void~
        }
    }

    Cobranca --> StatusCobranca
    CobrancaPersistida --> StatusCobranca
    CobrancaRepositorio --|> PersistenciaOutbox
    CobrarPedido ..|> CobrarPedidoPorta : implementa

    CobrarPedido --> CobrancaRepositorio : usa
    CobrarPedido --> GatewayPagamento : usa
    CobrarPedido --> EventosPublicador : usa

    CobrarPedido ..> Cobranca : instancia
    CobrarPedido ..> ResultadoCobranca : retorna
    CobrarPedidoPorta ..> ResultadoCobranca : retorna

    CobrancaRepositorio ..> Cobranca : recebe
    CobrancaRepositorio ..> CobrancaPersistida : retorna
    PersistenciaOutbox ..> EventosPublicador : usa
    GatewayPagamento ..> OpcoesAutorizacao : recebe
    GatewayPagamento ..> ResultadoAutorizacao : retorna
    EventosPublicador ..> RoutingPagamento : usa
    EventosPublicador ..> EventoPagamento : publica
```

## Visão 2 — Adaptadores e Composição (`ports`, `adapters_in`, `adapters_out`, `infrastructure`)

As interfaces em `ports` são as mesmas da Visão 1 e servem de ponto de ligação pela Inversão de Dependência (DIP).

```mermaid
classDiagram
    namespace ports {
        class CobrarPedidoPorta {
            <<interface>>
            +executar(dados: unknown) Promise~ResultadoCobranca~
        }
        class CobrancaRepositorio {
            <<interface>>
            +obterOuCriar(cobranca: Cobranca, simularRecusa: boolean, autorizar: Function) Promise~CobrancaPersistida~
            +publicarPendentes(publicador: EventosPublicador) Promise~void~
        }
        class GatewayPagamento {
            <<interface>>
            +autorizar(valor: number, opcoes?: OpcoesAutorizacao) Promise~ResultadoAutorizacao~
        }
        class EventosPublicador {
            <<interface>>
            +publicar(routingKey: RoutingPagamento, mensagem: EventoPagamento) Promise~void~
        }
    }

    namespace adapters_in {
        class RotaPagamento {
            <<module>>
            -cobrarPedido: CobrarPedidoPorta
            +POST_cobrancas(req, res, next) Promise~void~
        }
    }

    namespace adapters_out {
        class CobrancaRepositorioMysql {
            -pool: Pool
            +obterOuCriar(cobranca: Cobranca, simularRecusa: boolean, autorizar: Function) Promise~CobrancaPersistida~
            +publicarPendentes(publicador: EventosPublicador) Promise~void~
        }
        class GatewayPagamentoMock {
            +autorizar(valor: number, opcoes?: OpcoesAutorizacao) Promise~ResultadoAutorizacao~
        }
        class EventosPublicadorRabbit {
            -exchange: string
            -publicarMensagem: PublicarMensagem
            +publicar(routingKey: RoutingPagamento, mensagem: EventoPagamento) Promise~void~
        }
    }

    namespace infrastructure {
        class ContainerPagamento {
            <<module>>
            -workerOutbox: Timer
            +criarApp() Promise~Express~
        }
        class ConectarRabbit {
            <<module>>
            +conectarRabbit(config, instalar) Promise~RabbitClient~
        }
    }

    RotaPagamento --> CobrarPedidoPorta : chama

    CobrancaRepositorioMysql ..|> CobrancaRepositorio : implementa
    CobrancaRepositorioMysql ..> EventosPublicador : drena outbox via
    GatewayPagamentoMock ..|> GatewayPagamento : implementa
    EventosPublicadorRabbit ..|> EventosPublicador : implementa

    ContainerPagamento ..> ConectarRabbit : inicializa
    ContainerPagamento ..> CobrancaRepositorioMysql : cria
    ContainerPagamento ..> GatewayPagamentoMock : cria
    ContainerPagamento ..> EventosPublicadorRabbit : cria
    ContainerPagamento ..> CobrarPedidoPorta : compoe CobrarPedido
    ContainerPagamento ..> RotaPagamento : injeta porta
```

## Mapeamento para os arquivos (`src/pagamento/`)

| Classe / Interface / Módulo | Camada | Arquivo |
|---|---|---|
| `Cobranca`, `erro`, `registro`, `mensagemErro`, `statusErro` | Domínio | `src/pagamento/domain/cobranca.ts`, `src/pagamento/domain/erro.ts` |
| `CobrarPedidoPorta`, `CobrancaRepositorio`, `PersistenciaOutbox`, `GatewayPagamento`, `EventosPublicador`, `StatusCobranca`, `RoutingPagamento`, DTOs | Aplicação (portas e contratos) | `src/pagamento/application/ports/index.ts` |
| `CobrarPedido` | Aplicação (caso de uso) | `src/pagamento/application/usecases/cobrar-pedido.ts` |
| `RotaPagamento` (`rotaPagamento`) | Adaptador de entrada (HTTP) | `src/pagamento/adapters/in/rota-pagamento.ts` |
| `CobrancaRepositorioMysql` | Adaptador de saída (MySQL + Outbox) | `src/pagamento/adapters/out/cobranca-repositorio-mysql.ts` |
| `GatewayPagamentoMock` | Adaptador de saída (gateway simulado) | `src/pagamento/adapters/out/gateway-pagamento-mock.ts` |
| `EventosPublicadorRabbit` | Adaptador de saída (RabbitMQ) | `src/pagamento/adapters/out/eventos-publicador-rabbit.ts` |
| `ContainerPagamento` (`criarApp`), `ConectarRabbit` (`conectarRabbit`) | Infraestrutura / Composição | `src/pagamento/infrastructure/container.ts`, `src/pagamento/infrastructure/rabbit.ts` |

## Fluxo de `CobrarPedido.executar`

1. Valida e instancia `new Cobranca({ pedidoId, valor })` no domínio (`pedidoId` e `valor` positivos e finitos; `simularRecusa` booleano).
2. Chama `CobrancaRepositorio.obterOuCriar`, que abre transação no MySQL com `INSERT ... ON DUPLICATE KEY UPDATE` + `SELECT ... FOR UPDATE` para garantir idempotência por `pedidoId`.
3. Se ainda não há evento registrado na outbox (`pagamento_eventos`), invoca o callback `autorizar` (que chama `GatewayPagamento.autorizar`), atualiza o status da cobrança e grava o evento `PagamentoAprovado` ou `PagamentoRecusado` na tabela `pagamento_eventos` na mesma transação.
4. Chama `republicarPendentes()`, que drena a outbox (`SELECT ... FOR UPDATE SKIP LOCKED`) via `EventosPublicador.publicar` (se o broker estiver fora, um worker periódico em `ContainerPagamento` tenta novamente a cada 2s).
5. Devolve `ResultadoCobranca` (`{ cobrancaId, status }`) com HTTP `201`.

## Observações

- **Domínio isolado (RNF01):** `Cobranca` valida invariantes de pedido e valor sem depender de HTTP, SQL ou AMQP.
- **Substituição do gateway (RNF02):** trocar `GatewayPagamentoMock` por um provedor real exige apenas implementar `GatewayPagamento` e ajustar `ContainerPagamento`.
- **Retorno síncrono + evento (ADR-0005):** a rota responde o status da cobrança na criação (`aprovado` ou `recusado`) e a outbox garante a publicação do evento para Pedidos e Estoque.
