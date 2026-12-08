# C4 — Diagrama de Código: serviço de Estoque (nível 4)

Detalha em **UML (diagrama de classes)** a implementação real do serviço de **Estoque** em `src/estoque/`, alinhado ao [workspace.dsl](workspace.dsl).

O serviço segue Clean Architecture + Arquitetura Hexagonal ([ADR-0001](../adr/0001-estilo-arquitetural.md)): o domínio (`ItemEstoque` e `Reserva`) e os casos de uso (`ReservarEstoque`, `AplicarResultadoPagamento`) são independentes de Express, MySQL e RabbitMQ.

> **Escopo da demonstração:** as rotas futuras de consulta de disponibilidade (`RF02`, `RF04`) e ajuste administrativo de saldo (`RF10`) constam nos diagramas de Container e Componentes como não implementadas; o serviço implementado expõe `POST /reservas` e consome os eventos de resultado de pagamento (ADR-0004).

## Visão 1 — Núcleo (`domain`, `ports`, `usecases`)

```mermaid
classDiagram
    namespace domain {
        class ItemEstoque {
            +produtoId: number
            +saldo: number
            +reservado: number
            +disponivel: number
            +podeReservar(quantidade: number) boolean
            +reservar(quantidade: number) void
            +validarMovimento(quantidade: number) void
            +baixar(quantidade: number) void
            +liberar(quantidade: number) void
        }
        class Reserva {
            <<valueObject>>
            +pedidoId: number
            +itens: ItemReserva[]
        }
        class ItemReserva {
            <<valueObject>>
            +produtoId: number
            +quantidade: number
        }
        class ValidadorReserva {
            <<module>>
            +validarId(id: unknown) boolean
            +normalizarReserva(dados: unknown) Reserva
        }
        class TipoResultadoPagamento {
            <<enumeration>>
            PagamentoAprovado
            PagamentoRecusado
        }
    }

    namespace ports {
        class ReservarEstoquePorta {
            <<interface>>
            +executar(dados: unknown) Promise~ResultadoReserva~
        }
        class AplicarResultadoPagamentoPorta {
            <<interface>>
            +executar(dados: unknown) Promise~void~
        }
        class EstoqueRepositorio {
            <<interface>>
            +reservar(pedidoId: number, itens: ItemReserva[]) Promise~ResultadoReserva~
            +aplicarResultado(pedidoId: number, evento: TipoResultadoPagamento) Promise~void~
        }
        class ResultadoReserva {
            <<DTO>>
            +ok: boolean
            +motivo?: string
        }
    }

    namespace usecases {
        class ReservarEstoque {
            -estoqueRepositorio: EstoqueRepositorio
            +executar(dados: unknown) Promise~ResultadoReserva~
        }
        class AplicarResultadoPagamento {
            -estoqueRepositorio: EstoqueRepositorio
            +executar(dados: unknown) Promise~void~
        }
    }

    Reserva "1" *-- "1..*" ItemReserva : compoe
    ValidadorReserva ..> Reserva : retorna

    ReservarEstoque ..|> ReservarEstoquePorta : implementa
    AplicarResultadoPagamento ..|> AplicarResultadoPagamentoPorta : implementa

    ReservarEstoque --> EstoqueRepositorio : usa
    ReservarEstoque ..> ValidadorReserva : normaliza entrada
    ReservarEstoque ..> ResultadoReserva : retorna
    ReservarEstoquePorta ..> ResultadoReserva : retorna

    AplicarResultadoPagamento --> EstoqueRepositorio : usa
    AplicarResultadoPagamento ..> ValidadorReserva : valida pedidoId
    AplicarResultadoPagamento ..> TipoResultadoPagamento : verifica evento

    EstoqueRepositorio ..> ItemReserva : recebe
    EstoqueRepositorio ..> TipoResultadoPagamento : recebe
    EstoqueRepositorio ..> ResultadoReserva : retorna
```

## Visão 2 — Adaptadores e Composição (`ports`, `adapters_in`, `adapters_out`, `infrastructure`)

```mermaid
classDiagram
    namespace ports {
        class ReservarEstoquePorta {
            <<interface>>
            +executar(dados: unknown) Promise~ResultadoReserva~
        }
        class AplicarResultadoPagamentoPorta {
            <<interface>>
            +executar(dados: unknown) Promise~void~
        }
        class EstoqueRepositorio {
            <<interface>>
            +reservar(pedidoId: number, itens: ItemReserva[]) Promise~ResultadoReserva~
            +aplicarResultado(pedidoId: number, evento: TipoResultadoPagamento) Promise~void~
        }
    }

    namespace adapters_in {
        class RotaEstoque {
            <<module>>
            -reservarEstoque: ReservarEstoquePorta
            +POST_reservas(req, res, next) Promise~void~
        }
        class ConsumidorResultadoPagamento {
            <<module>>
            -aplicarResultadoPagamento: AplicarResultadoPagamentoPorta
            +consumir(canal, fila) Promise~void~
        }
    }

    namespace adapters_out {
        class EstoqueRepositorioMysql {
            -pool: Pool
            +transacao(operacao) Promise~T~
            +reservar(pedidoId: number, itens: ItemReserva[]) Promise~ResultadoReserva~
            +aplicarResultado(pedidoId: number, evento: TipoResultadoPagamento) Promise~void~
        }
    }

    namespace infrastructure {
        class ContainerEstoque {
            <<module>>
            +criarApp() Promise~Express~
        }
        class ConectarRabbit {
            <<module>>
            +conectarRabbit(config, instalar) Promise~RabbitClient~
        }
    }

    RotaEstoque --> ReservarEstoquePorta : chama
    ConsumidorResultadoPagamento --> AplicarResultadoPagamentoPorta : chama

    EstoqueRepositorioMysql ..|> EstoqueRepositorio : implementa

    ContainerEstoque ..> EstoqueRepositorioMysql : cria
    ContainerEstoque ..> ReservarEstoquePorta : compoe ReservarEstoque
    ContainerEstoque ..> AplicarResultadoPagamentoPorta : compoe AplicarResultadoPagamento
    ContainerEstoque ..> RotaEstoque : injeta porta
    ContainerEstoque ..> ConectarRabbit : inicializa
    ContainerEstoque ..> ConsumidorResultadoPagamento : instala consumidor
```

## Mapeamento para os arquivos (`src/estoque/`)

| Classe / Interface / Módulo | Camada | Arquivo |
|---|---|---|
| `ItemEstoque` | Domínio | `src/estoque/domain/item-estoque.ts` |
| `Reserva`, `ItemReserva`, `TipoResultadoPagamento`, `ValidadorReserva` (`validarId`, `normalizarReserva`) | Domínio | `src/estoque/domain/reserva.ts` |
| `erro`, `registro`, `mensagemErro`, `statusErro` | Domínio | `src/estoque/domain/erro.ts` |
| `ReservarEstoquePorta`, `AplicarResultadoPagamentoPorta`, `EstoqueRepositorio`, `ResultadoReserva` | Aplicação (portas) | `src/estoque/application/ports/index.ts` |
| `ReservarEstoque` | Aplicação (caso de uso) | `src/estoque/application/usecases/reservar-estoque.ts` |
| `AplicarResultadoPagamento` | Aplicação (caso de uso) | `src/estoque/application/usecases/aplicar-resultado-pagamento.ts` |
| `RotaEstoque` (`rotaEstoque`) | Adaptador de entrada (HTTP) | `src/estoque/adapters/in/rota-estoque.ts` |
| `ConsumidorResultadoPagamento` (`consumir`) | Adaptador de entrada (RabbitMQ) | `src/estoque/adapters/in/consumidor-resultado-pagamento.ts` |
| `EstoqueRepositorioMysql` | Adaptador de saída (MySQL) | `src/estoque/adapters/out/estoque-repositorio-mysql.ts` |
| `ContainerEstoque` (`criarApp`), `ConectarRabbit` (`conectarRabbit`) | Infraestrutura / Composição | `src/estoque/infrastructure/container.ts`, `src/estoque/infrastructure/rabbit.ts` |

## Fluxos principais (ADR-0004 e RNF03)

1. **Reserva atômica (`ReservarEstoque.executar`):** `normalizarReserva` consolida itens repetidos e ordena por `produtoId` (evitando deadlocks). `EstoqueRepositorioMysql.reservar` serializa por `pedidoId` com `INSERT ... ON DUPLICATE KEY UPDATE` + `SELECT ... FOR UPDATE`, verifica se `saldo - reservado >= quantidade` e grava os itens em `reservas` na mesma transação.
2. **Baixa ou liberação (`AplicarResultadoPagamento.executar`):** o consumidor escuta `pagamento.aprovado` e `pagamento.recusado` (com filas `.retry` de TTL 2s e `.erro` após 3 tentativas). Se a reserva ainda está `pendente`, `PagamentoAprovado` reduz `saldo` e `reservado` (`baixada`) e `PagamentoRecusado` reduz apenas `reservado` (`liberada`).
3. **Evolução prevista:** os casos de uso `ConsultarDisponibilidade` (RF02/RF04) e `AjustarSaldo` (RF10) entram como novos casos de uso em `application/usecases/` reutilizando `ItemEstoque` e `EstoqueRepositorio`.
