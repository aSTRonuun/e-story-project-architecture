# C4 — Diagrama de Código: serviço de Pedidos (nível 4)

Detalha em **UML (diagrama de classes)** a implementação real do serviço de **Pedidos** em `src/pedidos/`, alinhado ao [diagrama de Componentes de Pedidos](componentes-pedidos.md) e ao [workspace.dsl](workspace.dsl).

O serviço segue Clean Architecture + Arquitetura Hexagonal ([ADR-0001](../adr/0001-estilo-arquitetural.md)): `domain/` e `application/` não conhecem Express, MySQL, `fetch` ou RabbitMQ; todas as dependências externas passam por `application/ports`.

> **Escopo da demonstração (ADR-0002 / ADR-0006):** os módulos de **Carrinho** (`RF04`) e cliente REST de **Catálogo** estão previstos nos diagramas de Container/Componentes, mas fora da demonstração (os produtos vêm de uma tabela seed lida por `PedidoRepositorioMysql.buscarProdutos`). Por outro lado, o código implementado inclui `normalizarCheckout` em `domain/checkout.ts` e `verificarAcesso` para o `auth_request` do Nginx (ADR-0006).

## Visão 1 — Núcleo (`domain`, `ports`, `usecases`)

```mermaid
classDiagram
    namespace domain {
        class Pedido {
            +id?: number
            +clienteId: string
            +itens: ItemPedido[]
            +total: number
            +status: StatusPedido
            +criadoEm?: Date
            +criar(dados) Pedido$
            +pagar() void
            +cancelar() void
        }
        class ItemPedido {
            <<valueObject>>
            +produtoId: number
            +nomeProduto: string
            +precoUnitario: number
            +quantidade: number
        }
        class StatusPedido {
            <<enumeration>>
            AGUARDANDO_PAGAMENTO
            PAGO
            CANCELADO
        }
        class ValidadorCheckout {
            <<module>>
            +normalizarCheckout(dados: unknown) CheckoutValido
        }
        class CheckoutValido {
            <<DTO>>
            +clienteId: string
            +itens: ItemReserva[]
            +simularRecusa: boolean
        }
    }

    namespace ports {
        class FinalizarCompraPorta {
            <<interface>>
            +executar(dados: Checkout) Promise~ResultadoCheckout~
        }
        class ConsultarPedidoPorta {
            <<interface>>
            +executar(id: number, clienteId: string) Promise~PedidoConsultado~
            +verificarAcesso(id: number, clienteId: string) Promise~boolean~
        }
        class ProcessarResultadoPagamentoPorta {
            <<interface>>
            +executar(dados: EventoPagamento) Promise~void~
        }
        class PedidoRepositorio {
            <<interface>>
            +inserir(pedido: Pedido) Promise~number~
            +inserirItens(pedidoId: number, itens: ItemPedido[]) Promise~void~
            +buscarPorId(id: number) Promise~PedidoPersistido~
            +buscarPorIdDoCliente(id: number, clienteId: string) Promise~PedidoPersistido~
            +pertenceAoCliente(id: number, clienteId: string) Promise~boolean~
            +atualizarStatus(id: number, status: StatusPedido) Promise~void~
            +buscarProdutos(ids: number[]) Promise~ProdutoMock[]~
            +remover(pedidoId: number) Promise~void~
        }
        class EstoqueApi {
            <<interface>>
            +reservar(pedidoId: number, itens: ItemReserva[]) Promise~ResultadoReserva~
        }
        class PagamentoApi {
            <<interface>>
            +cobrar(pedidoId: number, valor: number, opcoes?: OpcoesCobranca) Promise~ResultadoCobranca~
        }
        class EventosPublicador {
            <<interface>>
            +publicar(routingKey: string, mensagem: EventoStatus) Promise~void~
        }
        class Checkout {
            <<DTO>>
            +clienteId: string
            +itens: ItemCheckout[]
            +simularRecusa?: boolean
        }
        class ResultadoCheckout {
            <<DTO>>
            +pedidoId: number
            +status: StatusPedido
            +total: number
            +pagamentoSolicitado: string
        }
        class PedidoConsultado {
            <<DTO>>
            +pedidoId: number
            +clienteId: string
            +status: StatusPedido
            +total: number
            +itens: ItemConsultado[]
        }
        class EventoPagamento {
            <<DTO>>
            +evento: string
            +pedidoId: number
            +valor?: number
            +data?: string
        }
        class EventoStatus {
            <<DTO>>
            +evento: string
            +pedidoId: number
            +status: StatusPedido
            +motivo?: string
            +data: string
        }
    }

    namespace usecases {
        class FinalizarCompra {
            -pedidoRepositorio: PedidoRepositorio
            -estoqueApi: EstoqueApi
            -pagamentoApi: PagamentoApi
            +executar(dados: Checkout) Promise~ResultadoCheckout~
        }
        class ConsultarPedido {
            -pedidoRepositorio: PedidoRepositorio
            +executar(id: number, clienteId: string) Promise~PedidoConsultado~
            +verificarAcesso(id: number, clienteId: string) Promise~boolean~
        }
        class ProcessarResultadoPagamento {
            -pedidoRepositorio: PedidoRepositorio
            -eventosPublicador: EventosPublicador
            -processados: Set~string~
            +executar(dados: EventoPagamento) Promise~void~
        }
    }

    Pedido "1" *-- "1..*" ItemPedido : compoe
    Pedido --> StatusPedido

    ValidadorCheckout ..> CheckoutValido : retorna

    FinalizarCompra ..|> FinalizarCompraPorta : implementa
    ConsultarPedido ..|> ConsultarPedidoPorta : implementa
    ProcessarResultadoPagamento ..|> ProcessarResultadoPagamentoPorta : implementa

    FinalizarCompra --> PedidoRepositorio : usa
    FinalizarCompra --> EstoqueApi : reserva
    FinalizarCompra --> PagamentoApi : cobra
    FinalizarCompra ..> ValidadorCheckout : normaliza entrada
    FinalizarCompra ..> Pedido : cria
    FinalizarCompra ..> Checkout : recebe
    FinalizarCompra ..> ResultadoCheckout : retorna

    ConsultarPedido --> PedidoRepositorio : consulta
    ConsultarPedido ..> PedidoConsultado : retorna

    ProcessarResultadoPagamento --> PedidoRepositorio : atualiza
    ProcessarResultadoPagamento --> EventosPublicador : publica status
    ProcessarResultadoPagamento ..> EventoPagamento : recebe
    ProcessarResultadoPagamento ..> EventoStatus : emite
```

## Visão 2 — Adaptadores e Composição (`ports`, `adapters_in`, `adapters_out`, `infrastructure`)

```mermaid
classDiagram
    namespace ports {
        class FinalizarCompraPorta {
            <<interface>>
            +executar(dados: Checkout) Promise~ResultadoCheckout~
        }
        class ConsultarPedidoPorta {
            <<interface>>
            +executar(id: number, clienteId: string) Promise~PedidoConsultado~
            +verificarAcesso(id: number, clienteId: string) Promise~boolean~
        }
        class ProcessarResultadoPagamentoPorta {
            <<interface>>
            +executar(dados: EventoPagamento) Promise~void~
        }
        class PedidoRepositorio {
            <<interface>>
            +inserir(pedido: Pedido) Promise~number~
            +inserirItens(pedidoId: number, itens: ItemPedido[]) Promise~void~
            +buscarPorId(id: number) Promise~PedidoPersistido~
            +buscarPorIdDoCliente(id: number, clienteId: string) Promise~PedidoPersistido~
            +pertenceAoCliente(id: number, clienteId: string) Promise~boolean~
            +atualizarStatus(id: number, status: StatusPedido) Promise~void~
            +buscarProdutos(ids: number[]) Promise~ProdutoMock[]~
            +remover(pedidoId: number) Promise~void~
        }
        class EstoqueApi {
            <<interface>>
            +reservar(pedidoId: number, itens: ItemReserva[]) Promise~ResultadoReserva~
        }
        class PagamentoApi {
            <<interface>>
            +cobrar(pedidoId: number, valor: number, opcoes?: OpcoesCobranca) Promise~ResultadoCobranca~
        }
        class EventosPublicador {
            <<interface>>
            +publicar(routingKey: string, mensagem: EventoStatus) Promise~void~
        }
    }

    namespace adapters_in {
        class RotaPedidos {
            <<module>>
            -finalizarCompra: FinalizarCompraPorta
            -consultarPedido: ConsultarPedidoPorta
            +POST_pedidos(req, res, next) Promise~void~
            +GET_pedido(req, res, next) Promise~void~
            +GET_acesso(req, res, next) Promise~void~
        }
        class ConsumidorResultadoPagamento {
            <<module>>
            -processarResultadoPagamento: ProcessarResultadoPagamentoPorta
            +consumir(canal, fila) Promise~void~
        }
    }

    namespace adapters_out {
        class PedidoRepositorioMysql {
            -pool: Pool
            +inserir(pedido: Pedido) Promise~number~
            +inserirItens(pedidoId: number, itens: ItemPedido[]) Promise~void~
            +buscarPorId(id: number) Promise~PedidoPersistido~
            +buscarPorIdDoCliente(id: number, clienteId: string) Promise~PedidoPersistido~
            +pertenceAoCliente(id: number, clienteId: string) Promise~boolean~
            +atualizarStatus(id: number, status: StatusPedido) Promise~void~
            +buscarProdutos(ids: number[]) Promise~ProdutoMock[]~
            +remover(pedidoId: number) Promise~void~
        }
        class EstoqueApiHttp {
            -baseUrl: string
            +reservar(pedidoId: number, itens: ItemReserva[]) Promise~ResultadoReserva~
        }
        class PagamentoApiHttp {
            -baseUrl: string
            +cobrar(pedidoId: number, valor: number, opcoes?: OpcoesCobranca) Promise~ResultadoCobranca~
        }
        class EventosPublicadorRabbit {
            -exchange: string
            -publicarMensagem: PublicarMensagem
            +publicar(routingKey: string, mensagem: EventoStatus) Promise~void~
        }
    }

    namespace infrastructure {
        class ContainerPedidos {
            <<module>>
            +criarApp() Promise~Express~
        }
    }

    RotaPedidos --> FinalizarCompraPorta : chama
    RotaPedidos --> ConsultarPedidoPorta : chama
    ConsumidorResultadoPagamento --> ProcessarResultadoPagamentoPorta : chama

    PedidoRepositorioMysql ..|> PedidoRepositorio : implementa
    EstoqueApiHttp ..|> EstoqueApi : implementa
    PagamentoApiHttp ..|> PagamentoApi : implementa
    EventosPublicadorRabbit ..|> EventosPublicador : implementa

    ContainerPedidos ..> PedidoRepositorioMysql : cria
    ContainerPedidos ..> EstoqueApiHttp : cria
    ContainerPedidos ..> PagamentoApiHttp : cria
    ContainerPedidos ..> EventosPublicadorRabbit : cria
    ContainerPedidos ..> FinalizarCompraPorta : compoe FinalizarCompra
    ContainerPedidos ..> ConsultarPedidoPorta : compoe ConsultarPedido
    ContainerPedidos ..> ProcessarResultadoPagamentoPorta : compoe ProcessarResultadoPagamento
    ContainerPedidos ..> RotaPedidos : injeta portas
    ContainerPedidos ..> ConsumidorResultadoPagamento : instala consumidor
```

## Mapeamento para os arquivos (`src/pedidos/`)

| Classe / Interface / Módulo | Camada | Arquivo |
|---|---|---|
| `Pedido`, `ItemPedido`, `STATUS`, `StatusPedido` | Domínio | `src/pedidos/domain/pedido.ts` |
| `ValidadorCheckout` (`normalizarCheckout`), `CheckoutValido` | Domínio | `src/pedidos/domain/checkout.ts` |
| `erro`, `registro`, `mensagemErro`, `statusErro` | Domínio | `src/pedidos/domain/erro.ts` |
| Portas (`FinalizarCompraPorta`, `ConsultarPedidoPorta`, `ProcessarResultadoPagamentoPorta`, `PedidoRepositorio`, `EstoqueApi`, `PagamentoApi`, `EventosPublicador`) e DTOs | Aplicação (portas) | `src/pedidos/application/ports/index.ts` |
| `FinalizarCompra` | Aplicação (caso de uso) | `src/pedidos/application/usecases/finalizar-compra.ts` |
| `ConsultarPedido` | Aplicação (caso de uso) | `src/pedidos/application/usecases/consultar-pedido.ts` |
| `ProcessarResultadoPagamento` | Aplicação (caso de uso) | `src/pedidos/application/usecases/processar-resultado-pagamento.ts` |
| `RotaPedidos` (`rotaPedidos`) | Adaptador de entrada (HTTP) | `src/pedidos/adapters/in/rota-pedidos.ts` |
| `ConsumidorResultadoPagamento` | Adaptador de entrada (RabbitMQ) | `src/pedidos/adapters/in/consumidor-resultado-pagamento.ts` |
| `PedidoRepositorioMysql` | Adaptador de saída (MySQL) | `src/pedidos/adapters/out/pedido-repositorio-mysql.ts` |
| `EstoqueApiHttp` | Adaptador de saída (HTTP) | `src/pedidos/adapters/out/estoque-api-http.ts` |
| `PagamentoApiHttp` | Adaptador de saída (HTTP) | `src/pedidos/adapters/out/pagamento-api-http.ts` |
| `EventosPublicadorRabbit` | Adaptador de saída (RabbitMQ) | `src/pedidos/adapters/out/eventos-publicador-rabbit.ts` |
| `ContainerPedidos` (`criarApp`) | Infraestrutura / Composição | `src/pedidos/infrastructure/container.ts` |

## Fluxos principais

1. **Checkout (`FinalizarCompra.executar`):** `normalizarCheckout` valida `clienteId` e `itens` (responsabilidade movida do antigo gateway para Pedidos no ADR-0006); lê os produtos no repositório (`buscarProdutos`), cria `Pedido` com status `Aguardando pagamento` (copiando nome e preço), salva no MySQL para obter `pedidoId`, reserva no `EstoqueApi` e cobra no `PagamentoApi`. Em erro ou estoque insuficiente, remove o pedido (`remover`) para evitar pedidos órfãos.
2. **Consulta e autorização de borda (`ConsultarPedido`):** `executar` retorna os detalhes do pedido apenas se pertencer ao `clienteId`; `verificarAcesso` atende à rota interna `GET /pedidos/:pedidoId/acesso` (`204` ou `403`), usada pelo `auth_request` do Nginx antes de encaminhar notificações (ADR-0006).
3. **Resultado do pagamento (`ProcessarResultadoPagamento`):** consome `pagamento.aprovado` e `pagamento.recusado` com filas `.retry` (TTL 2s) e `.erro` (DLQ após 3 tentativas), atualiza o status para `Pago` quando aprovado, publica `PedidoStatusAlterado` e registra a chave no `Set` em memória apenas após publicar o evento.
