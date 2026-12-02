# tests/ — Testes

## Locais (a partir da raiz, exigem `npm run build` antes)

```bash
npm test            # build + test:types + test:unit
npm run test:types  # contratos de tipos (tests/tipos/)
npm run test:unit   # unidade.cjs + migracao.cjs + unit-of-work.cjs
```

- `unidade.cjs` — testes de domínio/casos de uso com `node:test` (incluindo cenários de exceção de estoque, pagamento e notificação).
- `migracao.cjs` — verifica dependências hexagonais (domain/application sem
  `any`, sem importar infraestrutura) via AST do TypeScript.
- `tipos/tsconfig.json` + `tipos/contratos.ts` — compilam os contratos
  de tipos dos serviços.

## Cancelamento por recusa

Os testes unitários cobrem estados terminais, concorrência, eventos inválidos,
falhas técnicas e o conteúdo do aviso. A tipagem impede usar "Aguardando pagamento"
como conclusão de pagamento. A integração usa MySQL/RabbitMQ reais para verificar
cancelamento, liberação sem baixa, bloqueio de nova cobrança, nova compra com/sem
estoque, duplicatas, eventos contraditórios e concorrência entre instâncias.

## Unit of Work

`unit-of-work.cjs` testa commit, rollback, falhas de begin/commit/rollback,
liberação/descarte de conexões, uso da mesma conexão pelos repositórios e ausência
de UoW ativa durante chamadas externas. Os testes de tipos e arquitetura também
verificam os limites das portas.

Após o build e com o stack isolado de testes ativo:

```bash
docker compose run --rm --no-deps -v "$PWD:/projeto:ro" pagamento node /projeto/tests/unit-of-work-integracao.cjs
```

A suíte cria um banco de teste identificável, aplica os scripts reais, verifica
rollback integral, atomicidade das duas outboxes, concorrência, retenção de pedidos
em falhas técnicas e idempotência da migração. Não apaga bancos nem volumes.

Notificações pendentes agora são intenções persistidas. Os testes aguardam
`enviado_em IS NOT NULL`, sem confundir existência da intenção com envio concluído.
As limitações de reconciliação externa e de efeitos já enviados continuam explicadas
em `RELATORIO-UNIT-OF-WORK.md`.

## Front-end

Veja também [frontend/README.md](../frontend/README.md). Os testes de interação do React ficam em `frontend/src/*.test.ts(x)` e usam
Node `test`, jsdom, React Testing Library e `tsx`. As respostas HTTP são
simuladas; esses testes validam a interface, não os serviços reais.

```bash
npm test --prefix frontend
npm run build --prefix frontend
```

## Integração (exige o stack no ar: `docker compose up -d --build`)

```bash
docker compose run --rm --no-deps -v "$PWD:/projeto:ro" pagamento node /projeto/tests/integracao.cjs
```

Usa MySQL e RabbitMQ dos contêineres e as APIs via nomes de serviço;
rode `npm run build` no host antes de montar o repositório.

## Recuperação (ambiente de demonstração — usa o broker do projeto)

```bash
docker cp tests/recuperacao.cjs loja-pagamento:/tmp/recuperacao.cjs
docker compose exec -T pagamento node /tmp/recuperacao.cjs preparar
docker compose restart estoque pagamento notificacao
# aguardar os servidores escutarem
docker compose exec -T pagamento node /tmp/recuperacao.cjs reinicio
docker compose stop rabbitmq
docker compose exec -T pagamento node /tmp/recuperacao.cjs offline
docker compose start rabbitmq
# aguardar RabbitMQ saudável e reconexão dos consumidores
docker compose exec -T pagamento node /tmp/recuperacao.cjs recuperado
# Pedidos também reconecta automaticamente nesta versão.
```

O teste `uow-recuperacao.cjs` valida o checkout e as duas outboxes com o broker
fora do ar. Executar somente no ambiente isolado: copiar o arquivo para
`/tmp/uow-recuperacao.cjs` no contêiner de Pagamento, parar o broker de teste,
executar `node /tmp/uow-recuperacao.cjs offline`, religar o broker e executar
`node /tmp/uow-recuperacao.cjs recuperado`. Não é necessário reiniciar Pedidos.
