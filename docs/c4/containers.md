# C4 — Diagrama de Container (nível 2)

Abre a caixa "Loja Virtual" do [diagrama de Contexto](contexto.md): o front-end, o API Gateway, os seis serviços e o broker de mensagens, com as pessoas e os sistemas externos ao redor.

Base nas decisões:

- [ADR-0001](../adr/0001-estilo-arquitetural.md): SOA; cada serviço segue Clean Architecture + Arquitetura Hexagonal.
- [ADR-0002](../adr/0002-fronteiras-dos-servicos.md): Catálogo, Estoque, Pedidos (com carrinho), Pagamento, Notificação e Identidade.
- [ADR-0003](../adr/0003-comunicacao-entre-servicos.md): REST para comandos com resposta imediata, eventos para resultado do pagamento e notificações, API Gateway único.
- [ADR-0006](../adr/0006-api-gateway-nginx.md): API Gateway implementado com Nginx (`auth_request`, proteção de borda e validação de entrada em Pedidos).

## Versão C4 nativa do Mermaid

Usa a sintaxe `C4Container`, que o GitHub renderiza. O Mermaid to Excalidraw **não** converte esse tipo; para o Excalidraw use a versão em `flowchart` abaixo.

```mermaid
C4Container
    title Diagrama de Container - Loja Virtual

    Person(visitante, "Visitante", "Navega e busca produtos sem login")
    Person(cliente, "Cliente", "Visitante autenticado. Compra e acompanha pedidos")
    Person(admin, "Administrador", "Gerencia catálogo e estoque")

    System_Boundary(loja, "Loja Virtual") {
        Container(front, "Front-end Web", "A definir", "Interface de busca, carrinho, checkout, acompanhamento de pedidos e administração")
        Container(gateway, "API Gateway", "Nginx", "Ponto único de entrada. Roteia checkout e consultas, confere o dono do pedido com auth_request e limita requisições; autenticação fica fora da demo")

        Container(identidade, "Identidade", "A definir", "Cadastro, login e emissão de token (RF03). Fora da demonstração")
        Container(catalogo, "Catálogo", "A definir", "Produtos, categorias e busca (RF01, RF02, RF09). Fora da implementação na demonstração")
        Container(estoque, "Estoque", "Node.js + Express", "Saldo, reserva, baixa e liberação com controle de concorrência (RF10)")
        Container(pedidos, "Pedidos", "Node.js + Express", "Carrinho, checkout e ciclo de vida dos pedidos (RF04, RF05, RF07)")
        Container(pagamento, "Pagamento", "Node.js + Express", "Cobrança do pedido por porta de saída para o gateway (RF06)")
        Container(notificacao, "Notificação", "Node.js + Express", "Reage a mudanças de status e envia ao cliente (RF08)")

        ContainerQueue(broker, "RabbitMQ", "RabbitMQ", "Eventos entre serviços")
    }

    System_Ext(pagamentoExt, "Gateway de Pagamento", "Sistema externo simulado. Autoriza ou recusa pagamentos")
    System_Ext(notificacaoExt, "Serviço de Notificação", "Sistema externo simulado. Envia e-mail ou push")

    Rel(visitante, front, "Usa", "HTTPS")
    Rel(cliente, front, "Usa", "HTTPS")
    Rel(admin, front, "Usa", "HTTPS")
    Rel(front, gateway, "Chama a API", "HTTPS/JSON")

    Rel(gateway, identidade, "Valida token e autentica", "REST")
    Rel(gateway, catalogo, "Busca produtos e detalhes", "REST")
    Rel(gateway, estoque, "Consulta disponibilidade e ajusta estoque", "REST")
    Rel(gateway, pedidos, "Carrinho, checkout, consulta de pedidos e verificação de dono", "REST")
    Rel(gateway, notificacao, "Consulta notificações do pedido após conferir o dono em Pedidos (auth_request)", "REST")

    Rel(pedidos, estoque, "Reserva estoque", "REST")
    Rel(pedidos, catalogo, "Lê nome e preço do produto", "REST")
    Rel(pedidos, pagamento, "Inicia a cobrança", "REST")

    Rel(pagamento, pagamentoExt, "Solicita a cobrança")
    Rel(notificacao, notificacaoExt, "Envia notificações")

    Rel(pagamento, broker, "Publica PagamentoAprovado e PagamentoRecusado", "Evento")
    Rel(pedidos, broker, "Publica PedidoStatusAlterado", "Evento")
    Rel(broker, pedidos, "Entrega resultado do pagamento", "Evento")
    Rel(broker, estoque, "Entrega resultado do pagamento (baixa ou libera reserva)", "Evento")
    Rel(broker, notificacao, "Entrega mudança de status", "Evento")

    UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

## Versão em flowchart (para o Excalidraw)

Mesmo conteúdo. Linha sólida é chamada REST e linha tracejada é evento via broker.

```mermaid
flowchart LR
    Visitante["Visitante"]
    Cliente["Cliente"]
    Admin["Administrador"]

    subgraph LV["Loja Virtual"]
        Front["Front-end Web"]
        GW["API Gateway"]

        subgraph SVC["Serviços (Clean / Hexagonal)"]
            Identidade["Identidade"]
            Catalogo["Catálogo"]
            Estoque["Estoque"]
            Pedidos["Pedidos (com carrinho)"]
            Pagamento["Pagamento"]
            Notificacao["Notificação"]
        end

        Broker(["Broker de mensagens"])
    end

    PagExt["Gateway de Pagamento (externo simulado)"]
    NotExt["Serviço de Notificação (externo simulado)"]

    Visitante -->|"HTTPS"| Front
    Cliente -->|"HTTPS"| Front
    Admin -->|"HTTPS"| Front
    Front -->|"HTTPS/JSON"| GW

    GW -->|"valida token"| Identidade
    GW -->|"busca produtos"| Catalogo
    GW -->|"disponibilidade e ajuste"| Estoque
    GW -->|"checkout, consulta e verificação de dono"| Pedidos
    GW -->|"consulta notificação após auth_request"| Notificacao

    Pedidos -->|"reserva estoque"| Estoque
    Pedidos -->|"lê nome e preço"| Catalogo
    Pedidos -->|"inicia cobrança"| Pagamento

    Pagamento -->|"solicita cobrança"| PagExt
    Notificacao -->|"envia notificações"| NotExt

    Pagamento -.->|"PagamentoAprovado / Recusado"| Broker
    Pedidos -.->|"PedidoStatusAlterado"| Broker
    Broker -.->|"resultado do pagamento"| Pedidos
    Broker -.->|"baixa ou libera reserva"| Estoque
    Broker -.->|"mudança de status"| Notificacao
```

## Observações

- **Demonstração:** gateway, Pedidos, Estoque, Pagamento e Notificação são implementados. Gateway expõe checkout e consultas; Pedidos expõe checkout e leitura de pedidos; Notificação expõe consulta geral e por pedido. Catálogo e Identidade ficam só no diagrama (ADR-0002): os dados do produto (nome e preço) vêm de uma tabela seed usada como mock pelo serviço de Pedidos.
- **Dados:** cada serviço é dono dos seus dados (ADR-0002). Na demonstração há um único MySQL com tabelas por serviço, e cada serviço acessa apenas as suas.
- **Tecnologias:** serviços em Node.js + Express, API Gateway em Nginx ([ADR-0006](../adr/0006-api-gateway-nginx.md)), broker RabbitMQ, MySQL — tudo orquestrado pelo `docker-compose.yml` na raiz. O front-end demonstrativo chama somente o Gateway; catálogo/disponibilidade seguem mockados.
- **Identidade:** `clienteId` é um identificador de demonstração enviado pelo front; sem o serviço de Identidade, as consultas por cliente não constituem autenticação real.
- **Quem consome o resultado do pagamento:** o diagrama mostra Pedidos (atualiza o status) e Estoque (baixa ou libera a reserva) consumindo o evento — comportamento definido no [ADR-0004](../adr/0004-reserva-de-estoque.md).
- **Retorno do gateway externo:** o Pagamento responde síncrono ao Pedidos e publica o resultado como evento em qualquer caso ([ADR-0005](../adr/0005-retorno-do-gateway.md)).
