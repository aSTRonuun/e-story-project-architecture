# frontend/ — Interface Web (E-Story)

Interface web demonstrativa da loja virtual, construída com **React 18**, **TypeScript** e **Vite**. Comunica-se exclusivamente com o `gateway` para simular o fluxo de checkout, consulta de pedidos e acompanhamento de notificações.

## Estrutura

- `index.html`: ponto de entrada HTML da aplicação.
- `src/main.tsx`: inicialização do React no DOM.
- `src/App.tsx`: componente principal com catálogo, carrinho, checkout e consultas de pedidos/notificações.
- `src/checkout-error.ts`: mapeamento e formatação de erros de checkout (ex.: falta de estoque `409`, falha de pagamento ou indisponibilidade).
- `src/styles.css`: estilos da interface.
- `src/App.test.tsx` e `src/checkout-error.test.ts`: testes unitários e de componentes com `@testing-library/react`, `jsdom` e `tsx --test`.
- `vite.config.ts` e `tsconfig.json`: configuração de build, proxy para o `gateway` e TypeScript.

## Como executar

A partir da pasta `frontend/`:

```bash
npm install
npm run dev
```

Outros scripts disponíveis:

```bash
npm run build    # valida tipos (tsc --noEmit) e gera build de produção
npm run preview  # serve o build de produção localmente
npm test         # executa os testes em src/checkout-error.test.ts e src/App.test.tsx
```

## Cenários de falha na interface

Com o backend rodando (`docker compose up -d --build` na raiz), é possível reproduzir pela interface:
- **Pagamento recusado:** marcar a opção de simular recusa no checkout.
- **Falta de estoque:** informar quantidade superior ao estoque disponível (exibe erro `409`).
- **Indisponibilidade:** parar um serviço (ex.: `docker compose stop notificacao`) e acompanhar a recuperação após religá-lo.
