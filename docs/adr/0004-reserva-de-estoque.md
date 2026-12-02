# ADR-0004: Reserva de estoque na criação do pedido

- **Status:** Aceito
- **Data:** 2026-11-21
- **Revisado:** 2026-12-01 — cancelamento por recusa definitiva, aprovado pelo líder da equipe.
- **Decisores:** equipe do projeto
- **Depende de:** [ADR-0001](0001-estilo-arquitetural.md), [ADR-0002](0002-fronteiras-dos-servicos.md), [ADR-0003](0003-comunicacao-entre-servicos.md)

## Contexto

O README deixava em aberto (RF05/RF06) **quando** o estoque é reservado: na criação do pedido ou após o pagamento. Com os serviços distribuídos (ADR-0002) e a comunicação mista (ADR-0003), essa decisão define quem reage a quais eventos e o que acontece em falha ou expiração.

## Decisão

A reserva acontece **na criação do pedido**, e o ciclo completo é:

1. **Criação (síncrono):** o serviço de Pedidos cria o pedido e chama o Estoque (`POST /reservas`) antes de cobrar. Sem reserva aceita, **o pedido não é criado** e o cliente recebe 409 (RF05).
2. **Pagamento aprovado (evento `pagamento.aprovado`):** o Estoque faz a **baixa definitiva** (saldo −, reservado −); o Pedidos muda o status para "Pago" (RF06).
3. **Pagamento recusado (evento `pagamento.recusado`):** o Estoque **libera** a reserva (reservado −); o pedido muda para **"Cancelado"**, sem reduzir o saldo total (RF06).
4. **Expiração:** como a demo não implementa expiração agendada, a reserva recusada é liberada pelo próprio evento; uma expiração por tempo fica fora do escopo da demonstração.

5. **Estados terminais:** "Pago" e "Cancelado" não podem ser sobrescritos por eventos duplicados ou contraditórios. Uma atualização condicional no repositório de Pedidos permite concluir apenas pedidos ainda "Aguardando pagamento". A primeira conclusão persistida vence.
6. **Nova compra:** uma cobrança com resultado recusado não aceita nova tentativa, nem com os mesmos parâmetros; `POST /cobrancas` retorna 409. O cliente deve criar outro pedido, passando novamente por validação de disponibilidade, reserva e cobrança.
7. **Falha técnica:** indisponibilidade de HTTP, banco, gateway ou broker não equivale a recusa definitiva. Não produzir `PagamentoRecusado` nem cancelar um pedido apenas por uma exceção técnica. A evolução com Unit of Work/outbox é descrita no [relatório de UoW](../../RELATORIO-UNIT-OF-WORK.md): falhas técnicas preservam o pedido e a publicação de status é recuperável. Compensação e reconciliação distribuídas completas permanecem uma proposta de Saga, não implementada.

A resposta inicial do checkout continua "Aguardando pagamento", inclusive quando `pagamentoSolicitado` é `recusado`: a conclusão para "Cancelado" chega pelo evento, conforme ADR-0005.

O bloqueio de nova cobrança é local ao serviço de Pagamento: resultado recusado já persistido com seu evento implica cancelamento definitivo. Não há consulta às tabelas de Pedidos pelo Pagamento. A linha provisória criada antes da autorização não é tratada como resultado definitivo.

O schema já comporta "Cancelado". Não há migração nem reclassificação automática de pedidos históricos; reentregar uma recusa antiga ainda pendente aplica a regra vigente. Os relatórios anteriores documentam o comportamento da época.

Quem guarda a reserva é o **Estoque** (dono do dado de saldo e reservas), vinculada ao `pedidoId`.

## Consequências

**Positivas**
- RF05 e RF06 ficam cobertos sem transação distribuída: a reserva é o registro que permite baixar ou liberar depois.
- RNF03/RF10 ficam concentrados no Estoque, que valida disponibilidade no ato da reserva.
- O fluxo usa o estilo certo para cada passo: resposta imediata na criação, eventos para o resultado (ADR-0003).

**Negativas / custos**
- Se o pagamento nunca responder (evento perdido), a reserva fica pendente até a expiração — em produção seria necessário um job de expiração (fora da demo).
- Janela entre a criação do pedido e o resultado do pagamento em que o estoque fica reservado para outros clientes.

## Alternativas consideradas

- **Reservar após o pagamento:** reserva exposta a condição de corrida no momento da baixa (dois pagamentos aprovados para o último item). Descartada por RNF03.
- **Reservar sem vincular ao pedido:** não permitiria liberar a reserva em caso de recusa. Descartada.
