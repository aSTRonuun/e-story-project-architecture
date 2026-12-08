# C4 — Diagrama de Código: serviço de Notificação (nível 4)

Detalha em **UML (diagrama de classes)** a implementação real do serviço de **Notificação** em `src/notificacao/`, alinhado ao [workspace.dsl](workspace.dsl).

O serviço segue Clean Architecture + Arquitetura Hexagonal ([ADR-0001](../adr/0001-estilo-arquitetural.md)): reage de forma assíncrona ao evento `PedidoStatusAlterado` (RF08) e expõe a consulta de notificações enviadas, com canal externo substituível por porta de saída (`CanalEnvio`, RNF02).

## Visão 1 — Núcleo (`domain`, `ports`, `usecases`)

```mermaid
classDiagram
    namespace domain {
        class Notificacao {
            +id?: number
            +pedidoId: number
            +canal: CanalNotificacao
            +mensagem: string
            +enviadoEm: Date
        }
        class CanalNotificacao {
            <<enumeration>>
            email
            push
        }
    }

    namespace ports {
        class NotificarMudancaStatusPorta {
            <<interface>>
            +executar(dados: unknown) Promise~void~
        }
        class ListarNotificacoesPorta {
            <<interface>>
            +executar(pedidoId?: number) Promise~Notificacao[]~
        }
        class NotificacaoRepositorio {
            <<interface>>
            +enviarUmaVez(chave: string, notificacao: Aviso, enviar: Function) Promise~void~
            +listar(pedidoId?: number) Promise~Notificacao[]~
        }
        class CanalEnvio {
            <<interface>>
            +enviar(notificacao: Aviso) Promise~ResultadoEnvio~
        }
        class Aviso {
            <<DTO>>
            +pedidoId: number
            +canal: CanalNotificacao
            +mensagem: string
            +enviadoEm: string
        }
        class ResultadoEnvio {
            <<DTO>>
            +ok: boolean
        }
    }

    namespace usecases {
        class NotificarMudancaStatus {
            -notificacaoRepositorio: NotificacaoRepositorio
            -canalEnvio: CanalEnvio
            +executar(dados: unknown) Promise~void~
        }
        class ListarNotificacoes {
            -notificacaoRepositorio: NotificacaoRepositorio
            +executar(pedidoId?: number) Promise~Notificacao[]~
        }
    }

    Notificacao --> CanalNotificacao
    Aviso --> CanalNotificacao

    NotificarMudancaStatus ..|> NotificarMudancaStatusPorta : implementa
    ListarNotificacoes ..|> ListarNotificacoesPorta : implementa

    NotificarMudancaStatus --> NotificacaoRepositorio : usa
    NotificarMudancaStatus --> CanalEnvio : envia por
    NotificarMudancaStatus ..> Aviso : monta

    ListarNotificacoes --> NotificacaoRepositorio : consulta
    ListarNotificacoes ..> Notificacao : retorna
    ListarNotificacoesPorta ..> Notificacao : retorna

    NotificacaoRepositorio ..> Aviso : recebe
    NotificacaoRepositorio ..> Notificacao : retorna
    CanalEnvio ..> Aviso : recebe
    CanalEnvio ..> ResultadoEnvio : retorna
```

## Visão 2 — Adaptadores e Composição (`ports`, `adapters_in`, `adapters_out`, `infrastructure`)

```mermaid
classDiagram
    namespace ports {
        class NotificarMudancaStatusPorta {
            <<interface>>
            +executar(dados: unknown) Promise~void~
        }
        class ListarNotificacoesPorta {
            <<interface>>
            +executar(pedidoId?: number) Promise~Notificacao[]~
        }
        class NotificacaoRepositorio {
            <<interface>>
            +enviarUmaVez(chave: string, notificacao: Aviso, enviar: Function) Promise~void~
            +listar(pedidoId?: number) Promise~Notificacao[]~
        }
        class CanalEnvio {
            <<interface>>
            +enviar(notificacao: Aviso) Promise~ResultadoEnvio~
        }
    }

    namespace adapters_in {
        class RotaNotificacao {
            <<module>>
            -listarNotificacoes: ListarNotificacoesPorta
            +GET_notificacoes(req, res, next) Promise~void~
        }
        class ConsumidorMudancaStatus {
            <<module>>
            -notificarMudancaStatus: NotificarMudancaStatusPorta
            +consumir(canal, fila) Promise~void~
        }
    }

    namespace adapters_out {
        class NotificacaoRepositorioMysql {
            -pool: Pool
            +enviarUmaVez(chave: string, notificacao: Aviso, enviar: Function) Promise~void~
            +listar(pedidoId?: number) Promise~Notificacao[]~
        }
        class CanalEnvioMock {
            +enviar(notificacao: Aviso) Promise~ResultadoEnvio~
        }
    }

    namespace infrastructure {
        class ContainerNotificacao {
            <<module>>
            +criarApp() Promise~Express~
        }
        class ConectarRabbit {
            <<module>>
            +conectarRabbit(config, instalar) Promise~RabbitClient~
        }
    }

    RotaNotificacao --> ListarNotificacoesPorta : chama
    ConsumidorMudancaStatus --> NotificarMudancaStatusPorta : chama

    NotificacaoRepositorioMysql ..|> NotificacaoRepositorio : implementa
    CanalEnvioMock ..|> CanalEnvio : implementa

    ContainerNotificacao ..> NotificacaoRepositorioMysql : cria
    ContainerNotificacao ..> CanalEnvioMock : cria
    ContainerNotificacao ..> NotificarMudancaStatusPorta : compoe NotificarMudancaStatus
    ContainerNotificacao ..> ListarNotificacoesPorta : compoe ListarNotificacoes
    ContainerNotificacao ..> RotaNotificacao : injeta porta
    ContainerNotificacao ..> ConectarRabbit : inicializa
    ContainerNotificacao ..> ConsumidorMudancaStatus : instala consumidor
```

## Mapeamento para os arquivos (`src/notificacao/`)

| Classe / Interface / Módulo | Camada | Arquivo |
|---|---|---|
| `Notificacao`, `CanalNotificacao` | Domínio | `src/notificacao/domain/notificacao.ts` |
| `erro`, `registro`, `mensagemErro`, `statusErro` | Domínio | `src/notificacao/domain/erro.ts` |
| `NotificarMudancaStatusPorta`, `ListarNotificacoesPorta`, `NotificacaoRepositorio`, `CanalEnvio`, `Aviso` | Aplicação (portas) | `src/notificacao/application/ports/index.ts` |
| `NotificarMudancaStatus` | Aplicação (caso de uso) | `src/notificacao/application/usecases/notificar-mudanca-status.ts` |
| `ListarNotificacoes` | Aplicação (caso de uso) | `src/notificacao/application/usecases/listar-notificacoes.ts` |
| `RotaNotificacao` (`rotaNotificacao`) | Adaptador de entrada (HTTP) | `src/notificacao/adapters/in/rota-notificacao.ts` |
| `ConsumidorMudancaStatus` (`consumir`) | Adaptador de entrada (RabbitMQ) | `src/notificacao/adapters/in/consumidor-mudanca-status.ts` |
| `NotificacaoRepositorioMysql` | Adaptador de saída (MySQL) | `src/notificacao/adapters/out/notificacao-repositorio-mysql.ts` |
| `CanalEnvioMock` | Adaptador de saída (provedor simulado) | `src/notificacao/adapters/out/canal-envio-mock.ts` |
| `ContainerNotificacao` (`criarApp`), `ConectarRabbit` (`conectarRabbit`) | Infraestrutura / Composição | `src/notificacao/infrastructure/container.ts`, `src/notificacao/infrastructure/rabbit.ts` |

## Fluxos principais

1. **Envio idempotente (`NotificarMudancaStatus.executar`):** consome `pedido.status.alterado` (com filas `.retry` e `.erro`), valida `evento`, `pedidoId`, `status` e `motivo`, gera chave estável `[pedidoId, status, motivo]` e chama `enviarUmaVez`. O repositório usa `INSERT ... ON DUPLICATE KEY UPDATE` + `SELECT ... FOR UPDATE`; só dispara `CanalEnvio.enviar` e grava `enviado_em` se ainda não foi enviado.
2. **Consulta protegida na borda (`ListarNotificacoes.executar`):** exposta em `GET /notificacoes?pedidoId=`. Na borda, o proxy reverso Nginx executa `auth_request` em Pedidos (`GET /pedidos/:id/acesso`) antes de encaminhar a requisição (ADR-0006).
3. **Substituição de provedor (RNF02):** trocar `CanalEnvioMock` por um adaptador real (SMTP, SendGrid, FCM) altera apenas `adapters/out/` e `ContainerNotificacao`.
