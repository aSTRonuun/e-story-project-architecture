# Unit of Work no backend

Branch: `feature/backEnd-rafael`. A implementação de cancelamento por pagamento recusado, já presente na árvore de trabalho, foi preservada. Não houve commit Git, push, merge ou alteração do frontend.

## Conceito e finalidade

Martin Fowler descreve Unit of Work como o mecanismo que coordena as alterações de uma transação de negócio e os cuidados de concorrência. Uma transação SQL é um recurso desse mecanismo; espalhar `beginTransaction`, `commit` e `rollback` em repositórios não define, por si só, a unidade de negócio coordenada. [Fowler, Unit of Work](https://martinfowler.com/eaaCatalog/unitOfWork.html).

Aqui foi adotada uma variante explícita com repositórios inscritos no mesmo contexto transacional. A aplicação define a unidade de trabalho por uma porta; o adaptador cria uma conexão e fornece os repositórios participantes. SQL é executado durante o callback e confirmado em um único commit. Não há ORM, identidade de objetos ou rastreamento automático de atributos alterados. Esses mecanismos adicionais não foram necessários para os agregados e a persistência SQL manual existentes.

## Diagnóstico anterior

| Serviço | Implementação anterior | Risco identificado |
|---|---|---|
| Gateway | Não persiste dados; usa clientes HTTP por interfaces | Não requer UoW |
| Pedidos | Pedido e itens eram gravados separadamente; atualização de status seguida de publicação direta | Pedido sem todos os itens; perda de notificação entre atualização e publicação; exclusão do pedido após falha técnica mesmo com efeitos remotos |
| Estoque | Helper transacional interno envolvendo saldo, cabeçalho e itens da reserva | Boa atomicidade local equivalente ao objetivo de UoW, mas sem porta e contexto explícitos da aplicação |
| Pagamento | Cobrança e outbox na mesma conexão; controle de transação dentro do repositório | Boa atomicidade local, mas gateway e publicação RabbitMQ eram aguardados com transação aberta |
| Notificação | Transação para deduplicar, chamar provedor e persistir envio | A transação não desfazia o envio externo e mantinha locks enquanto aguardava o provedor |

As transações anteriores de Estoque/Pagamento não foram descartadas como incorretas: suas garantias foram transferidas para UoWs explícitas. O principal ganho de coordenação entre repositórios está em Pedidos e Pagamento; Estoque mantém uma unidade sobre várias instruções de seu agregado. Notificação separa preparação/posse e confirmação, cada uma com atomicidade local.

## Serviços e interfaces

UoW aplicada em **Pedidos, Estoque, Pagamento e Notificação**. Cada serviço contém:

- `application/ports/unidade-de-trabalho.ts`: `UnidadeDeTrabalho` e seu `ContextoTransacional` local.
- `adapters/out/unidade-de-trabalho-mysql.ts`: implementação MySQL.
- `infrastructure/container.ts`: construção e injeção da UoW.

Os quatro contextos são independentes:

| Serviço | Repositórios no contexto |
|---|---|
| Pedidos | `pedidos`, `eventos` |
| Estoque | `estoque` |
| Pagamento | `cobrancas`, `eventos` |
| Notificação | `notificacoes` |

Todos os repositórios de um contexto recebem **a mesma `PoolConnection`**, nunca conexões obtidas separadamente do pool. A interface de aplicação não expõe MySQL. Repositórios de leitura podem usar diretamente o pool; as escritas dos casos de uso passam pela UoW.

Gateway permanece sem UoW: não tem banco ou conjunto de alterações locais para confirmar. Acrescentar uma unidade de trabalho nele seria uma abstração sem responsabilidade transacional.

## Ciclo transacional

1. Obter uma conexão do pool.
2. Iniciar transação.
3. Construir repositórios inscritos nessa conexão.
4. Executar a operação local de aplicação.
5. Confirmar com commit somente se a operação terminar com sucesso.
6. Em erro, tentar rollback e preservar a exceção original.
7. Liberar a conexão em `finally`. Se o rollback falhar, destruir a conexão em vez de devolver uma sessão possivelmente contaminada ao pool.

A aquisição, abertura, commit, rollback e liberação estão centralizados por serviço. Não existem mais chamadas a gerenciamento transacional nos repositórios de negócio. Os testes verificam isso e verificam o uso do executor transacional, sem recorrer ao pool global.

## Funcionamento por serviço

### Pedidos

**Criação:** leitura do catálogo mock, cabeçalho do pedido e todos os itens compõem uma UoW. Uma falha em qualquer item reverte o conjunto. Somente depois do commit são chamados Estoque e Pagamento por HTTP.

**Falhas distribuídas:** uma reserva definitivamente recusada continua removendo o pedido não cobrado, conforme RF05. Falhas técnicas de transporte agora preservam o pedido: o serviço remoto pode ter reservado ou cobrado antes da perda da resposta. Isso evita apagar a referência local de uma reserva/cobrança que já existe. Não significa que todas as pendências distribuídas são automaticamente resolvidas.

**Resultado do pagamento:** a atualização condicional de `Aguardando pagamento` para `Pago`/`Cancelado` e a gravação de `PedidoStatusAlterado` em `pedidos_eventos` fazem parte da mesma UoW. Falha na gravação da outbox reverte o status. Uma reentrega encontra a pendência e pode concluir novamente; uma duplicata de operação já confirmada encontra estado terminal e não cria outro evento.

Foi adicionada uma Transactional Outbox em Pedidos, eliminando a janela anterior em que o status podia ser gravado sem uma intenção durável de notificação. O consumidor confirma a mensagem de pagamento após o commit local, sem aguardar a entrega da notificação.

Pedidos usa reconexão RabbitMQ e canal com confirmação para o relay e encaminhamentos de retry/DLQ. A reconexão é necessária para a entrega recuperável da nova outbox.

### Estoque

Preservados normalização, ordenação de produtos, UPDATE condicional, locks por pedido e estados terminais da reserva. O mesmo conjunto SQL anterior é executado dentro da UoW injetada.

A falta de estoque precisa lançar erro dentro da UoW para provocar rollback integral. A conversão para `{ok:false,motivo:'estoque_insuficiente'}` ocorre somente depois do rollback, no caso de uso. Isso impede confirmar parcialmente uma reserva multitem ao tratar um erro de negócio.

### Pagamento

O gateway não é chamado durante uma transação. A operação possui três fases:

1. **Inscrição local:** uma transação curta registra uma intenção em `pagamento_processamentos`. Um upsert obtém lock exclusivo por pedido; um token gerado com `node:crypto` identifica quem pode autorizar. Uma cobrança aprovada já existente é reaproveitada; uma recusa definitiva bloqueia nova cobrança com 409.
2. **Autorização externa:** após liberar a conexão, chamar o gateway mockado. Uma requisição concorrente que encontre processamento em andamento ou incerto recebe 503 e não chama o gateway.
3. **Conclusão local:** cobrança, evento de pagamento e marcação da intenção como concluída são confirmados na mesma UoW. Uma falha intermediária reverte cobrança e evento juntos.

Se a autorização ou a persistência posterior falhar, o processamento fica `incerto` ou permanece em andamento se nem for possível registrar a incerteza. Isso é uma intenção de controle, não uma cobrança concluída parcialmente. Não é seguro reautorizar automaticamente sem conhecer o resultado externo. A reconciliação desses casos é uma limitação explícita, não foi substituída por uma recusa fictícia.

A primeira implementação experimental usou `INSERT IGNORE` na inscrição. O teste de repetição concorrente detectou deadlock na promoção de locks. Foi corrigido para upsert com lock exclusivo e token de posse; os testes foram reexecutados com sucesso.

### Notificação

Preparar a notificação e adquirir uma posse temporária de envio é uma UoW curta. O envio ocorre depois do commit. Outra UoW confirma `enviado_em` e libera a posse. Em erro, libera-se a posse quando possível para permitir nova tentativa.

`notificacao_entregas` controla versão e prazo da posse, evitando que consumidores simultâneos enviem o mesmo aviso. As operações seguem uma ordem consistente de locks. O registro de notificação pendente é mantido como intenção e **não aparece no GET** até `enviado_em` estar preenchido.

A chave estável continua sendo repassada ao provedor. Um crash após envio e antes da confirmação local ainda pode exigir repetição: um provedor real deve suportar essa chave. Não existe garantia impossível de transação ACID entre MySQL e e-mail.

## Outbox, UoW e Saga

- **UoW:** confirma ou reverte um conjunto de alterações no banco de um serviço.
- **Outbox:** grava o fato a publicar junto da alteração local; um relay faz a entrega posteriormente. O relay pode repetir uma publicação se cair depois do envio e antes de registrar a confirmação, por isso consumidores continuam idempotentes. [Transactional Outbox](https://microservices.io/patterns/data/transactional-outbox.html).
- **Saga:** coordena passos locais de serviços diferentes e as compensações necessárias. Rollback SQL de um serviço não desfaz uma cobrança remota ou uma reserva em outro serviço. [Saga](https://microservices.io/patterns/data/saga.html).

Os dois relays fazem: leitura curta de pendências → conexão liberada → publicação com confirmação RabbitMQ → outra transação curta para marcar publicação. Nenhuma transação permanece aberta durante a espera do broker. Duas instâncias podem publicar o mesmo evento; a entrega é pelo menos uma vez. Na demonstração existe um único resultado terminal por pedido, preservando a ordem de seu ciclo atual.

Não foi criada transação global nem acesso novo ao banco de outro serviço. Mantém-se apenas a exceção anterior do catálogo mock de produtos lido por Pedidos, prevista no escopo acadêmico.

### Proposta de evolução distribuída — não implementada

Uma recuperação completa precisa de uma Saga/process manager, a ser revisada antes de implementação ampla:

1. Identificador idempotente do checkout e estados duráveis de cada passo.
2. Consulta idempotente ao provedor de pagamento para resolver autorização incerta antes de repetir, cancelar ou estornar.
3. Comando idempotente para liberar reserva quando houver certeza de que não haverá cobrança; registrar sua intenção em outbox.
4. Expiração/reconciliação de reservas que ficaram pendentes por indisponibilidade ou crash.
5. Recuperação dos passos interrompidos e política de intervenção manual/DLQ.

Esta tarefa preserva o pedido e o estado de incerteza para permitir essa evolução. Não implementa estorno, expiração ou uma nova coreografia de eventos de compensação.

## Regra de cancelamento preservada

- Pedido nasce `Aguardando pagamento`.
- Aprovação: pedido `Pago`, reserva baixada.
- Recusa definitiva: pedido `Cancelado`, reserva liberada sem diminuir saldo total.
- Pago e Cancelado são terminais; duplicatas/contradições não geram nova conclusão ou outbox.
- Nova cobrança após recusa é bloqueada; uma nova compra cria outro pedido e reserva novamente.
- Falha técnica não é convertida em `PagamentoRecusado`.
- A resposta inicial do checkout continua eventualmente consistente, com o estado final aplicado por evento.

## Migração e preservação de dados

Novo arquivo: `src/mysql/init/005_unit_of_work.sql`. Cria somente `pedidos_eventos`, `pagamento_processamentos` e `notificacao_entregas`, com `CREATE TABLE IF NOT EXISTS`. Não apaga tabelas, saldos, pedidos ou eventos existentes e não reclassifica status históricos.

Em banco já inicializado, aplicar antes de executar o novo backend:

```bash
docker compose exec -T mysql mysql -uroot -proot loja_virtual < src/mysql/init/005_unit_of_work.sql
```

Em volume novo, o entrypoint executa os cinco scripts. A migração foi testada duas vezes sobre banco com dados existentes, sem alterar esses dados. O volume original da aplicação não foi migrado automaticamente durante os testes isolados; fica pronto para revisão e aplicação antes do rollout.

A nova outbox não inventa eventos retrospectivos para pedidos históricos que já estavam pagos/cancelados sem evento persistido. Recuperá-los exige reconciliação específica.

## Testes executados

| Verificação | Resultado |
|---|---|
| Compilação dos cinco serviços, TypeScript estrito | Aprovada |
| Contratos de tipos e limite da porta UoW | Aprovados |
| Testes unitários anteriores, incluindo Cancelado | 38 aprovados |
| Migração/arquitetura | 15 aprovados |
| Novos testes unitários de UoW e limites externos | 24 aprovados |
| Regressão HTTP/MySQL/RabbitMQ | 26 cenários aprovados |
| Integração MySQL específica de UoW | 16 cenários aprovados |
| Broker realmente desligado/recuperado | Checkout e duas outboxes recuperados |

Total: **77 testes unitários/arquiteturais** e **42 cenários de integração**, além da verificação de recuperação real. Os runners de integração também contam os testes pais, exibindo respectivamente 27 e 17 testes.

### Cobertura relevante

- Commit com pedido e múltiplos itens; rollback depois do primeiro item.
- Mesma conexão entre repositório de pedidos e outbox.
- Rollback de status e outbox após falha na inserção do evento.
- Rollback de cobrança/outbox após a autorização externa, mantendo intenção incerta e bloqueando reautorização.
- Falhas de begin, operação, commit e rollback; liberação e descarte corretos da conexão.
- Pool real com apenas uma conexão utilizável após sucesso e erro em todas as UoWs.
- 20 reservas concorrentes pela última unidade; rollback multitem.
- Autorizações concorrentes: uma chamada ao gateway e uma cobrança/outbox.
- Notificações concorrentes: uma chamada de envio, seguida de deduplicação persistente.
- Pagamento aprovado, recusa com Cancelado, liberação, nova compra e estoque insuficiente.
- Duplicatas e eventos contraditórios sem alteração de estado terminal.
- Resposta HTTP perdida após reserva/cobrança: pedido correspondente preservado.
- Falha de envio e recuperação por nova instância; intenções pendentes ocultas da consulta.
- Reaplicação idempotente da migração.

Os testes foram atualizados para aguardar envio confirmado, pois a intenção de notificação agora é persistida antes do envio. Houve uma falha inicial de harness por referência de módulo `.cjs`, corrigida. O deadlock descrito acima e a espera incorreta por intenção em vez de envio foram encontrados e resolvidos antes da execução final bem-sucedida.

No teste real de indisponibilidade, o pedido 22 manteve reserva de 2 unidades sobre saldo 10, cobrança aprovada e outbox pendente. Após religar o broker, os eventos de Pagamento e Pedidos foram publicados, o pedido virou Pago, o saldo ficou 8/reservado 0 e houve uma notificação. Pedidos reconectou sem reinício manual.

Os testes usaram stack, rede e volume com prefixo `uow20261201`; as suítes de falhas locais criam bancos identificáveis independentes dos workers. Nenhum banco ou volume foi apagado, e os contêineres originais da aplicação não foram reiniciados. Os contêineres de testes foram parados ao final, mantendo evidências no volume.

Evidências temporárias locais:

- `/tmp/uow-testes-final.txt`
- `/tmp/uow-tipagem-final.txt`
- `/tmp/uow-integracao-regressao.txt`
- `/tmp/uow-integracao-atomicidade.txt`
- `/tmp/uow-recuperacao.txt`

### Comandos para reproduzir

```bash
npm test
# Após aplicar a migração em banco existente:
docker compose up -d --build
docker compose run --rm --no-deps -v "$PWD:/projeto:ro" pagamento node /projeto/tests/integracao.cjs
docker compose run --rm --no-deps -v "$PWD:/projeto:ro" pagamento node /projeto/tests/unit-of-work-integracao.cjs
```

O teste `tests/uow-recuperacao.cjs` deve ser usado somente em stack isolado: copiá-lo para `/tmp/uow-recuperacao.cjs` do contêiner Pagamento, parar o broker de teste, executar a fase `offline`, religar o broker e executar `recuperado`. A aplicação principal não deve ser usada para uma falha controlada durante demonstração compartilhada.

## Inventário de arquivos

### Criados

- `src/{pedidos,estoque,pagamento,notificacao}/application/ports/unidade-de-trabalho.ts` — quatro portas/contextos locais.
- `src/{pedidos,estoque,pagamento,notificacao}/adapters/out/unidade-de-trabalho-mysql.ts` — quatro adaptadores transacionais.
- `src/pedidos/adapters/out/pedido-outbox-mysql.ts`.
- `src/pagamento/adapters/out/pagamento-outbox-mysql.ts`.
- `src/{pedidos,pagamento}/application/usecases/publicar-eventos-pendentes.ts`.
- `src/pedidos/infrastructure/rabbit.ts` — reconexão/canal com confirmação.
- `src/mysql/init/005_unit_of_work.sql`.
- `tests/helpers/banco.cjs` — bancos isolados para os testes de falha.
- `tests/unit-of-work.cjs`.
- `tests/unit-of-work-integracao.cjs`.
- `tests/uow-recuperacao.cjs`.
- `RELATORIO-UNIT-OF-WORK.md`.

### Alterados nesta tarefa

- `src/pedidos/application/ports/index.ts`, `application/usecases/finalizar-compra.ts` e `application/usecases/processar-resultado-pagamento.ts`.
- `src/pedidos/adapters/out/pedido-repositorio-mysql.ts`, `estoque-api-http.ts`, `pagamento-api-http.ts`, `eventos-publicador-rabbit.ts`.
- `src/pedidos/adapters/in/consumidor-resultado-pagamento.ts` e `infrastructure/container.ts`.
- `src/estoque/adapters/out/estoque-repositorio-mysql.ts`, `application/usecases/reservar-estoque.ts`, `application/usecases/aplicar-resultado-pagamento.ts` e `infrastructure/container.ts`.
- `src/pagamento/application/ports/index.ts`, `application/usecases/cobrar-pedido.ts`, `adapters/out/cobranca-repositorio-mysql.ts` e `infrastructure/container.ts`.
- `src/notificacao/application/ports/index.ts`, `application/usecases/notificar-mudanca-status.ts`, `adapters/out/notificacao-repositorio-mysql.ts` e `infrastructure/container.ts`.
- `tests/unidade.cjs`, `tests/migracao.cjs`, `tests/integracao.cjs`, `tests/recuperacao.cjs`, `tests/tipos/contratos.ts`.
- `package.json` — inclui a suíte unitária de UoW.
- `README.md`, `src/README.md`, `tests/README.md`, `docs/adr/0004-reserva-de-estoque.md`, `docs/adr/0005-retorno-do-gateway.md`.

Continuam na árvore as alterações anteriores da tarefa de cancelamento, incluindo `src/pedidos/domain/pedido.ts` e `RELATORIO-CANCELAMENTO.txt`. O novo relatório complementa os relatos históricos e substitui as limitações que foram resolvidas nesta tarefa.

Durante a execução apareceu a renomeação externa de `RELATORIO-RAFAEL.txt` para `RELATORIO-BackEnd.txt`. O novo arquivo mantém exatamente o conteúdo original. A renomeação não foi feita por esta implementação e foi preservada para revisão.

## Benefícios e limitações restantes

**Benefícios:** limites locais explícitos, repositórios na mesma conexão, nenhuma criação parcial de pedido/itens, estado/evento atômicos, outbox recuperável nos dois publicadores, locks curtos, deduplicação preservada e referências de pedidos mantidas diante de resultados remotos incertos.

**Limitações:**

- UoW não desfaz efeitos externos; uma autorização incerta precisa ser consultada/reconciliada. Não existe endpoint automático para resolver `processando`/`incerto` nesta entrega.
- Uma reserva pode permanecer pendente após falha técnica. Expiração e compensação distribuídas pertencem à proposta de Saga.
- O checkout ainda não possui chave idempotente própria: repetir o checkout pode criar outro pedido; a proteção de cobrança é por `pedidoId`.
- A entrega de eventos é pelo menos uma vez; falha após publicação e antes da confirmação local pode repetir mensagens.
- Envio externo após crash pode repetir; o provedor real precisa respeitar a chave de idempotência.
- A posse de envio expira em 30 segundos. Um crash pode levar mensagens à DLQ antes desse prazo; reprocessamento após expiração ou intervenção operacional pode ser necessário.
- Não há backfill automático das notificações históricas que faltavam antes da outbox de Pedidos.
- O frontend não foi alterado. A regra Cancelado e os impactos de apresentação registrados no relatório anterior permanecem.

## Referências bibliográficas

1. FOWLER, Martin. **Patterns of Enterprise Application Architecture**. Addison-Wesley, 2002. Capítulo 11, Unit of Work. Catálogo do autor: [Unit of Work](https://martinfowler.com/eaaCatalog/unitOfWork.html).
2. RICHARDSON, Chris. **Pattern: Transactional Outbox**. Microservices.io. [Texto do padrão](https://microservices.io/patterns/data/transactional-outbox.html).
3. RICHARDSON, Chris. **Pattern: Saga**. Microservices.io. [Texto do padrão](https://microservices.io/patterns/data/saga.html).
