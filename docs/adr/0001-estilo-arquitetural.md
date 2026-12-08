# ADR-0001: Estilo arquitetural — SOA, com Clean/Hexagonal em cada serviço

- **Status:** Aceito
- **Data:** 2026-11-16
- **Revisado:** 2026-12-07 — consolidado como SOA + Clean/Hexagonal: a Clean Architecture organiza o núcleo (`domain/` e `application/` com regra de dependência e DIP) e a Arquitetura Hexagonal define portas e adaptadores, sem camadas extras de cerimônia
- **Decisores:** equipe do projeto

## Contexto

O README deixava o estilo arquitetural em aberto entre Hexagonal, SOA e Clean Architecture. Os requisitos que pesam na escolha:

- **RNF01:** o domínio não pode depender de framework, banco ou serviços externos.
- **RNF02:** pagamento e notificação devem ser substituíveis por simulações.
- **RNF03 / RF10:** nenhuma venda além do estoque, inclusive sob concorrência.
- O fluxo da demonstração (RF04 → RF05 → RF06 → RF08, com RF10 de suporte) atravessa carrinho, pedido, estoque, pagamento e notificação.

## Decisão

1. **A aplicação é SOA:** o sistema é dividido em serviços independentes, cada um dono de uma capacidade de negócio e do seu próprio dado, que se comunicam por contratos explícitos.
2. **Cada serviço combina Clean Architecture + Arquitetura Hexagonal:**
   - **Clean Architecture no núcleo (Regra de Dependência + DIP):** separação explícita entre `domain/` (entidades e regras puras, sem depender de ninguém) e `application/` (`usecases/` e interfaces), onde toda dependência aponta para dentro.
   - **Arquitetura Hexagonal nas fronteiras (Portas e Adaptadores):** o núcleo é acessado por **portas de entrada** e acessa o mundo externo por **portas de saída** (`application/ports/`). HTTP, mensageria, banco, gateway de pagamento e notificação são **adaptadores** (`adapters/in/` e `adapters/out/`), ligados manualmente em `infrastructure/`.

Estrutura-base de cada serviço (convenção do projeto):

```
<servico>/
├── domain/            # entidade principal e regras de negócio (zero dependências externas)
├── application/       # casos de uso + portas (DIP: in para casos de uso; out para repositórios/gateways)
├── adapters/
│   ├── in/            # REST, consumidores de eventos
│   └── out/           # persistência, cliente de outros serviços, gateway de pagamento, notificação
└── infrastructure/    # configuração, composição manual (injeção de dependência), bootstrap
```

## Consequências

**Positivas**
- RNF01 e RNF02 são atendidos pelo desenho: o domínio e os casos de uso de cada serviço são testáveis sem infraestrutura (validado via AST) e os externos (gateway, notificação) entram por portas de saída, trocáveis por simulações.
- Cada serviço tem seu próprio diagrama de Componentes e Código no C4, alinhado ao padrão **Clean/Hexagonal** (portas e adaptadores + núcleo isolado), garantindo a rastreabilidade exigida em RNF05.
- A comunicação entre serviços também é uma porta de saída, então o núcleo não conhece o transporte (REST ou eventos).
- Mantém o essencial da Clean Architecture (`domain`/`application`, Regra de Dependência e DIP) integrado às portas e adaptadores da Hexagonal, evitando apenas camadas extras de cerimônia (como *Presenters* ou *ViewModels*) que duplicariam código no prazo curto.

**Negativas / custos**
- Maior esforço de implementação e de infraestrutura (múltiplos serviços, contratos, execução conjunta) para um prazo curto.
- Consistência entre serviços deixa de ser transação local. Isso afeta diretamente RNF03/RF10 (estoque) e o fluxo RF05 → RF06 (pedido, reserva e pagamento), e torna as decisões de reserva de estoque e de retorno do gateway ainda mais importantes.
- Mapeamentos (DTO ↔ domínio) por serviço; risco de excesso de cerimônia em serviços simples.

## Alternativas consideradas

- **Hexagonal ou Clean em aplicação única (monólito):** menor esforço, mas o grupo decidiu por SOA.
- **SOA sem arquitetura interna definida:** deixaria o acoplamento do domínio com framework e banco em aberto, contrariando RNF01.
- **Clean completa com camadas extras de entrega (*Presenters* / *Boundaries* separados por caso de uso):** aumentaria a cerimônia sem ganho proporcional no prazo; optou-se por **Clean/Hexagonal** enxuto (`domain/` + `application/` com DIP + `ports/` + `adapters/`).

## Pontos em aberto (viram ADRs próprios)

- ~~**Fronteiras dos serviços**~~ — resolvido no [ADR-0002](0002-fronteiras-dos-servicos.md).
- ~~**Forma de comunicação** entre serviços e API Gateway/BFF~~ — resolvido no [ADR-0003](0003-comunicacao-entre-servicos.md).
- ~~**Dados**~~ — banco único no MySQL com tabelas por serviço na demonstração (cada serviço só acessa as suas tabelas).
- ~~**Reserva de estoque**~~ — resolvida no [ADR-0004](0004-reserva-de-estoque.md).
- ~~**Retorno do gateway**~~ — resolvido no [ADR-0005](0005-retorno-do-gateway.md).
- **Autenticação** (própria ou delegada) — fora da demonstração; a demo usa um cliente fixo.
- **Stack** (linguagem e framework) — definida no [README](../../README.md): Node.js + Express, RabbitMQ e MySQL, tudo em Docker.
