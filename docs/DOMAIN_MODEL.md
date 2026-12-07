# Ordely — Modelo de domínio e banco de dados

> Regras de negócio em [PRODUCT.md](PRODUCT.md). Este documento descreve **como** os dados as sustentam.
> Nomes de tabela e coluna em inglês, `snake_case`. No Prisma, os modelos usam `PascalCase` com `@@map`.

---

## 1. Princípios de modelagem

1. **Toda tabela comercial tem `organization_id`.** As referências entre tabelas comerciais usam **chave composta `(organization_id, id)`**. Assim, o próprio banco impede que um pedido de uma organização aponte para o cliente de outra, mesmo com um bug no código.
2. **Dinheiro é `bigint` na menor unidade + `char(3)` com a moeda.** Taxas de câmbio são `numeric(20,10)`. Nada de `float`.
3. **Valores derivados são calculados por uma única função de domínio.** Quando precisam ser guardados para filtro e desempenho (contadores e status), são atualizados **na mesma transação** que os origina, protegidos por `CHECK` e verificados por um teste de reconciliação.
4. **Snapshots onde o passado não pode mudar:** o nome e o preço do produto no item do pedido, e o custo e a taxa de câmbio na compra.
5. **Exclusão lógica só onde há necessidade de negócio** (arquivar cliente, inativar produto). Registros financeiros são compensados (estorno), não excluídos. A única exceção é a correção de digitação de um pagamento nos primeiros 10 minutos (PRODUCT §6.8), sempre registrada na auditoria.
6. **IDs:** UUID v7 (ordenáveis no tempo, sem expor volume de negócio). O número do pedido é separado e sequencial por organização. Desde 04/12/2026, clientes, produtos e listas de compras também têm `number`, sequencial por organização, só para o endereço da ficha (`/clientes/7`). Um gatilho `BEFORE INSERT` (`assign_record_number`) tira o número de `next_customer_number`, `next_product_number` ou `next_cycle_number`, venha a inserção de onde vier; a API continua trabalhando com o id, e `GET /api/v1/lookup/<tipo>/<número>` converte um no outro dentro da loja.

---

## 2. Contextos e agregados

| Módulo | Agregado (raiz → filhos) | Responsável por |
|---|---|---|
| **Identity & Organizations** | `Organization` → `Membership`, `Invitation` · `User` | Contas, sessão, papéis, organização ativa |
| **Customers** | `Customer` | Cadastro e consultas consolidadas |
| **Catalog** | `Product`, `ProductCategory` | Catálogo |
| **Orders** | `Order` → `OrderItem`, `Delivery` → `DeliveryItem`, `Payment` | Pedido, entrega, pagamentos, status derivados |
| **Purchasing** | `PurchaseCycle` → `CycleProduct` · `PurchaseLine` → `Allocation`, `WriteOff` · `Expense`, `CycleExchange` | Ciclos, compras, alocação, sobras, despesas, trocas de câmbio |
| **Platform** | `AuditEvent`, `CurrencyRate` | Auditoria, configurações comerciais |

**Por que pagamentos ficam em Orders e não num módulo Finance:** no MVP, todo pagamento pertence a um pedido e altera o status financeiro dele. Um módulo separado criaria uma dependência circular (Finance precisaria de Orders e vice-versa) sem ganho. Lucro e resultado são **consultas** que leem Orders e Purchasing (ver [ARCHITECTURE.md §4](ARCHITECTURE.md#4-módulos-do-backend)).

**Por que a alocação é um caminho próprio:** a alocação nasce de uma compra, mas também muda quando um pedido é cancelado ou liberado. Orders e Purchasing usam o mesmo `AllocationLedger` ([ARCHITECTURE.md §4](ARCHITECTURE.md#4-módulos-do-backend)), em vez de um módulo depender do outro nos dois sentidos.

---

## 3. Diagrama ER

```mermaid
erDiagram
    organizations ||--o{ memberships : has
    organizations ||--o| organization_logos : has
    organizations ||--o| organization_email_senders : has
    organizations ||--o{ api_keys : has
    users ||--o{ memberships : has
    organizations ||--o{ invitations : has

    organizations ||--o{ customers : owns
    organizations ||--o{ product_categories : owns
    organizations ||--o{ products : owns
    product_categories |o--o{ products : groups
    products ||--o| product_photos : shows

    customers ||--o{ orders : places
    orders ||--|{ order_items : contains
    products ||--o{ order_items : "referenced by"
    orders ||--o{ deliveries : has
    deliveries ||--|{ delivery_items : contains
    order_items ||--o{ delivery_items : "delivered in"
    orders ||--o{ payments : receives
    payments |o--o{ payments : "refund of"

    purchase_cycles ||--o{ cycle_products : plans
    products ||--o{ cycle_products : "planned in"
    purchase_cycles |o--o{ order_items : "pending demand in"
    purchase_cycles |o--o{ purchase_lines : groups
    products ||--o{ purchase_lines : "bought as"
    purchase_lines ||--o{ allocations : "allocated through"
    order_items ||--o{ allocations : "fulfilled by"
    purchase_lines ||--o{ write_offs : "written off"
    purchase_cycles |o--o{ expenses : incurs

    organizations ||--o{ audit_events : records
    organizations ||--o{ currency_rates : configures
```

---

## 4. Tabelas

Colunas comuns omitidas abaixo: `id uuid`, `organization_id uuid` (exceto em `users`), `created_at`, `updated_at`. Toda tabela comercial tem `UNIQUE (organization_id, id)` como alvo das chaves estrangeiras compostas.

### 4.1 Identity & Organizations

**organizations**
| Coluna | Tipo | Notas |
|---|---|---|
| name | text | |
| base_currency | char(3) | ISO 4217. Definida na criação. Só muda enquanto não há pedidos. |
| next_order_number | integer | Incrementado com `UPDATE … RETURNING` na criação do pedido. Entra na E4. |
| sku_prefix | text | padrão `P`; até 6 caracteres alfanuméricos. Entra na E3. |
| next_sku_number | integer | Incrementado com `UPDATE … RETURNING` na criação do produto. Entra na E3. |
| contact_phone, contact_email, address | text null | Dados da loja (E9). |
| payment_methods | payment_method[] | Formas aceitas; `CHECK` de ao menos uma (E9). |
| default_lead_days | integer null | 0 a 365; sugere a previsão de um pedido novo (E9). |
| message_greeting, message_footer | text null | Mensagens ao cliente (E9). |

**organization_logos** (E9) · organization_id (chave), content_type (`image/png`, `image/jpeg` ou `image/webp`), data (até 256 KB), updated_at. Tabela à parte para os bytes não virem em cada consulta.

**users** · email (único, gravado em minúsculas pela biblioteca), name, email_verified, image.

**sessions**, **accounts**, **verifications**, **rate_limits** · tabelas usadas pela Better Auth (ARCHITECTURE §6). `sessions.active_organization_id` guarda a organização ativa. `accounts.password` é um hash.

**organization_email_senders** · organization_id (chave), address, secret (senha de app cifrada), updated_at.

**memberships** · user_id, role (`owner` \| `manager` \| `seller` \| `buyer`), deactivated_at (preenchido tira o acesso; o registro fica). `UNIQUE (organization_id, user_id)`.

**api_keys** · name, prefix (o começo da chave, para reconhecê-la), key_hash (único; a chave inteira nunca é guardada), created_by_id, last_used_at, revoked_at, window_started_at e window_count (a janela do limite de uso). Fica fora da exportação de dados da loja.

**subscriptions** · organization_id (chave), plan (`essential` \| `professional` \| `team`), status (`pilot` \| `trialing` \| `active` \| `past_due` \| `canceled`), trial_ends_at, past_due_since, period_ends_at, orders_limit_exceeded_at, updated_at. Faltando a linha, a loja é piloto. A exportação de dados da loja leva todas as tabelas, menos segredos e bytes de imagem.

**invitations** · email (`CHECK` em minúsculas), role, token_hash (único), invited_by_id, expires_at, accepted_at, revoked_at.

### 4.2 Customers

**customers**
| Coluna | Tipo | Notas |
|---|---|---|
| name | text | obrigatório |
| search_name | text | nome sem acentos, caixa e pontuação, gravado pela aplicação (`searchKey`) |
| document | text null | CPF ou CNPJ, só letras e algarismos, com os dígitos verificadores conferidos (o CNPJ pode ter letras desde julho de 2026). Obrigatório no cadastro pela tela; nulo nos clientes criados por integração. Único na loja. |
| phone, whatsapp, email | text null | telefones normalizados para E.164 quando possível |
| postal_code, street, street_number, complement, district, city, state | text null | endereço em partes (05/12/2026). O CEP completa logradouro, bairro, cidade e UF pelo ViaCEP. |
| address | text null | o endereço numa linha, montado das partes pela API; nos cadastros antigos, o texto livre que já existia |
| notes | text null | |
| archived_at | timestamptz null | |

Índices: trigram (`pg_trgm`) em `search_name` para busca; `(organization_id, phone)`; único em `(organization_id, document)`.

### 4.3 Catalog

**product_categories** · name. `UNIQUE (organization_id, lower(name))`.

**products**
| Coluna | Tipo | Notas |
|---|---|---|
| name | text | obrigatório |
| sku | text | obrigatório; gerado na criação como `sku_prefix` + `next_sku_number` com no mínimo 2 dígitos (`P01`); não editável. Ordenar pela sequência, não pelo texto (`P100` viria antes de `P11`) |
| brand, description | text null | |
| category_id | uuid null | FK composta |
| estimated_cost_minor / estimated_cost_currency | bigint null / char(3) null | ambos ou nenhum (`CHECK`) |
| suggested_price_minor | bigint null | na moeda base |
| active | boolean | |

Índices: trigram em `search_name` (mesma coluna dos clientes); `UNIQUE (organization_id, lower(sku))`.

Depois de uma troca de prefixo, um código novo pode coincidir com um antigo (`P1` + `05` e `P` + `105`): a criação pula para o próximo número ao encontrar conflito no índice único. O número é reservado por uma atualização atômica fora da transação do produto: uma falha deixa um intervalo na sequência, nunca um número repetido.

**product_photos** · product_id (chave), organization_id, content_type (`image/png`, `image/jpeg` ou `image/webp`), data (até 256 KB), updated_at. Tabela à parte, como a logo.

### 4.4 Orders

**orders**
| Coluna | Tipo | Notas |
|---|---|---|
| number | integer | `UNIQUE (organization_id, number)` |
| customer_id | uuid | FK composta |
| lifecycle | enum `draft` \| `confirmed` \| `cancelled` | único status definido pelo usuário |
| fulfillment_status | enum `draft` \| `awaiting_purchase` \| `partially_fulfilled` \| `ready_for_delivery` \| `delivered` \| `cancelled` | **derivado**, ver §5 |
| financial_status | enum `pending` \| `partially_paid` \| `paid` \| `refunded` | **derivado** |
| currency | char(3) | = moeda base no MVP. Existe para permitir venda multimoeda sem migração destrutiva. |
| subtotal_minor, discount_minor, fee_minor, total_minor | bigint | `CHECK total_minor = subtotal_minor - discount_minor + fee_minor AND total_minor >= 0` |
| paid_minor | bigint | contador = Σ payments. `CHECK 0 <= paid_minor <= total_minor` |
| expected_fulfillment_date | date null | previsão de atendimento |
| notes | text null | |
| confirmed_at, cancelled_at | timestamptz null | `confirmed_at` define a prioridade de alocação |
| cancellation_reason | text null | |
| idempotency_key | text null | `UNIQUE (organization_id, idempotency_key)`. Num pedido do site, `ext:<origem>:<número no site>`: o mesmo pedido enviado de novo cai na mesma chave. |
| external | jsonb null | O que o site mandou (E13): origem, número no site, itens não reconhecidos, pagamento informado e se o desconto foi ignorado. Formato em `contracts/orders.ts`. |
| updated_at | timestamptz(3) | também é a versão da edição concorrente |

Índices: `(organization_id, fulfillment_status)`, `(organization_id, customer_id)`, `(organization_id, confirmed_at)`.

**order_items**
| Coluna | Tipo | Notas |
|---|---|---|
| order_id, product_id | uuid | FKs compostas |
| product_name | text | snapshot |
| unit_price_minor | bigint | preço negociado, snapshot |
| position | integer | ordem em que os itens foram informados |
| quantity | integer | `> 0` |
| allocated_quantity | integer | contador = Σ allocations |
| delivered_quantity | integer | contador = Σ delivery_items de entregas não revertidas |
| purchase_cycle_id | uuid null | último ciclo em que o item foi planejado |

`CHECK (0 <= delivered_quantity AND delivered_quantity <= allocated_quantity AND allocated_quantity <= quantity)` garante os invariantes 2 e 3 do PRODUCT §6.6.

Uma única coluna `purchase_cycle_id` garante que a demanda pendente está em no máximo um ciclo aberto. A demanda pendente é **livre** quando a coluna é `NULL` ou aponta para um ciclo fechado. Fechar um ciclo não precisa tocar nos itens, e incluir o item num ciclo novo sobrescreve a coluna. De onde veio cada unidade não depende dessa coluna: isso se descobre por `allocations → purchase_lines`.

Índice: `(organization_id, product_id) WHERE allocated_quantity < quantity` (demanda pendente por produto).

**deliveries** · order_id, delivered_at, delivered_by_id, reverted_at null, reverted_by_id null, idempotency_key.

**delivery_items** · delivery_id, order_item_id, quantity `> 0`.

**payments**
| Coluna | Tipo | Notas |
|---|---|---|
| order_id | uuid | |
| amount_minor | bigint | `<> 0`. Negativo = estorno |
| currency | char(3) | = moeda do pedido |
| method | enum `pix` \| `cash` \| `card` \| `transfer` \| `other` | |
| paid_at | timestamptz | data informada pelo usuário |
| refund_of_payment_id | uuid null | obrigatório quando `amount_minor < 0` |
| transaction_id | text null | código da transação para rastrear: o ID do pagamento no provedor (Mercado Pago) ou o NSU (InfinitePay) nos pagamentos e devoluções pelo link; nos demais, o que a loja informou (ID do Pix, NSU do comprovante), até 100 caracteres |
| idempotency_key | text | `UNIQUE (organization_id, idempotency_key)` |
| notes | text null | |
| recorded_by_id | uuid | |

### 4.5 Purchasing

**purchase_cycles** · name, starts_on date, status (`open` \| `closed`), closed_at, closed_by.

**cycle_products** — o planejamento do produto dentro do ciclo.
| Coluna | Tipo | Notas |
|---|---|---|
| purchase_cycle_id, product_id | uuid | `UNIQUE (purchase_cycle_id, product_id)` |
| estimated_unit_cost_minor / estimated_currency | bigint null / char(3) null | |
| unavailable | boolean | marcação do usuário |
| notes | text null | |
| needed_quantity_at_close | integer null | snapshot gravado ao fechar o ciclo, para que o histórico não mude quando itens forem planejados em ciclos seguintes |

Com o ciclo aberto, a quantidade necessária **não** é guardada: é `Σ (quantity − allocated_quantity)` dos itens com aquele `purchase_cycle_id` e produto, mais as unidades já alocadas a partir de compras do ciclo.

**purchase_lines** — cada compra efetiva.
| Coluna | Tipo | Notas |
|---|---|---|
| product_id | uuid | |
| purchase_cycle_id | uuid null | `NULL` = compra avulsa (estoque inicial) |
| quantity | integer | `> 0` |
| allocated_quantity | integer | contador = Σ allocations |
| written_off_quantity | integer | contador = Σ write_offs |
| unit_cost_minor / currency | bigint / char(3) | na moeda da compra |
| exchange_rate | numeric(20,10) | unidades de moeda base por 1 unidade da moeda da compra. `1` se for a mesma |
| purchased_at | timestamptz | |
| recorded_by_id | uuid | |
| idempotency_key | text | `UNIQUE (organization_id, idempotency_key)` |

`CHECK (allocated_quantity + written_off_quantity <= quantity)` garante o invariante 1.
**Sobra da linha** = `quantity − allocated_quantity − written_off_quantity`.
Índice: `(organization_id, product_id) WHERE allocated_quantity + written_off_quantity < quantity` (sobras disponíveis).

**allocations** · purchase_line_id, order_item_id, quantity `> 0`, allocated_by. `UNIQUE (purchase_line_id, order_item_id)`: um ajuste altera a quantidade existente em vez de criar uma linha nova.

**write_offs** · purchase_line_id, quantity `> 0`, reason, recorded_by.

**expenses** · purchase_cycle_id null, description, amount_minor, currency, exchange_rate, incurred_on, recorded_by_id, idempotency_key.

### 4.6 Platform

**audit_events** — tabela append-only: um gatilho no banco rejeita `UPDATE` e `DELETE`. `order_id` entra na E4.
| Coluna | Tipo | Notas |
|---|---|---|
| actor_user_id | uuid null | `NULL` para ações do sistema |
| action | text | ex.: `order.cancelled`, `allocation.moved`, `payment.refunded` |
| entity_type / entity_id | text / uuid | |
| order_id | uuid null | desnormalizado para montar o histórico do pedido com um índice |
| data | jsonb | antes e depois, ou parâmetros relevantes |
| occurred_at | timestamptz | |

O **histórico do pedido** é `audit_events WHERE order_id = ?`. Não existe tabela de histórico separada.

**currency_rates** · currency, source (`manual` | `commercial` | `tourism`), rate_to_base (só no modo manual, `CHECK`), markup_percent (0 a 100, só nos modos automáticos), `UNIQUE (organization_id, currency)`. Só sugestão para formulários e estimativas: no modo manual vale a taxa digitada; nos outros, a cotação do dia em `market_quotes` × (1 + margem), arredondada uma vez a 10 casas. Sem linha para a moeda, vale a cotação comercial sem margem, onde houver. Sem cotação guardada, vale a taxa da compra mais recente. Apagadas se a moeda base mudar.

**market_quotes** · currency, quote_currency, kind (`commercial` | `tourism`), rate, provider, quoted_at (hora da cotação na fonte), fetched_at, `PRIMARY KEY (currency, quote_currency, kind)`. Cotações do dia, iguais para todas as lojas (fora do escopo de organização). Guardam o preço de venda da fonte; renovadas na leitura quando passam de 30 minutos (ARCHITECTURE §2, "Cotações de câmbio"). Nenhuma compra, despesa ou pedido aponta para elas: cada registro congela a própria taxa.

---

## 5. Status derivados

Calculados por funções puras no pacote `domain` (ver ARCHITECTURE §3) e gravados na mesma transação de qualquer operação que altere seus insumos.

```ts
fulfillmentStatus(order, items):
  if order.lifecycle === 'draft'      → 'draft'
  if order.lifecycle === 'cancelled'  → 'cancelled'
  ordered   = Σ items.quantity
  allocated = Σ items.allocated_quantity
  delivered = Σ items.delivered_quantity
  if delivered === ordered            → 'delivered'
  if allocated === ordered            → 'ready_for_delivery'
  if allocated > 0                    → 'partially_fulfilled'
  else                                → 'awaiting_purchase'

financialStatus(order):
  if order.lifecycle === 'cancelled' && order.paid_minor === 0 && hasRefunds → 'refunded'
  if order.paid_minor === 0            → 'pending'
  if order.paid_minor < order.total_minor → 'partially_paid'
  else                                 → 'paid'
```

Um pedido confirmado com total zero (brinde) é `paid` desde a criação.

**Teste de reconciliação** (roda na CI e pode rodar como verificação periódica em produção): para toda organização, contadores e status gravados devem bater com o recálculo a partir das tabelas de origem.

---

## 6. Operações críticas e concorrência

Todas rodam numa única transação `READ COMMITTED`. As que mexem em alocação ou entrega começam pela trava consultiva da organização (`pg_advisory_xact_lock`); as de pedido e pagamento travam a linha do pedido (`SELECT … FOR UPDATE`). Os `CHECK` do banco são a última barreira.

| Operação | Passos |
|---|---|
| **Registrar compra** | inserir `purchase_line` → travar os itens com demanda pendente do produto no ciclo, ordenados por `orders.confirmed_at, orders.number` → alocar até esgotar a linha ou a demanda → atualizar contadores → recalcular o status dos pedidos afetados → auditoria |
| **Mover alocação** | travar as linhas e os itens envolvidos → decrementar origem e incrementar destino → validar invariantes (o `CHECK` é a última barreira) → recalcular status → auditoria |
| **Usar sobra** | travar as linhas de sobra do produto (as mais antigas primeiro) → alocar ao item → mesmo fluxo |
| **Editar quantidade do item** | travar o item → validar `nova_quantidade >= allocated_quantity` → recalcular totais e status |
| **Cancelar pedido** | travar o pedido e os itens → rejeitar se algum `delivered_quantity > 0` → remover as alocações (decrementando as linhas) → `lifecycle = cancelled` → status → auditoria |
| **Confirmar entrega** | travar os itens → validar `delivered + q <= allocated` → inserir a entrega → contadores → status → auditoria |
| **Registrar pagamento** | verificar a idempotency key → travar o pedido → validar `paid + valor <= total` (ou valor do estorno `<=` saldo do pagamento original) → inserir → `paid_minor` → status → auditoria |
| **Fechar ciclo** | travar o ciclo → gravar `needed_quantity_at_close` em `cycle_products` → `status = closed` (a demanda pendente fica livre automaticamente) → auditoria |
| **Incluir pedido no ciclo** | travar os itens → rejeitar os que estão em outro ciclo aberto → `purchase_cycle_id = ciclo` → criar `cycle_products` que faltarem |

---

## 7. Conversão de moeda e arredondamento

- Cada moeda tem expoente fixo (BRL 2, USD 2, PYG 0), vindo de uma tabela estática no código, não do banco.
- Conversão para a moeda base:
  `base_minor = round_half_up( amount_minor × 10^(exp_base − exp_origem) × exchange_rate )`
- **Custo de uma alocação** = `round_half_up(quantity × unit_cost_minor × fator × exchange_rate)`, arredondado **uma vez por alocação**. Diferenças de centavos na soma de várias alocações são aceitas e não são redistribuídas.
- **Desconto percentual:** convertido em valor na criação, `round_half_up(subtotal × pct / 100)`. Só o valor é guardado. A **taxa percentual** segue a mesma conta, sobre o subtotal já com o desconto.
- Toda aritmética monetária usa `bigint` no banco e um tipo `Money` baseado em `bigint` no TypeScript. Números de ponto flutuante nunca entram no cálculo.

---

## 8. Rateio de despesas (D3)

Para um ciclo C com despesas totais `E` (cada uma convertida para a moeda base e somada):

```
custo(pedido, C) = Σ custo das alocações dos itens do pedido vindas de purchase_lines de C
base(C)          = Σ custo(pedido, C)
parte(pedido, C) = E × custo(pedido, C) / base(C), pelo método das maiores sobras
```

As partes somam exatamente `E`, e cada uma difere da proporção exata em menos de 1 unidade mínima (`apportion`, no pacote `domain`). Arredondar cada pedido separadamente não garantiria a soma. Calculado na consulta, sem tabela. Se `base(C) = 0`, a despesa aparece só no resultado do ciclo.

---

## 9. O que deliberadamente não está no modelo

| Ausência | Motivo |
|---|---|
| Tabela de estoque ou saldo | A sobra é derivada de `purchase_lines`, e o que espera entrega, dos contadores de `order_items`. Um saldo guardado à parte seria uma segunda fonte de verdade. |
| Lançamentos financeiros | O financeiro é uma consulta sobre `payments`, `purchase_lines` e `expenses` (PRODUCT §6.13). |
| `receivables` | O saldo do pedido é `total − pago`. Uma tabela de contas a receber duplicaria o dado. |
| Fornecedores | Fora do MVP. Se voltar, entra como `supplier_id` opcional em `purchase_lines`. |
| Histórico de preços | Os snapshots em itens e compras já guardam o preço praticado. Uma tabela própria só se houver relatório que precise dela. |
| Variações de produto | Ver decisão D4. |
| Tabela de histórico do pedido | `audit_events` com `order_id` cobre. |
| Assinaturas e planos | Entram na E12 como `subscriptions` ligada a `organizations`, sem tocar o domínio comercial. |
