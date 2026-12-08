# Loja Virtual

Trabalho final de Arquitetura de Software. Sistema de e-commerce documentado com o modelo C4 (Structurizr) e implementado parcialmente.

> Status: em definição. Itens marcados com **[A DEFINIR]** dependem de decisão do grupo.

## Sumário

- [Escopo](#escopo)
- [Atores](#atores)
- [Requisitos funcionais](#requisitos-funcionais)
- [Requisitos não funcionais](#requisitos-não-funcionais)
- [Fluxo principal da demonstração](#fluxo-principal-da-demonstração)
- [Decisões arquiteturais pendentes](#decisões-arquiteturais-pendentes)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Como executar](#como-executar)
- [Equipe e divisão de atividades](#equipe-e-divisão-de-atividades)
- [Calendário](#calendário)

## Escopo

Loja virtual com catálogo, carrinho, pedidos e controle de estoque, com integração de pagamento e notificações. A inspiração em Amazon e Mercado Livre vem da busca, da página de produto, do checkout e do acompanhamento de pedido, mantendo interface minimalista e foco em objetividade.

**Premissa (a validar):** uma única loja, administrada por um perfil interno. Não é um marketplace com vários vendedores.

**Fora de escopo:** avaliações, recomendações, cupons, cálculo de frete real, devoluções e chat.

**Estilo arquitetural:** SOA, com cada serviço desenhado em **Clean/Hexagonal** ([ADR-0001](docs/adr/0001-estilo-arquitetural.md)).

## Atores

| Ator | Tipo | Descrição |
|---|---|---|
| Visitante | Primário | Navega e busca produtos sem login |
| Cliente | Primário | Visitante autenticado, que compra e acompanha pedidos |
| Administrador | Primário | Gerencia catálogo e estoque |
| Gateway de Pagamento | Externo (simulado) | Autoriza ou recusa pagamentos |
| Serviço de Notificação | Externo (simulado) | Envia e-mail ou push ao cliente |

### Diagrama de casos de uso

![Diagrama de casos de uso da Loja Virtual](docs/use-cases/casos-de-uso2.png)

O Cliente herda de Visitante, então também busca produtos e vê detalhes (RF01, RF02). Fonte em Mermaid: [casos-de-uso.md](docs/use-cases/casos-de-uso.md).

## Requisitos funcionais

Escritos no padrão **3C** (Card, Conversa, Confirmação).

### RF01: Buscar produtos (Visitante)
- **Card:** Como visitante, quero buscar e filtrar produtos por nome, categoria e faixa de preço, para encontrar o que preciso rapidamente.
- **Conversa:** Busca textual simples ou com índice? Critérios de ordenação?
- **Confirmação:** Dado o termo "caneta", quando busco, então vejo só produtos cujo nome ou descrição o contêm. Dado um filtro de preço, então nenhum item fora da faixa aparece.

### RF02: Ver detalhes do produto (Visitante)
- **Card:** Como visitante, quero ver foto, descrição, preço e disponibilidade, para decidir a compra.
- **Conversa:** Quantas imagens por produto? Exibir a quantidade exata em estoque ou só "disponível/indisponível"?
- **Confirmação:** Dado um produto sem estoque, então a página mostra "indisponível" e desabilita "adicionar ao carrinho".

### RF03: Cadastro e login (Cliente)
- **Card:** Como cliente, quero criar conta e autenticar, para comprar e consultar meus pedidos.
- **Conversa:** Autenticação própria ou delegada (OAuth)? Endereço de entrega fica no cadastro ou no checkout?
- **Confirmação:** Dado um e-mail já cadastrado, então o cadastro é rejeitado. Dadas credenciais inválidas, então o acesso é negado.

### RF04: Gerenciar carrinho (Cliente)
- **Card:** Como cliente, quero adicionar, remover e alterar a quantidade de itens no carrinho, para montar minha compra.
- **Conversa:** O carrinho persiste entre sessões? Adicionar ao carrinho reserva estoque? (sugestão: não)
- **Confirmação:** Dado um item no carrinho, quando altero a quantidade, então o subtotal é recalculado. Dada uma quantidade acima do estoque, então a alteração é rejeitada.

### RF05: Finalizar compra (Cliente) — fluxo principal
- **Card:** Como cliente, quero transformar meu carrinho em um pedido, para efetivar a compra.
- **Conversa:** O estoque é reservado na criação do pedido ou só após o pagamento? Qual o prazo de expiração de pedidos não pagos?
- **Confirmação:** Dado um carrinho válido, quando finalizo, então um pedido com status "Aguardando pagamento" é criado e o estoque é reservado. Dado que um item esgotou nesse intervalo, então o pedido não é criado e o cliente é informado.

### RF06: Pagar pedido (Cliente, Gateway) — fluxo principal
- **Card:** Como cliente, quero pagar meu pedido por um meio de pagamento, para concluir a compra.
- **Conversa:** Quais meios simular (cartão, PIX, boleto)? O retorno do gateway é síncrono ou por evento?
- **Confirmação:** Dado pagamento aprovado, então o pedido passa a "Pago" e o estoque é baixado definitivamente. Dado pagamento recusado, então o pedido passa a "Cancelado" e a reserva é liberada imediatamente, sem reduzir o saldo total. O pedido cancelado não pode ser pago novamente; outra compra cria um novo pedido e valida/reserva estoque novamente. Falhas técnicas de comunicação não equivalem a recusa definitiva.

### RF07: Acompanhar pedidos (Cliente)
- **Card:** Como cliente, quero ver a lista e o status dos meus pedidos, para saber em que etapa estão.
- **Conversa:** Quais status? (sugestão: Aguardando pagamento, Pago, Enviado, Entregue, Cancelado)
- **Confirmação:** Dado um cliente com pedidos, então ele vê apenas os seus, com o status atual.

### RF08: Receber notificações (Cliente, Serviço de Notificação) — fluxo principal
- **Card:** Como cliente, quero ser avisado quando o status do pedido mudar, para não precisar consultar o sistema.
- **Conversa:** Quais canais? A falha no envio deve bloquear o pedido? (sugestão: não)
- **Confirmação:** Dada uma mudança de status, então uma notificação é enviada. Dada falha no envio, então o pedido não é afetado e há nova tentativa ou registro do erro.

### RF09: Gerenciar catálogo (Administrador)
- **Card:** Como administrador, quero cadastrar, editar e desativar produtos, para manter o catálogo atualizado.
- **Conversa:** Exclusão física ou lógica? (sugestão: lógica, para preservar o histórico de pedidos)
- **Confirmação:** Dado um produto desativado, então ele some da busca, mas continua visível nos pedidos antigos.

### RF10: Controlar estoque (Administrador)
- **Card:** Como administrador, quero ajustar e consultar o estoque, para evitar venda de itens indisponíveis.
- **Conversa:** Como tratar concorrência (dois clientes comprando a última unidade)?
- **Confirmação:** Dado 1 unidade em estoque e dois pedidos simultâneos, então apenas um é aceito.

## Requisitos não funcionais

| ID | Requisito | Verificação |
|---|---|---|
| RNF01 | O domínio não pode depender de framework, banco ou serviços externos (gateway e notificação acessados por interfaces) | Revisão de dependências e testes de domínio sem infraestrutura |
| RNF02 | Pagamento e notificação devem ser substituíveis por simulações | Troca de adaptador sem alterar o domínio |
| RNF03 | Nenhuma venda além do estoque disponível | Teste de concorrência (RF10) |
| RNF04 | Senhas armazenadas com hash | Inspeção do banco |
| RNF05 | Código e diagramas C4 (Structurizr) consistentes | Revisão na entrega de 01/12 |

## Fluxo principal da demonstração

RF01 a RF10 formam o mínimo viável. Para a apresentação, será implementado o fluxo **RF04 → RF05 → RF06 → RF08**, com **RF10** como suporte. Ele exercita portas e adaptadores (pagamento, notificação, persistência) e a comunicação entre componentes.

## Decisões arquiteturais pendentes

Cada decisão deve virar um ADR em `docs/adr/`.

1. **Estilo arquitetural: DECIDIDO** — SOA, com Clean/Hexagonal em cada serviço ([ADR-0001](docs/adr/0001-estilo-arquitetural.md)).
2. **Fronteiras dos serviços: DECIDIDO** — Catálogo, Estoque, Pedidos (inclui carrinho), Pagamento, Notificação e Identidade no C4; a demonstração implementa Pedidos, Estoque, Pagamento e Notificação ([ADR-0002](docs/adr/0002-fronteiras-dos-servicos.md)).
3. **Comunicação entre serviços: DECIDIDO** — REST síncrono para comandos com resposta imediata e eventos para resultado de pagamento e notificações; API Gateway único como ponto de entrada ([ADR-0003](docs/adr/0003-comunicacao-entre-servicos.md)).
4. **Reserva de estoque: DECIDIDO** — na criação do pedido; baixa no pagamento aprovado e cancelamento com liberação no recusado ([ADR-0004](docs/adr/0004-reserva-de-estoque.md)).
5. **Retorno do gateway: DECIDIDO** — resposta síncrona da cobrança + evento publicado sempre; o estado final muda só pelo evento ([ADR-0005](docs/adr/0005-retorno-do-gateway.md)).
6. **API Gateway: DECIDIDO** — Nginx como gateway (roteamento, `auth_request` e proteção de borda); a validação do checkout fica em Pedidos ([ADR-0006](docs/adr/0006-api-gateway-nginx.md)).
7. **Autenticação [A DEFINIR]:** própria ou delegada. Fora da demonstração (cliente fixo).

## Estrutura do repositório

```
.
├── README.md
├── docker-compose.yml      # sobe MySQL, RabbitMQ, o gateway (Nginx) e as 4 APIs
├── docs/                   # [README](docs/README.md) - adr/, c4/, use-cases/
├── frontend/               # [README](frontend/README.md) - interface web React + Vite
├── scripts/                # [README](scripts/README.md) - backend.cjs (install/build/typecheck)
├── tests/                  # [README](tests/README.md) - unidade, tipos, integração, recuperação
└── src/                    # [README](src/README.md) - backend (4 serviços em Node.js + Express e gateway em Nginx)
    ├── mysql/init/         # schema e seed do banco (executados na 1ª subida)
    ├── gateway/            # API Gateway em Nginx (nginx.conf) - POST /checkout
    ├── pedidos/            # API de Pedido - POST /pedidos
    ├── estoque/            # API de Estoque - POST /reservas
    ├── pagamento/          # API de Pagamento - POST /cobrancas
    └── notificacao/        # API de Notificação - GET /notificacoes
```

Cada serviço segue o padrão Clean/Hexagonal (ADR-0001): `domain/` (entidade), `application/` (casos de uso + portas com DIP), `adapters/in` e `adapters/out` (adaptadores de banco, RabbitMQ e demais APIs) e `infrastructure/` (configuração e composição).

## Como executar

Requisitos: Docker com Docker Compose. O backend usa TypeScript com
`strict: true`, compilado para CommonJS/Node.js 20. Cada serviço mantém seu
próprio `tsconfig.json`, `package.json` e lockfile.

Para compilar e testar localmente (Node.js 20 e npm):

```bash
npm run install:services   # npm ci em cada um dos quatro serviços
npm run build              # gera src/<servico>/dist
npm run typecheck          # verifica os quatro serviços sem gerar JavaScript
npm test                   # build, contratos de tipos e testes unitários/arquiteturais
```

Para executar um serviço fora do Docker, configure as variáveis de ambiente
de banco, broker e URLs conforme `infrastructure/config.ts`, depois execute
`npm --prefix src/<servico> start`. Para desenvolvimento, use
`npm --prefix src/<servico> run dev` para recompilar e, em outro terminal,
`npm --prefix src/<servico> run dev:serve` para reiniciar o JavaScript compilado.
O primeiro build deve existir antes de iniciar `dev:serve`.

As portas são interfaces TypeScript em `application/ports/`. Os casos de uso
recebem essas abstrações pelos construtores; os adaptadores concretos usam
`implements`, e `infrastructure/container.ts` realiza a composição em runtime.
Interfaces são apagadas na compilação e não funcionam como classes-base.

Relatório da migração, inventário de arquivos, mapeamento para UML e comandos
de integração: [RELATORIO-TYPESCRIPT-DIP.txt](RELATORIO-TYPESCRIPT-DIP.txt).

```bash
docker compose up -d --build # compila TypeScript e sobe o gateway (Nginx) e as quatro APIs
docker compose down          # para os serviços, preservando o volume MySQL
```

### Front-end demonstrativo

O front-end em `frontend/` usa React, TypeScript e Vite. A vitrine e a
disponibilidade são mocks alinhados aos produtos do seed. O checkout chama o
Gateway real (`POST /checkout`) por um proxy local. Após criar um pedido, o front
consulta o status (`GET /pedidos/:id`) e as notificações (`GET /notificacoes`)
pelo Gateway, apresentando atualizações na própria página. Falhas como estoque
insuficiente ou dados inválidos aparecem em um popup acessível; a sacola é
mantida para revisão ou nova tentativa. **Modo apresentação** continua
disponível para simular o checkout sem backend.

Em um terminal, suba os serviços:

```bash
docker compose up -d --build
```

Em outro terminal, inicie o front-end:

```bash
cd frontend
npm install
npm run dev
```

Abra o endereço mostrado pelo Vite (por padrão `http://localhost:5173`). Para
apresentar apenas a interface, sem subir o backend, ative **Modo apresentação**
na sacola. Nesse modo não há atualização de status ou notificação real.

Testes automatizados da interface, com respostas HTTP simuladas:

```bash
npm test --prefix frontend
npm run build --prefix frontend
```

Eles cobrem busca/filtros, sacola e total, contrato de checkout, respostas de
erro (incluindo reserva recusada), tentativa novamente, pagamento recusado e
falha de conexão. Não substituem a execução de integração com os serviços.

Portas:

| Serviço | Porta | Endpoint |
|---|---|---|
| API Gateway (Nginx) | 3000 | `POST /checkout`, `GET /pedidos/:id`, `GET /notificacoes` |
| Pedidos | 3001 | `POST /pedidos`, `GET /pedidos/:id?clienteId=...`, `GET /pedidos/:id/acesso?clienteId=...` (usada pelo gateway) |
| Estoque | 3002 | `POST /reservas` |
| Pagamento | 3003 | `POST /cobrancas` |
| Notificação | 3004 | `GET /notificacoes?pedidoId=...` |
| MySQL | 3307 | banco `loja_virtual` |
| RabbitMQ (painel) | 15672 | login `loja` / `loja` |

Exemplo de fluxo principal (dados mockados):

```bash
curl -X POST http://localhost:3000/checkout \
  -H 'content-type: application/json' \
  -d '{"clienteId":"cliente-1","itens":[{"produtoId":1,"quantidade":2}]}'
# -> pedido criado e, em seguida, evento de pagamento o leva a "Pago"
```

### Demonstração de falhas ao vivo (requests)

1. **Pagamento recusado** (pedido passa a `Cancelado`, libera reserva sem baixar saldo e notifica o motivo):
```bash
curl -X POST http://localhost:3000/checkout \
  -H 'content-type: application/json' \
  -d '{"clienteId":"cliente-1","itens":[{"produtoId":1,"quantidade":1}],"simularRecusa":true}'
```

2. **Falta de estoque** (retorna `409` e remove o pedido em `pedidos`):
```bash
curl -X POST http://localhost:3000/checkout \
  -H 'content-type: application/json' \
  -d '{"clienteId":"cliente-1","itens":[{"produtoId":1,"quantidade":9999}]}'
```

3. **Perda de notificação / queda de serviço** (mensagens preservadas em `.retry` / `.erro` no RabbitMQ):
```bash
docker compose stop notificacao
curl -X POST http://localhost:3000/checkout \
  -H 'content-type: application/json' \
  -d '{"clienteId":"cliente-1","itens":[{"produtoId":1,"quantidade":1}]}'
docker compose start notificacao
# -> após religar, a notificação pendente é entregue normalmente
```

### Cancelamento por pagamento recusado

O checkout continua respondendo inicialmente `Aguardando pagamento`. Após o evento,
o status definitivo é `Pago` ou `Cancelado`, consultável pelo Gateway. O aviso de
cancelamento inclui o motivo `pagamento recusado`. Repetir uma cobrança recusada
retorna HTTP 409; para comprar novamente, use um novo checkout.

A revisão do [ADR-0004](docs/adr/0004-reserva-de-estoque.md) foi aprovada em
01/12/2026. O schema e os dados existentes são preservados; os relatórios anteriores
registram decisões e resultados históricos. O relatório desta alteração está em
[RELATORIO-CANCELAMENTO.txt](RELATORIO-CANCELAMENTO.txt).

O frontend real já renderiza o status retornado. Seu modo de apresentação ainda
simula `Aguardando pagamento` mesmo na recusa e deve ser alinhado pela equipe do
frontend; nenhum arquivo do frontend foi alterado nesta implementação.

### Unit of Work e integridade local

Pedidos, Estoque, Pagamento e Notificação possuem uma porta `UnidadeDeTrabalho`
e adaptadores MySQL que fornecem repositórios na mesma conexão transacional.
Gateway não usa UoW, pois não possui persistência. Chamadas HTTP, envio e RabbitMQ
ocorrem fora das transações. Pedidos e Pagamento gravam seus eventos em outboxes
locais e os publicam depois do commit, com recuperação e consumidores idempotentes.

**Banco já inicializado:** antes de subir esta versão, aplique somente a migração
aditiva abaixo. Em volumes novos ela roda pelo entrypoint junto dos demais scripts.

```bash
docker compose exec -T mysql mysql -uroot -proot loja_virtual < src/mysql/init/005_unit_of_work.sql
```

A migração não apaga dados. Uma falha técnica no checkout preserva o pedido para
reconciliação; somente uma reserva recusada definitivamente remove o pedido ainda
não cobrado. Autorizações concorrentes ou incertas retornam 503, sem reautorizar
automaticamente. Uma recusa definitiva continua cancelando o pedido e retornando
409 em novas tentativas de cobrança. Intenções de notificação pendentes não são
exibidas por `GET /notificacoes` até a confirmação do envio.

Diagnóstico, limites, testes, proposta de Saga e referências de Fowler:
[RELATORIO-UNIT-OF-WORK.md](RELATORIO-UNIT-OF-WORK.md).

## Equipe e divisão de atividades

| Integrante | Responsabilidades |
|---|---|
| Josias | Docker Compose e Dockerfiles, schema/seed do MySQL, gateway, serviço de Pedidos, tratamento de exceções (rollback e retry/DLQ), front-end, testes e documentação |
| Rafael | Serviços de Estoque, Pagamento e Notificação, dados mockados e roteiro da demonstração |

## Calendário

| Data | Entrega |
|---|---|
| 16/11 e 17/11 | Equipe alinhada, aplicação e funcionalidades documentadas, estilo arquitetural selecionado, repositório criado, diagramas de Contexto e Container |
| 22/11 | Revisão das entregas: backend rodando no Docker com dados mockados e apresentação |
| 23/11 e 24/11 | Diagramas de Componentes e Código |
| 01/12, 07/12 e 08/12 | Código rodando, conformidade com os diagramas e apresentação para a turma |