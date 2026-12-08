# ADR-0006: API Gateway em Nginx

- **Status:** Aceito
- **Data:** 2026-12-01
- **Decisores:** equipe do projeto
- **Depende de:** [ADR-0003](0003-comunicacao-entre-servicos.md)
- **Altera:** a implementação do API Gateway do ADR-0003 (o papel do gateway continua o mesmo)

## Contexto

O ADR-0003 definiu um API Gateway único como ponto de entrada. Na demonstração ele foi implementado como um serviço Node.js + Express em camadas hexagonais, com três rotas:

| Rota | O que o gateway em Node fazia |
|---|---|
| `POST /checkout` | Validava `clienteId` e itens e repassava a `POST /pedidos` |
| `GET /pedidos/:id?clienteId=` | Repassava a Pedidos |
| `GET /notificacoes?pedidoId=&clienteId=` | Confirmava em Pedidos que o pedido é do cliente e só então listava em Notificação |

Ou seja, o gateway quase não tinha lógica. Mesmo assim era um serviço a mais para manter (código, testes, imagem Docker), sem recursos de borda como limite de requisições, timeouts padronizados ou TLS.

## Decisão

**O API Gateway passa a ser o Nginx** (`nginx:1.27-alpine`), configurado em [`src/gateway/nginx.conf`](../../src/gateway/nginx.conf). O contrato externo é o mesmo (porta 3000 e as três rotas), então o front-end e os testes de ponta a ponta não mudam.

O que saiu do gateway e para onde foi:

| Responsabilidade | Antes | Agora |
|---|---|---|
| Validar e normalizar a entrada do checkout | Gateway (`RequisicaoCheckout`) | **Pedidos** (`domain/checkout.ts`). O dono do dado valida a própria entrada. |
| Conferir o dono do pedido antes das notificações | Caso de uso do gateway | **Nginx `auth_request`** para a nova rota interna `GET /pedidos/:id/acesso?clienteId=` de Pedidos (204 = é do cliente, 403 = não é ou não existe). O Nginx responde 404 `pedido nao encontrado`, como antes. |
| Roteamento e reescrita (`/checkout` → `/pedidos`) | Código Express | `location` + `proxy_pass` |
| Erros do próprio gateway | Handler Express (`{ "erro": ... }`) | `error_page` com o mesmo formato JSON |

Ganhos de borda que vieram junto: limite de checkouts por IP (`limit_req`, 10 req/s com rajada de 20, responde 429), limite de tamanho do corpo (64 KB), timeouts de conexão e leitura, conexões reaproveitadas com os serviços (`keepalive`), cabeçalho `X-Request-Id` gerado pelo Nginx, repassado aos upstreams (incluindo `auth_request`) e retornado na resposta ao cliente (propagação downstream nos serviços Node fica fora da demonstração), e bloqueio de métodos e rotas não previstos. A rota de verificação de acesso é `internal`: não fica exposta pelo gateway.

### No desenho completo (fora da demonstração)

- **Validar token:** `auth_request` para Identidade, o mesmo mecanismo usado hoje para conferir o dono do pedido. O Nginx open source não valida JWT sozinho; quem valida é Identidade.
- **Composição produto + disponibilidade (RF02):** o Nginx não junta respostas de dois serviços. A composição passa para o **front-end**, que chama Catálogo e Estoque pelo gateway. Isso substitui a opção do ADR-0003 de compor no gateway.
- **Demais rotas** (busca, carrinho, cadastro, administração): só `location` + `proxy_pass` para o serviço dono.

## Consequências

**Positivas**
- Um serviço Node a menos (código, testes e imagem). O gateway virou configuração.
- O Nginx é um proxy reverso maduro e eficiente, com limite de requisições, timeouts, keepalive e tratamento de erros prontos.
- A validação do checkout ficou no serviço dono do dado (Pedidos), que antes aceitava qualquer corpo se chamado direto.
- Abre caminho para TLS, cache e servir o build do front-end na mesma origem sem mudar os serviços.

**Negativas / custos**
- A configuração do Nginx não é coberta pelos testes de unidade em TypeScript. O comportamento é garantido pelo teste de integração de ponta a ponta (`tests/integracao.cjs`), que passa pelo gateway.
- Pedidos ganhou uma rota só para atender ao `auth_request`, porque o Nginx só entende 2xx, 401 e 403 como resposta de autorização.
- A composição do RF02 vai para o front-end, que passa a fazer duas chamadas.
- Validar JWT direto na borda exigiria NGINX Plus ou o módulo njs; o desenho usa `auth_request` para Identidade.
- No Nginx Open Source, blocos `upstream` estáticos resolvem o DNS dos containers apenas na subida; se um container de upstream (`pedidos` ou `notificacao`) for recriado e mudar de IP, é necessário reiniciar ou recarregar o gateway.
- Rotas com barra final (`/checkout/`, `/pedidos/1/`) não casam com os blocos definidos e retornam `404`.

## Alternativas consideradas

- **Manter o gateway em Node:** sem mudanças, mas mantém um serviço cuja lógica era quase só repasse. Descartada.
- **Nginx na frente do gateway em Node:** ganha os recursos de borda sem mexer nos serviços, mas acrescenta um componente em vez de tirar. Descartada.
- **Checagem de dono dentro de Notificação:** dispensaria a rota de acesso em Pedidos, mas o evento `PedidoStatusAlterado` teria de carregar o `clienteId` e Notificação passaria a decidir acesso a dados de pedido. Descartada.
- **OpenResty/Kong:** permitem lógica (Lua, plugins) e composição na borda, mas são mais pesados do que a demonstração precisa. Descartada.
