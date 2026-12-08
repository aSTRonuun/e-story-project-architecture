# Roteiro Completo da Apresentação — Loja Virtual (E-Story)

> Trabalho final de Arquitetura de Software · **SOA + Clean/Hexagonal**
> Stack: TypeScript (`strict: true`), Node.js + Express, Nginx (API Gateway), RabbitMQ, MySQL 8.4, React + Vite, Docker Compose e Structurizr (C4)
> Equipe: **Josias** e **Rafael** · Duração estimada: **15 a 20 minutos**
> Deck correspondente: `docs/White and Black Modern Monochrome Minimalist Pitch Deck Presentation.pptx` (16 slides)

---

## Visão geral e divisão sugerida

- **Apresentador 1 (Contexto, ADRs e C4):** ~6 min (Slides 1 a 10)
- **Apresentador 2 (Fluxo, Código, Demo ao vivo e Conclusão):** ~9–12 min (Slides 11 a 16)

### Mapa de slides por bloco

| Bloco | Slides | Foco | Tempo estimado |
|---|---|---|---|
| Abertura e Roteiro | 1 – 2 | Capa e navegação por tópicos | ~0,5 min |
| 1. Contexto do projeto | 3 – 5 | Escopo, estimativas de carga, RFs (`RF04–RF08`, `RF10`) e RNFs | ~2 min |
| 2. Decisões de arquitetura | 6 – 7 | Princípio Clean/Hexagonal e os 6 ADRs (evolução + trade-offs) | ~2–3 min |
| 3. Diagramas C4 | 8 – 10 | Processo Excalidraw → Mermaid → DSL (Claude), métricas no Structurizr e ao vivo | ~2–3 min |
| 4. Fluxo de implementação (Gerar pedidos) | 11 | Jornada síncrona (`POST /checkout`) + eventos assíncronos | ~2–3 min |
| 5. Código | 12 – 13 | Mapa de contratos, código-fonte real e prova de fronteiras via AST | ~3 min |
| 6. Chamada para mostrar projeto rodando | 14 | Transição e roteiro da demonstração ao vivo nos 7 containers | ~5–6 min |
| 7. Conclusão | 15 – 16 | Entregas (`RNF01–RNF05`), trade-offs, evolução e encerramento | ~2 min |

---

## Abertura (Slides 1 e 2)

### Slide 1 — Capa
- **Tag superior:** `E-STORY - LOJA VIRTUAL`
- **Título:** `Loja Virtual`
- **Subtítulo:** `Arquitetura SOA + Clean/Hexagonal - Josias e Rafael`

### Slide 2 — Roteiro
- **Título:** `Roteiro`
- **Subtítulo:** `Loja Virtual - E-Story`
- **Tópicos (com links internos no `.pptx`):**
  1. `Contexto e Decisões` → Slide 4
  2. `Diagramas C4` → Slide 8
  3. `Fluxo e Código` → Slide 11
  4. `Demo ao Vivo e Conclusão` → Slide 14

---

## 1. Contexto do Projeto (Slides 3, 4 e 5)

### Texto dos slides

**Slide 3 — Contexto do projeto**
- **Título:** `Contexto do projeto`
- **Corpo (esquerda — loja e recorte):**
  - `A Loja Virtual (E-Story): e-commerce de loja única com jornada direta de compra e pós-venda, inspirada na objetividade de busca, página de produto, checkout ágil e acompanhamento de pedidos em tempo real (operada por perfil administrador interno, não é marketplace).`
  - `Fluxo crítico na demo (RF04–RF08 + RF10): carrinho, checkout, reserva atômica de estoque sob concorrência, cobrança e notificações assíncronas via eventos.`
  - `Recorte e fora de escopo: Catálogo (seed de 5 produtos) e Identidade (clienteId) são modelados no C4 e simulados na demo. Fora de escopo: marketplace, cupons, avaliações, frete real, devoluções e chat.`
- **Estimativas de uso e carga (direita — cenário-alvo):**
  - `~50 mil usuários ativos/mês (~2 mil acessos simultâneos em campanhas e picos).`
  - `~120 req/s de tráfego total em pico (~90% leitura e ~10% escrita no checkout).`
  - `5–15 req/s de compra (~3 mil pedidos/dia; rajadas de até 20/s protegidas pelo Nginx com 10 req/s por IP).`
  - `5–20x disputa simultânea no último item (exige lock atômico FOR UPDATE no Estoque, RNF03).`

**Slide 4 — Divisória de seção**
- **Cabeçalho:** `Contexto e Decisões`
- **Botão:** `Voltar para o roteiro` (link para o Slide 2)

**Slide 5 — Requisitos Funcionais e RNFs**
- **Título:** `Requisitos Funcionais e RNFs`
- **Subtítulo:** `Escopo funcional trabalhado na demo (RF04–RF08, RF10) e atributos de qualidade (RNF01–RNF05)`
- **Requisitos Funcionais (esquerda — escopo da demo):**
  - `RF04 — Gerenciar carrinho: adicionar, remover e ajustar quantidades recalculando o subtotal.`
  - `RF05 — Finalizar compra: criar pedido com snapshot de preços e reservar estoque (409 se esgotado).`
  - `RF06 — Pagar pedido: cobrar via gateway e atualizar pedido e estoque pelo evento de retorno.`
  - `RF07 — Acompanhar pedidos: consultar lista e status dos próprios pedidos validando clienteId.`
  - `RF08 — Receber notificações: avisar mudanças de status de forma assíncrona sem travar o pedido.`
  - `RF10 — Controlar estoque: gerenciar saldo, reserva, baixa e liberação sob concorrência.`
  - *(Nota: `RF01–RF02` Catálogo, `RF03` Identidade e `RF09` Admin catálogo são modelados no C4 e simulados na demo.)*
- **Requisitos Não Funcionais (direita — atributos de qualidade):**
  - `RNF01 — Manutenibilidade e Desacoplamento: núcleo (domain/ e application/) modular, sem framework ou banco e validado por testes automatizados via AST para facilitar evoluções.`
  - `RNF02 — Testabilidade e Substituibilidade: integrações externas (pagamento e notificação) isoladas por portas e trocáveis por mocks sem alterar o domínio.`
  - `RNF03 — Consistência sob Concorrência: nenhuma venda excede o estoque disponível mesmo em acessos simultâneos (SELECT ... FOR UPDATE e compensação 409).`
  - `RNF04 — Segurança e Controle de Acesso: verificação do dono do pedido na borda (auth_request no Nginx) e senhas armazenadas com hash previstas em Identidade.`
  - `RNF05 — Confiabilidade e Rastreabilidade: falhas na Notificação não bloqueiam o checkout (Outbox, .retry/DLQ no RabbitMQ) e código em conformidade contínua com o C4.`

### Pontos de fala
- **Problema, loja e escopo ([../README.md](../README.md)):** a E-Story é uma loja virtual única (não marketplace), inspirada na objetividade de busca, página de produto, checkout e acompanhamento de pedidos, administrada por um perfil interno.
- **Estimativas de carga do cenário-alvo (como motivação arquitetural):** ~50 mil usuários ativos/mês (~2 mil simultâneos em campanhas), ~120 req/s em pico (~90% leitura / ~10% escrita), 5–15 requisições de compra/s (~3 mil pedidos/dia, com rajadas até 20/s protegidas no Nginx a 10 req/s por IP) e disputa simultânea de 5–20x pelo mesmo SKU em promoções — justificando SOA, reserva atômica (`FOR UPDATE`), RabbitMQ e rate limit de borda.
- **Fora de escopo:** avaliações, recomendações, cupons, cálculo de frete real, devoluções e chat.
- **Escopo documentado vs. recorte da demo:**
  - Documentados no projeto: `RF01` a `RF10` (do catálogo ao controle de estoque).
  - Implementados ponta a ponta na demonstração: **`RF04 → RF05 → RF06 → RF07/RF08`**, com **`RF10`** dando suporte à concorrência no estoque.
  - **Catálogo** e **Identidade** aparecem na arquitetura (C4), mas usam dados mockados na demo (seed de 5 produtos no MySQL e `clienteId` demonstrativo).
- **Fala-chave:** *"Em vez de implementar todas as telas superficialmente, priorizamos o fluxo arquiteturalmente mais crítico — gerar pedido, reservar estoque sob concorrência, cobrar e notificar — garantindo desacoplamento real e fidelidade aos diagramas."*

---

## 2. Decisões de Arquitetura (Slides 6 e 7)

### Texto dos slides

**Slide 6 — Princípio norteador**
- **Citação:** `O domínio não depende de framework, banco nem serviços externos - tudo entra e sai por portas e adaptadores.`
- **Crédito:** `— ADR-0001: SOA + Clean/Hexagonal (RNF01 e RNF02)`

**Slide 7 — Resumo dos ADRs**
- **Título:** `Decisões de Arquitetura`
- **Card 1 — `SOA + Clean/Hexagonal`:** `ADR-0001 e 0002: 6 serviços por dono do dado (4 na demo). Núcleo domain/application (DIP) + portas/adaptadores; Estoque separado de Catálogo.`
- **Card 2 — `REST + Eventos`:** `ADR-0003 a 0005: reserva síncrona na criação; cobrança híbrida e estado final alterado só via RabbitMQ.`
- **Card 3 — `Gateway em Nginx`:** `ADR-0006: substitui gateway em Node. Roteamento, auth_request, rate limit e validação em Pedidos.`

### Detalhamento dos 6 ADRs (pontos de fala)

| ADR | Decisão | Motivação e Trade-off |
|---|---|---|
| [ADR-0001](adr/0001-estilo-arquitetural.md) | **SOA + Clean/Hexagonal** em cada serviço | Atende `RNF01`/`RNF02` combinando núcleo Clean (`domain/` e `application/` com regra de dependência e DIP) com portas e adaptadores da Hexagonal, evitando apenas cerimônias extras como *Presenters*. Custo: perde-se transação local entre serviços. |
| [ADR-0002](adr/0002-fronteiras-dos-servicos.md) | **6 serviços por capacidade e dono do dado** | **Estoque separado de Catálogo** isola o ponto de concorrência (`RNF03`). **Carrinho dentro de Pedidos** evita chamada distribuída no checkout. **Pedidos copia nome e preço** para preservar histórico (`RF09`). Implementados na demo: Pedidos, Estoque, Pagamento e Notificação. |
| [ADR-0003](adr/0003-comunicacao-entre-servicos.md) | **Integração híbrida: REST síncrono + Eventos (RabbitMQ)** | REST para comandos com resposta imediata (reservar estoque, cobrar); eventos no exchange `loja.eventos` para fatos já ocorridos (`pagamento.aprovado`, `pagamento.recusado`, `pedido.status.alterado`), desacoplando falhas de envio na Notificação. Exige consumidores idempotentes. |
| [ADR-0004](adr/0004-reserva-de-estoque.md) | **Reserva de estoque na criação do pedido** | Evita condição de corrida após o pagamento (vender a última unidade duas vezes). Sem reserva aceita, o pedido não é criado (`409`). Aprovado → baixa definitiva; recusado → libera reserva. |
| [ADR-0005](adr/0005-retorno-do-gateway.md) | **Retorno híbrido do gateway de pagamento** | Resposta REST confirma o disparo da cobrança, mas **somente o evento altera o estado final** de Pedidos e Estoque — um único caminho de mutação evita divergências. Trade-off: consistência eventual por alguns milissegundos. |
| [ADR-0006](adr/0006-api-gateway-nginx.md) | **API Gateway em Nginx** (substituindo gateway em Node) | Elimina um serviço Node inteiro; move a validação de checkout para `Pedidos` (dono do dado); usa `auth_request` antes de liberar notificações e ganha proteção de borda (`limit_req`, corpo até `64 KB`, timeouts, `keepalive` e `X-Request-Id`). |

---

## 3. Diagramas C4 (Slides 8, 9 e 10)

### Texto dos slides

**Slide 8 — Abertura do bloco C4**
- **Título:** `Diagramas C4`
- **Corpo:**
  - `Modelagem nos 4 níveis com Structurizr: Contexto, Container, Componentes e Código.`
  - `Mantém rastreabilidade entre os ADRs e o código implementado (RNF05).`
- **Botão:** `Voltar para o roteiro` (link para o Slide 2)

**Slide 9 — Do Esboço ao Structurizr (Processo + Métricas)**
- **Título:** `Do Esboço ao Structurizr`
- **Subtítulo:** `Evolução do desenho livre até Diagrams-as-Code (C4) com apoio do Claude`
- **Processo em 3 etapas:**
  1. `Excalidraw` *(Esboço livre)*: montagem visual da arquitetura como um todo para explorar fronteiras, serviços, fluxos e integrações iniciais.
  2. `Mermaid (via Claude)` *(Código Markdown)*: uso do Claude para converter o desenho do Excalidraw em código Mermaid versionável junto à documentação.
  3. `Structurizr DSL` *(C4 interativo)*: conversão do Mermaid para `workspace.dsl` via Claude, consolidando o modelo C4 em views navegáveis no Structurizr.
- **Métricas do modelo (`docs/c4/workspace.dsl`):**
  - `706` linhas de DSL versionadas em Git.
  - `9 views` interativas (`Contexto`, `Containers` + `7` visões de Componentes: Nginx, Identidade, Catálogo, Estoque, Pedidos, Pagamento e Notificação).
  - `93` elementos C4 (`3` atores, `3` sistemas, `11` containers e `76` componentes).
  - `202` relacionamentos (`REST`, `AMQP`, `SQL` e portas) + `10` blocos Mermaid em `docs/c4/*.md`.
- **Chamada ao vivo:** `cd docs/c4 && docker compose up` → `http://localhost:8080` (N1 a N3 interativos + UML N4 em `codigo-pagamento.md`).

**Slide 10 — Métricas da Arquitetura**
- `7 containers` — `MySQL, RabbitMQ, Nginx Gateway e 4 APIs orquestrados em Docker Compose.`
- `100% DIP` — `TypeScript strict sem any, portas em interfaces e adaptadores plugáveis.`
- `0 imports` — `Domínio e aplicação sem dependências externas - validado por AST em teste.`

### Como navegar ao vivo nos diagramas
Subir o Structurizr local (ou exibir os diagramas renderizados):

```bash
cd docs/c4 && docker compose up
# Abrir http://localhost:8080 (definido em docs/c4/workspace.dsl)
```

1. **Nível 1 — Contexto ([c4/contexto.md](c4/contexto.md)):** Loja Virtual como caixa única entre Visitante, Cliente, Administrador e os 2 externos simulados.
2. **Nível 2 — Container ([c4/containers.md](c4/containers.md)):** Front-end React → Gateway Nginx → 6 serviços (destacando os 4 implementados e os 2 apenas de desenho: Catálogo e Identidade), RabbitMQ, MySQL e bucket S3 (desenho). Linhas sólidas = REST síncrono; tracejadas = eventos AMQP.
3. **Nível 3 — Componentes ([c4/componentes-pedidos.md](c4/componentes-pedidos.md), [c4/componentes-pagamento.md](c4/componentes-pagamento.md) e as 7 views `Componentes-*` em [c4/workspace.dsl](c4/workspace.dsl)):** anatomia Clean/Hexagonal repetida nos 6 serviços (`Identidade`, `Catálogo`, `Estoque`, `Pedidos`, `Pagamento`, `Notificação`) e `locations` + `auth_request` em `Componentes-Nginx`.
4. **Nível 4 — Código ([c4/codigo-pagamento.md](c4/codigo-pagamento.md)):** visão de núcleo puro vs. adaptadores concretos e composição em `infrastructure/`.

> **Nota para a fala (`RNF05`):** destacar o alinhamento completo entre o [ADR-0001](adr/0001-estilo-arquitetural.md), os diagramas C4 (`c4/workspace.dsl`, `componentes-*.md`, `codigo-pagamento.md`) e o código validado por AST, todos adotando **SOA + Clean/Hexagonal**.

---

## 4. Fluxo de Implementação — Gerar Pedidos (Slide 11)

### Texto do slide

**Slide 11 — Fluxo: Gerar Pedidos**
- **Título:** `Fluxo: Gerar Pedidos`
- **Passo 1 — `Entrada no Nginx Gateway`:** `POST /checkout aplica rate limit (10 req/s), limite de 64 KB, X-Request-Id e encaminha para Pedidos.`
- **Passo 2 — `Pedidos valida e reserva estoque`:** `Copia nome e preço, cria pedido e chama Estoque (POST /reservas); sem saldo, remove o pedido e retorna 409.`
- **Passo 3 — `Cobrança síncrona + Outbox`:** `Pagamento aciona GatewayMock, grava cobrança + outbox e publica no exchange loja.eventos.`
- **Passo 4 — `Eventos concluem o ciclo`:** `Aprovado: Pedidos vira Pago e Estoque baixa. Recusado: Estoque libera. Notificação avisa o cliente.`

### Detalhamento passo a passo (`POST /checkout`)

#### Etapa síncrona (resposta imediata ao cliente)
1. **Borda — API Gateway (`Nginx :3000`, [../src/gateway/nginx.conf](../src/gateway/nginx.conf)):**
   - Recebe `POST /checkout`, aplica rate limit por IP (`10 req/s`, burst `20` → `429`), limita corpo em `64 KB` (`413`), gera `X-Request-Id` e roteia para `POST http://pedidos:3001/pedidos`.
2. **Validação e criação — Pedidos (`:3001`, [../src/pedidos/application/usecases/finalizar-compra.ts](../src/pedidos/application/usecases/finalizar-compra.ts)):**
   - Normaliza e valida o payload via [../src/pedidos/domain/checkout.ts](../src/pedidos/domain/checkout.ts) (`normalizarCheckout`).
   - Busca nome e preço dos produtos e grava **snapshot** nos itens do pedido (`ADR-0002`).
   - Cria o agregado `Pedido` ([../src/pedidos/domain/pedido.ts](../src/pedidos/domain/pedido.ts)) com status `Aguardando pagamento` e persiste no MySQL para obter o `pedidoId`.
3. **Reserva atômica — Estoque (`:3002`, `POST /reservas`, [../src/estoque/adapters/out/estoque-repositorio-mysql.ts](../src/estoque/adapters/out/estoque-repositorio-mysql.ts)):**
   - Garante idempotência por `pedido_id` com `SELECT ... FOR UPDATE` e realiza update condicional atômico (`saldo - reservado >= quantidade`).
   - **Caminho de falha:** se não houver saldo suficiente (ou ocorrer erro na reserva), `Pedidos` executa **compensação** removendo o pedido recém-criado e devolve **HTTP `409`** (`RF05`).
4. **Cobrança e Outbox — Pagamento (`:3003`, `POST /cobrancas`, [../src/pagamento/application/usecases/cobrar-pedido.ts](../src/pagamento/application/usecases/cobrar-pedido.ts)):**
   - Aciona a porta `GatewayPagamento` (`GatewayPagamentoMock`).
   - Grava a cobrança e o registro pendente na tabela `pagamento_eventos` (**Outbox Pattern**) na mesma transação MySQL, publica no RabbitMQ e devolve resposta síncrona (`201` com `status: "Aguardando pagamento"` e `pagamentoSolicitado`).

#### Etapa assíncrona (RabbitMQ — exchange topic `loja.eventos`)
5. **Se `pagamento.aprovado`:**
   - **Pedidos** ([../src/pedidos/application/usecases/processar-resultado-pagamento.ts](../src/pedidos/application/usecases/processar-resultado-pagamento.ts)) atualiza o status para `Pago` (consumo idempotente) e publica `pedido.status.alterado`.
   - **Estoque** aplica a **baixa definitiva** (`saldo -`, `reservado -`, status da reserva → `baixada`).
   - **Notificação** consome `pedido.status.alterado` (idempotente por `[pedidoId, status, motivo]`) e registra/envia o aviso ao cliente.
6. **Se `pagamento.recusado`:**
   - **Estoque** **libera** a reserva (`reservado -`, status → `liberada`).
   - **Pedidos** mantém `Aguardando pagamento` e publica `pedido.status.alterado` com motivo `"pagamento recusado"` para **Notificação**.
7. **Consultas seguras pelo Front-end (`RF07` / `RF08`):**
   - `GET /pedidos/:id?clienteId=...` consulta o pedido garantindo vínculo com `clienteId`.
   - `GET /notificacoes?pedidoId=...&clienteId=...` dispara `auth_request` no Nginx para `GET /pedidos/:id/acesso` antes de encaminhar ao serviço de Notificação.

---

## 5. Código (Slides 12 e 13)

### Texto dos slides

**Slide 12 — Código e Contratos (Tabela 7×5)**
- **Título:** `Código e Contratos` (+ botão `Voltar para o roteiro`)

| Serviço | Porta | Contratos principais | Padrão / Garantia | Caminho |
|---|---|---|---|---|
| Gateway (Nginx) | `3000` | `POST /checkout`, `GET /pedidos/:id`, `GET /notificacoes` | Rate limit, `64 KB`, `X-Request-Id`, `auth_request` | `src/gateway/nginx.conf` |
| Pedidos | `3001` | `POST /pedidos`, `GET /pedidos/:id(/acesso)` | Clean/Hexagonal, compensação `409`, idempotente | `src/pedidos/` |
| Estoque | `3002` | `POST /reservas`, consome `pagamento.*` | Transação + `FOR UPDATE` + `saldo-reservado>=qtd` | `src/estoque/` |
| Pagamento | `3003` | `POST /cobrancas`, publica `pagamento.*` | `GatewayMock` (`RNF02`) + Outbox Pattern | `src/pagamento/` |
| Notificação | `3004` | `GET /notificacoes`, consome `status.*` | Chave idempotente + filas `.retry` / `.erro` | `src/notificacao/` |
| Testes e Infra | `Docker` | `npm test` (AST, unidade e contratos) | MySQL 8.4 + RabbitMQ 4 + prova Clean/Hexagonal | `tests/migracao.cjs` |

**Slide 13 — Destaques do Código**
- **Título:** `Destaques do Código`
- **Núcleo Clean/Hexagonal:** `domain/ e usecases/ puros (DIP), interfaces em ports/ e composição manual em container.ts.`
- **Resiliência:** `Outbox no Pagamento, idempotência e filas .retry (TTL 2s) + .erro (DLQ).`
- **Concorrência:** `SELECT ... FOR UPDATE e baixa atômica garantindo RNF03 no Estoque.`
- **Borda e Prova AST:** `auth_request no Nginx + tests/migracao.cjs validando fronteiras via AST.`

### Arquivos para abrir no editor (visão rápida, ~5 pontos)
1. **Domínio puro e portas:**
   - [../src/pedidos/domain/pedido.ts](../src/pedidos/domain/pedido.ts) — entidade sem imports externos.
   - [../src/pedidos/application/ports/index.ts](../src/pedidos/application/ports/index.ts) — interfaces explícitas de entrada e saída (`PedidoRepositorio`, `EstoqueApi`, `PagamentoApi`, `EventosPublicador`).
   - [../src/pedidos/application/usecases/finalizar-compra.ts](../src/pedidos/application/usecases/finalizar-compra.ts) — injeção por construtor + rollback compensatório (`remover(pedidoId)`).
   - [../src/pedidos/infrastructure/container.ts](../src/pedidos/infrastructure/container.ts) — composição manual ligando MySQL, HTTP e RabbitMQ às portas.
2. **Gateway externo substituível (`RNF02`) e Outbox:**
   - [../src/pagamento/adapters/out/gateway-pagamento-mock.ts](../src/pagamento/adapters/out/gateway-pagamento-mock.ts) (`implements GatewayPagamento`) e [../src/pagamento/application/usecases/cobrar-pedido.ts](../src/pagamento/application/usecases/cobrar-pedido.ts).
3. **Concorrência no Estoque (`RNF03` / `RF10`):**
   - [../src/estoque/adapters/out/estoque-repositorio-mysql.ts](../src/estoque/adapters/out/estoque-repositorio-mysql.ts) — lock de linha `FOR UPDATE` e checagem atômica `saldo - reservado >= quantidade`.
4. **Borda no Nginx (`ADR-0006`):**
   - [../src/gateway/nginx.conf](../src/gateway/nginx.conf) — `limit_req` no `/checkout` e subrequisição interna `/_acesso-pedido` via `auth_request`.
5. **Resiliência e prova automatizada das fronteiras:**
   - [../src/pedidos/adapters/in/consumidor-resultado-pagamento.ts](../src/pedidos/adapters/in/consumidor-resultado-pagamento.ts) — topologia com `.retry` (TTL `2000ms`, até 3 tentativas) e `.erro` (DLQ).
   - [../tests/migracao.cjs](../tests/migracao.cjs) — inspeção via **AST do TypeScript** garantindo zero `any` e zero imports externos/infra em `domain/` e `application/`.

---

## 6. Chamada para Mostrar o Projeto Rodando (Slide 14)

### Texto do slide

**Slide 14 — Projeto Rodando!**
- **Título:** `Projeto Rodando!`
- **Corpo:**
  - `7 containers no ar (docker compose up -d), Front-end E-Story (:5173) e Painel RabbitMQ (:15672).`
  - `Ao vivo: 1) Checkout feliz - 2) Falta de estoque (409) - 3) Pagamento recusado - 4) Queda e recuperação da Notificação.`

### Frase de transição (slide → terminal/navegador)
> *"Vimos as decisões nos ADRs, os 4 níveis do C4 e como o código isola o domínio e protege a concorrência. Agora vamos ver os 7 containers trabalhando juntos ao vivo — do clique no front-end até os eventos no RabbitMQ e os cenários de falha controlados."*

### Checklist pré-apresentação
- Subir o backend em Docker: `docker compose up -d --build`
- Subir o front-end: `cd frontend && npm run dev`
- Deixar abertas 3 abas no navegador:
  1. Front-end E-Story: `http://localhost:5173`
  2. Painel RabbitMQ: `http://localhost:15672` (login `loja` / `loja`)
  3. Structurizr (opcional): `http://localhost:8080`

### Sequência da demonstração ao vivo

1. **Orquestração:**
   ```bash
   docker compose ps
   ```
   Mostrar os 7 containers saudáveis (`loja-mysql`, `loja-rabbitmq`, `loja-gateway`, `loja-pedidos`, `loja-estoque`, `loja-pagamento`, `loja-notificacao`).

2. **Cenário 1 — Fluxo principal na interface (`RF04` → `RF05` → `RF06` → `RF07` → `RF08`):**
   - Em `http://localhost:5173`, adicionar itens à sacola e finalizar compra.
   - Destacar o status indo de `Aguardando pagamento` para **`Pago`** e a notificação real exibida na interface via Gateway.
   - Mostrar o exchange `loja.eventos` e as filas no painel do RabbitMQ (`http://localhost:15672`).

3. **Cenário 2 — Falta de estoque (`409` / compensação em Pedidos):**
   ```bash
   curl -i -X POST http://localhost:3000/checkout \
     -H 'content-type: application/json' \
     -d '{"clienteId":"cliente-1","itens":[{"produtoId":1,"quantidade":9999}]}'
   ```
   Destacar o **`HTTP 409`**, o cabeçalho `X-Request-Id` do Nginx e a remoção do pedido em rollback compensatório.

4. **Cenário 3 — Pagamento recusado (`ADR-0004` / `ADR-0005`):**
   ```bash
   curl -i -X POST http://localhost:3000/checkout \
     -H 'content-type: application/json' \
     -d '{"clienteId":"cliente-1","itens":[{"produtoId":1,"quantidade":1}],"simularRecusa":true}'
   ```
   Destacar: cobrança recusada → pedido segue `Aguardando pagamento`, **reserva liberada no Estoque** e notificação registra o motivo da recusa.

5. **Cenário 4 — Queda e recuperação do serviço de Notificação (`RF08` + RabbitMQ):**
   ```bash
   docker compose stop notificacao
   curl -X POST http://localhost:3000/checkout \
     -H 'content-type: application/json' \
     -d '{"clienteId":"cliente-1","itens":[{"produtoId":1,"quantidade":1}]}'
   docker compose start notificacao
   ```
   Destacar: o checkout continua funcionando mesmo com `notificacao` desligada; ao religar, a mensagem acumulada na fila é consumida normalmente sem perda.

6. *(Bônus rápido)* Executar a suíte de validação arquitetural e integração:
   ```bash
   npm test
   # Opcional com stack no ar (exige npm run build antes):
   # docker compose run --rm --no-deps -v "$PWD:/projeto:ro" pagamento node /projeto/tests/integracao.cjs
   ```

---

## 7. Conclusão (Slides 15 e 16)

### Texto dos slides

**Slide 15 — Conclusão e Evolução**
- **Título:** `Conclusão e Evolução`
- **Corpo:**
  - `Entregamos SOA + Clean/Hexagonal verificável por AST, integração híbrida resiliente e conformidade com C4 (RNF01 a RNF05).`
  - `Próximos passos: serviço de Identidade (JWT + auth_request), Catálogo com S3, expiração de reservas e tracing via X-Request-Id.`

**Slide 16 — Encerramento**
- **Título:** `Obrigado!`
- **Subtítulo:**
  - `Loja Virtual (E-Story) - Arquitetura de Software`
  - `Josias e Rafael - Perguntas?`
- **Botão:** `Voltar para o roteiro` (link para o Slide 2)

### Síntese final (pontos de fala)
- **O que foi comprovado na prática:**
  - Domínio e casos de uso independentes de tecnologia (`RNF01`), verificados automaticamente por AST em [../tests/migracao.cjs](../tests/migracao.cjs).
  - Adaptadores substituíveis (`RNF02`), proteção contra venda duplicada sob concorrência (`RNF03`) e consistência contínua com os diagramas C4 (`RNF05`).
  - Integração pragmática (REST + mensageria) reforçada por idempotência, Outbox, retry/DLQ e proteção de borda no Nginx.
- **Próximos passos para produção:**
  - Implementar o serviço de **Identidade** (hash de senha `RNF04` e validação JWT via `auth_request` no Nginx) e o serviço de **Catálogo** com storage de imagens.
  - Adicionar expiração agendada de pedidos não pagos / reservas pendentes.
  - Isolar fisicamente os bancos de dados por serviço e propagar o `X-Request-Id` ponta a ponta entre serviços e eventos.
- **Frase de encerramento:** *"Entregamos não apenas um checkout funcional, mas uma base arquitetural documentada, testada e preparada para evoluir com segurança. Obrigado! Ficamos à disposição para perguntas."*

---

*Material complementar anterior do backend:* [apresentacao-backend.md](apresentacao-backend.md) · *Arquivo da apresentação:* `docs/White and Black Modern Monochrome Minimalist Pitch Deck Presentation.pptx`
