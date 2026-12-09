# Ordely — Arquitetura

> Decisões técnicas, estrutura e convenções. Modelo de dados em [DOMAIN_MODEL.md](DOMAIN_MODEL.md).
> Este documento também cobre os temas que o brief original previa em arquivos separados: contratos de API, segurança, testes e deploy. Eles viram arquivos próprios só quando crescerem o bastante para justificar.

---

## 1. Visão geral

```
┌────────────┐      HTTPS       ┌──────────────────────┐   /api/* (rewrite)   ┌──────────────────────┐
│ Navegador  │ ───────────────▶ │  apps/web (Next.js)  │ ───────────────────▶ │  apps/api (NestJS)   │
│ (mobile e  │  mesma origem,   │  UI, layout, gate de │                      │  REST /api/v1        │
│  desktop)  │  cookie httpOnly │  sessão              │                      │  regras de negócio   │
└────────────┘                  └──────────────────────┘                      └──────────┬───────────┘
                                                                                         │ Prisma
                                                                              ┌──────────▼───────────┐
                                                                              │     PostgreSQL       │
                                                                              └──────────────────────┘
```

- **Monólito modular**: uma API, um banco e módulos com fronteiras explícitas.
- O web faz proxy de `/api/*` para a API. O navegador fala com uma única origem, o cookie de sessão é first-party e não há CORS.
- A API é a única autoridade sobre regras e dados. O frontend calcula prévias (totais, por exemplo) com as mesmas funções puras, mas o resultado que vale é o do servidor.

---

## 2. Stack validada

| Camada | Escolha | Situação | Justificativa |
|---|---|---|---|
| Runtime | Node.js 24 LTS | mantido | Já instalado; LTS. |
| Linguagem | TypeScript 6.0 (fixado) | **ajustado** | O TypeScript 7 ainda não é suportado pelo `typescript-eslint`, que quebra o lint. Reavaliar quando houver suporte. |
| Monorepo | pnpm workspaces + Turborepo | **adicionado** | Compartilhar contratos e regras entre web e api sem publicar pacotes. Cache de build e teste. |
| Frontend | Next.js (App Router), React, TypeScript strict | mantido | |
| UI | Tailwind CSS + shadcn/ui personalizado | mantido | Os componentes ficam no repositório e são adaptados ao design system (DESIGN.md). Comportamento acessível de folhas, diálogos, listas suspensas, menus e combobox vem do Radix e do `cmdk`, base do shadcn/ui; o calendário, do `react-day-picker`. |
| Dados no cliente | TanStack Query | mantido | Cache, invalidação e atualizações otimistas em telas muito interativas. |
| Formulários | React Hook Form + Zod | mantido | Os schemas vêm do pacote de contratos. |
| Backend | NestJS | mantido | O domínio tem regras transacionais relevantes (alocação, pagamentos). Módulos, injeção de dependência e guards dão estrutura sem inventar framework. |
| Validação na API | Zod, com um pipe próprio | **ajustado** | A entrada é validada com os schemas de `contracts`, os mesmos do web. O `nestjs-zod` foi retirado na E2: não declara suporte ao Nest 12. |
| OpenAPI | Gerado a partir dos schemas | **parcial** | Só a entrada de pedidos do site (E13), em `GET /api/v1/integrations/openapi.json`, gerada com `z.toJSONSchema` dos mesmos schemas que validam o pedido. O resto da API não tem consumidor externo. |
| ORM | Prisma | mantido | Migrations versionadas, tipos e produtividade. Locks de linha via `$queryRaw` (ver ADR-004). |
| Banco | PostgreSQL 17 | mantido | `pg_trgm` para busca. |
| Testes | Vitest + Supertest + Playwright | **ajustado** | Um único runner em todo o monorepo. Nest roda em Vitest com SWC. |
| Autenticação | Better Auth, montada na API | **decidido** | Ver §6. |
| Erros | Sentry (web e api) | mantido | |
| Logs | pino, JSON estruturado | adicionado | Logs com `requestId`, `organizationId` e `userId`. |
| E-mail | Gmail por SMTP (`nodemailer`); Resend como alternativa | adicionado | Confirmação de conta, convites e recuperação de senha. |
| Cotações de câmbio | AwesomeAPI (`economia.awesomeapi.com.br`, gratuita, sem chave) | adicionado (03/12/2026) | Comercial e turismo contra o real. Sem agendador: `MarketQuotes.ensureFresh` busca na leitura quando a loja usa cotação automática e a guardada passou de 30 min (timeout de 4 s; depois de uma falha, espera 5 min e vale a última). Cotação que dobra ou cai à metade da guardada nos últimos 3 dias, que vem do futuro ou é mais antiga que a guardada é descartada e registrada no log (`plausibleQuotes`). Endereço fixo; nos testes, `QuoteFeed` é trocado por uma fonte em memória. |
| Redis + BullMQ | — | **adiado** | Nenhum job no MVP justifica. Ver ADR-008. |
| S3 / R2 | — | **adiado** | Sem upload de imagem no MVP. Entra junto com imagens de produto. |
| PWA | Manifest + ícones | **reduzido** | Instalação na tela inicial, sim. Service worker com cache offline fica para depois, se o uso pedir (ADR-011). |
| Docker | Imagem da API, Postgres local via Compose | mantido | Docker não está instalado nesta máquina hoje. É pré-requisito da E1. |
| CI | GitHub Actions | mantido | |

Versões: a estável mais recente de cada pacote no início da E1, fixada no lockfile. Dependências novas exigem justificativa no PR.

---

## 3. Estrutura do repositório

```
ordely/
├── apps/
│   ├── web/                    # Next.js
│   │   ├── src/app/            # rotas (App Router)
│   │   │   ├── (auth)/         # login, cadastro, convite
│   │   │   └── (app)/          # área autenticada
│   │   │       ├── page.tsx              # painel
│   │   │       ├── pedidos/
│   │   │       ├── compras/              # ciclos e lista de compras
│   │   │       ├── clientes/
│   │   │       ├── produtos/
│   │   │       └── configuracoes/
│   │   ├── src/features/       # UI e hooks por domínio (orders, purchasing, …)
│   │   ├── src/components/ui/  # design system (shadcn adaptado)
│   │   └── src/lib/            # api client, formatação, query client
│   └── api/                    # NestJS
│       ├── src/modules/
│       │   ├── identity/       # sessão, usuários, organizações, membros, convites
│       │   ├── customers/
│       │   ├── catalog/
│       │   ├── orders/         # pedidos, itens, entregas, pagamentos
│       │   ├── purchasing/     # ciclos, compras, alocações, sobras, despesas
│       │   ├── reporting/      # painel, lucro, resultado (somente leitura)
│       │   └── platform/       # auditoria, configurações
│       ├── src/infrastructure/ # prisma, tenant context, logger, e-mail
│       ├── prisma/             # schema.prisma e migrations
│       └── test/               # integração e multi-tenancy
├── packages/
│   ├── domain/                 # funções puras: Money, status, alocação, rateio
│   ├── contracts/              # schemas Zod de requests e responses, enums, rotas
│   └── config/                 # tsconfig, eslint, prettier
├── e2e/                        # Playwright
├── docs/
└── docker-compose.yml          # Postgres local
```

Regras de dependência:
- `domain` não depende de nada (nem Zod, nem Prisma, nem Nest).
- `contracts` depende só de `zod` e de `domain` (para enums).
- `web` e `api` dependem de `contracts` e `domain`. `web` nunca importa de `api` e vice-versa.

---

## 4. Módulos do backend

Cada módulo expõe **controllers** (HTTP), **services** (casos de uso e regras) e, quando outro módulo precisa dele, uma **porta pública**: um service exportado com interface pequena. Um módulo nunca lê nem escreve tabelas de outro diretamente.

| Módulo | Expõe para outros | Consome |
|---|---|---|
| identity | `TenantContext` (organização e usuário atuais), guards | — |
| customers | `CustomerLookup` (existência e resumo) | — |
| catalog | `ProductLookup` | — |
| fulfillment | `AllocationLedger` (alocar, liberar, mover, sobras e demanda pendente) | — |
| orders | recálculo de status (`recalculateOrder`) | customers, catalog, fulfillment |
| purchasing | despesas, taxas sugeridas | catalog, orders, fulfillment |
| results (reporting) | custo e lucro por pedido e por lista, painel e financeiro | leitura de orders e purchasing (ver abaixo) |
| platform | `AuditLog.record()` | — |

**Transações entre módulos.** Registrar uma compra altera `purchase_lines` e `order_items` atomicamente. A transação é aberta pelo caso de uso e passada como argumento ao `AllocationLedger`, o **único** código que grava `allocations`, os contadores da compra e do item e o status do pedido. Cancelar e entregar (em orders) e comprar (em purchasing) usam o mesmo caminho, sem biblioteca de contexto transacional. Não há eventos assíncronos nem consistência eventual no fluxo comercial: o volume do público não justifica a complexidade.

**Concorrência de alocação.** Tudo o que mexe em alocação ou entrega começa por uma trava consultiva por organização (`pg_advisory_xact_lock`), solta no fim da transação. Essas operações passam uma de cada vez em cada loja: não há duas compras distribuindo a mesma demanda nem impasse entre travas. Pagamentos travam só a linha do pedido, e o recálculo de status trava essa linha antes de ler.

**Reporting.** É somente leitura, com consultas SQL agregadas que podem cruzar tabelas de vários módulos. Essa é a exceção deliberada à regra de fronteiras: relatórios são projeções e não alteram estado. Se o desempenho exigir, tabelas de projeção entram depois.

**Sem Repository Pattern genérico.** Os services usam o client Prisma com tenant aplicado (§5). Uma abstração de repositório só entra onde houver consulta complexa reutilizada, como a busca de demanda pendente com lock.

**Domain events:** não no MVP. A auditoria é chamada explicitamente pelos casos de uso. Eventos entram quando houver um consumidor real (notificações, por exemplo).

---

## 5. Multi-tenancy

Banco compartilhado, isolamento lógico por `organization_id`, com **quatro camadas**:

1. **Contexto resolvido no servidor.** A organização ativa fica na sessão (no banco). Trocar de organização chama `POST /api/v1/session/organization`, que valida a participação. Nenhuma rota recebe `organization_id` do cliente. O `TenantGuard` preenche o `TenantContext` (`AsyncLocalStorage`) a cada requisição.
2. **Client Prisma com tenant** (`TENANT_PRISMA`). Uma extensão acrescenta a organização em todo `where` e `data` dos modelos isolados, remove a coluna das atualizações e **recusa operações que não conhece**. Todo modelo comercial novo precisa entrar em `TENANT_FIELDS`. Uma regra de lint impede os módulos, exceto `identity` e `platform`, de importar o client sem escopo. Escritas aninhadas não passam pela extensão: aí valem as chaves compostas.
3. **Integridade no banco.** Chaves estrangeiras compostas `(organization_id, id)` entre tabelas comerciais, a partir da E3.
4. **Testes de isolamento** (`test/tenancy.test.mts` e `test/external-orders.test.mts`). A suíte lê as rotas registradas no Nest e, para cada uma, verifica: anônimo recebe `401`; recurso de outra organização responde `404`; listagens não trazem dados alheios. Uma rota nova com parâmetro desconhecido **quebra o teste** até que ele aprenda a criar o recurso.

SQL cru (locks, relatórios) usa só template tags parametrizadas e filtra a organização explicitamente.

**Chave de API (E13).** O site do vendedor não tem sessão. O `ApiKeyGuard` descobre a organização **pela chave**, nunca por algo que o chamador envie: guarda-se só o hash SHA-256, e a chave inteira aparece uma única vez, na criação. Ele preenche o mesmo `TenantContext`, como um vendedor da loja de quem criou a chave, e a chave deixa de valer quando essa pessoa é desativada. Só a rota de pedidos do site aceita chave, e ela só cria rascunhos; as demais continuam exigindo sessão e origem. Cada chave tem limite de 60 requisições por minuto, contado numa única consulta (`UPDATE … RETURNING`) para requisições simultâneas não furarem o limite. O log nunca grava o cabeçalho `Authorization`. A suíte cobre: o mesmo SKU e o mesmo pedido em duas lojas, a chave de uma loja nas rotas e nas chaves da outra, e um SKU que só existe em outra loja.

**Row Level Security** no Postgres foi avaliado e adiado (ADR-005): exige `SET LOCAL` por transação com Prisma, o que complica pool de conexões e testes. As camadas 2 a 4 cobrem o risco no tamanho atual. **Revisada em 01/12/2026, para a E13: mantida.** A única rota aberta a terceiros resolve a loja pela chave, no servidor, e passa pelas mesmas camadas 2 a 4 (ver "Chave de API" abaixo). Rever de novo antes de abrir mais rotas a chaves.

**Futuro:** jobs e arquivos levam `organizationId` no payload e no caminho (`org/{id}/…`), e o worker restaura o `TenantContext` antes de executar.

---

## 6. Autenticação e autorização

**[DECIDIDO] Better Auth** (T1), montada em `/api/v1/auth/*` antes do parser de JSON, só para a **identidade**: usuários, credenciais, sessões, verificação de e-mail, recuperação de senha e Google (T2). Organizações, participações e convites são tabelas próprias (DOMAIN_MODEL §4.1), porque carregam regras de negócio. Telemetria da biblioteca desligada.

**Sessão:** cookie `httpOnly`, `SameSite=Lax` e `Secure` em HTTPS, com a sessão no banco (revogável). Parada, ela expira em 7 dias; o uso a renova, no máximo uma vez por dia. Mesmo em uso, acaba 30 dias depois da entrada: o `SessionGuard` apaga a sessão e responde 401, e a pessoa entra de novo. Sem JWT no navegador.

**Contas:** senha com pelo menos 10 caracteres; e-mail verificado é obrigatório para entrar; trocar a senha encerra as outras sessões. **Verificação em duas etapas** opcional (plugin `twoFactor`): em Minha conta, com a senha, a pessoa liga o aplicativo autenticador (TOTP) e recebe 10 códigos de reserva; ligar só vale depois de confirmar um código. Daí em diante, entrar com e-mail e senha devolve `twoFactorRedirect` sem sessão, e a sessão só nasce em `/two-factor/verify-totp` ou `/two-factor/verify-backup-code` (vale 10 minutos; depois de 5 códigos errados, é preciso entrar de novo). O segredo e os códigos ficam cifrados pela biblioteca com `AUTH_SECRET` (tabela `two_factors`). Quem entra pelo Google usa a verificação do Google. O login com Google só se vincula a uma conta existente se o e-mail dela estiver verificado. O botão aparece apenas quando as credenciais existem (`GET /auth-options`), abaixo do formulário de e-mail e senha.

**Autorização**, em guards globais nesta ordem:
- `OriginGuard`: escrita só a partir da origem do web (proteção contra CSRF), salvo as rotas com chave de API, que vêm de um servidor;
- `SessionGuard`: exige sessão, salvo `@Public()`;
- as rotas `@ApiKeyAuth()` (só a de pedidos do site) são públicas para a sessão e dispensam a origem do navegador; o `ApiKeyGuard`, na própria rota, as autentica;
- `TenantGuard`: exige organização ativa e participação válida, salvo `@NoTenant()`; sem ela, `409 NO_ACTIVE_ORGANIZATION`;
- `PermissionsGuard`: cada rota de organização declara `@Requires(...)` com as permissões de `@ordely/domain` (PRODUCT §6.1); basta uma. **Falha fechada:** rota sem declaração responde `403`. Se o perfil permite mas o plano não, `402 PLAN_FEATURE` (`planAllows`, em `@ordely/domain`);
- `SubscriptionGuard`: com a loja em somente leitura, métodos que alteram dados respondem `402 SUBSCRIPTION_READ_ONLY`. O `TenantContext` leva `access` (os direitos do plano, calculados por `entitlements`), e `tenant.can()` combina perfil e plano. A chave de API passa pelas mesmas regras;
- rotas `@PlatformAdmin()` (`/admin/*`): só os e-mails verificados de `PLATFORM_ADMIN_EMAILS`; para qualquer outro, `404`. (07/12/2026) Exigem também uma sessão aberta com o segundo fator há menos de 12 horas (`sessions.mfa_verified_at`), senão `403 ADMIN_MFA_REQUIRED`; a entrada pelo Google não conta. Cada consulta é gravada em `admin_access_log` (só inserção) antes da resposta, e cada alteração, na mesma transação, com o antes e o depois. Limite de 120 requisições por minuto por pessoa. No web, `/admin` tem moldura própria, sem loja ativa. Por loja mostram assinatura, contato e contagens de uso, nunca clientes, produtos, preços ou valores dela; o total vendido só somado, com 3 lojas ou mais. O `SessionGuard` grava o último uso e o dia de uso, e um middleware soma as requisições por hora e rota declarada, para o console (ADMIN_CONSOLE).

**Permissões.** A tabela de perfis fica em `packages/domain/src/access.ts` e é a mesma que a interface usa. Onde a rota é de todos mas parte do dado não é (custo, lucro, totais do negócio), o serviço devolve `null`. `test/permissions.test.mts` percorre todas as rotas com os quatro perfis e confere o que vem escondido.

Um recurso de outra organização responde `404`, nunca `403`.

**Arquivos enviados.** A logo da loja e a foto de cada produto. Chegam como o próprio arquivo (teto de 256 KB, reduzido antes no navegador), têm o tipo conferido pela assinatura dos bytes (SVG recusado) e são servidos por rotas com sessão, com `nosniff`. A foto leva a versão no endereço e pode ficar guardada no navegador de quem a viu (`Cache-Control: private`). Ficam no banco; um armazenamento de arquivos entra se o volume de fotos pesar nele.

**E-mail da loja.** A senha de app é guardada cifrada (AES-256-GCM, chave derivada da primeira de `DATA_ENCRYPTION_KEYS`, ou de `AUTH_SECRET` sem ela, presa à organização; OPERATIONS, "Trocar as chaves"), nunca volta numa resposta nem entra na auditoria ou na exportação, e só o Proprietário a define. O servidor de envio é fixo (`smtp.gmail.com`). Se o Gmail da loja falhar, a mensagem sai pelo remetente padrão. Com `DATA_ENCRYPTION_KEYS` definida, trocar `AUTH_SECRET` não afeta essas senhas, e trocar a chave de dados passa por `scripts/rotate-encryption-key.mjs`, sem as lojas conectarem de novo. **Risco assumido:** a senha de app dá acesso à caixa inteira; quem tiver o banco **e** o segredo a lê. Revisar a troca por OAuth do Google antes de crescer.

**Convites:** token aleatório de 256 bits, guardado só como hash; vale 7 dias, uma vez, e só para o e-mail convidado e verificado. O link leva o token no fragmento (`/convite#…`), que não chega a logs de servidor. A resposta da criação devolve o link, para ser enviado também por WhatsApp; só o e-mail convidado consegue usá-lo.

**Limite de tentativas:** o contador fica no Postgres, compartilhado entre instâncias (entrada e cadastro: 5 por minuto; recuperação de senha: 3 a cada 5 minutos; troca de senha: 5 a cada 5 minutos). Convites: 20 por hora por organização. Rotas da API com `@LimitRequests` (`modules/identity/request-limit.ts`, tabela `request_limits`, chave com hash do IP, nunca o IP puro): página pública de pagamento, logo e fotos, 300 por minuto por IP; "Pagar", 10 por minuto por IP; prévia de convite, 20 por minuto por IP; exportação dos dados da loja, 5 por hora por pessoa. Acima do limite, `429 TOO_MANY_REQUESTS` com `Retry-After`. Sem Redis.
O limite é **por IP do cliente**, lido de `x-forwarded-for`. Sem esse cabeçalho, todos dividem o mesmo contador, e se um intermediário não o sobrescrever, ele pode ser falsificado. **Conferir no ambiente publicado antes de abrir a API** (DEPLOYMENT).

---

## 7. Convenções de API

- Base: `/api/v1`. Recursos no plural, em inglês: `/orders`, `/orders/{id}/payments`, `/purchase-cycles/{id}/lines`.
- Os schemas de request e response ficam em `packages/contracts`. Controllers e cliente web usam os mesmos.
- **Erros** no formato RFC 9457 (`application/problem+json`), com `type`, `title`, `status`, `detail` e um `code` estável para a UI (ex.: `ORDER_ITEM_BELOW_ALLOCATED`).
- **Paginação** por cursor (`?cursor=&limit=`) em listas que só crescem (pedidos, auditoria). Clientes e produtos usam `?limit=&offset=`: são cadastros pequenos, e a busca ordena por semelhança.
- **Busca por nome** em SQL cru (`infrastructure/search.ts`), sobre `search_name`: trecho, texto sem espaços ou semelhança de trigramas a partir de 0,4. Por ser SQL cru, a organização é filtrada ali, e a suíte de multi-tenancy cobre as listas com e sem termo.
- **Idempotência:** o header `Idempotency-Key` é obrigatório em pagamentos e estornos (`POST /orders/{id}/payments` e `…/refund`) e recomendado na criação de pedidos e compras. A chave fica guardada com o recurso criado. Repetir a requisição retorna o mesmo recurso. Na criação de pedido pela tela, o pedido guarda também um hash do corpo (`idempotency_fingerprint`): a mesma chave com outro corpo recebe `409 IDEMPOTENCY_CONFLICT`. Num pedido do site, a identidade é a origem mais o número do pedido no site (`ext:<origem>:<número>`): reenviá-lo devolve o mesmo pedido. No envio de várias compras (`POST /purchase-cycles/{id}/purchases/batch`, uma transação só), a chave é obrigatória e cada compra a guarda seguida da própria posição (`chave/0`, `chave/1`); a mesma chave com outro conteúdo recebe `409`.
- **Concorrência otimista** na edição de pedidos: `If-Match` com a versão (`updated_at`). Uma versão divergente retorna `412`.
- Datas em ISO 8601 UTC. O fuso de exibição vem da organização.
- Os textos de "Enviar proposta" e "Enviar saldo" são montados no web (`features/orders/share.ts`) a partir dos mesmos dados da tela: não há rota própria.
- Dinheiro trafega como `{ amountMinor: string, currency: "BRL" }`. A string evita perda de precisão de `bigint` em JSON.

Recursos do MVP (esboço; o contrato detalhado nasce em `contracts` em cada entrega):

```
POST   /session/organization
GET    /me
GET    /organizations/current          PATCH
GET    /members        POST /invitations      DELETE /members/{id}

GET    /customers      POST    GET/PATCH /customers/{id}    POST /customers/{id}/archive
GET    /products       POST    GET/PATCH /products/{id}
GET    /product-categories  POST

GET    /orders         POST    GET/PATCH /orders/{id}
POST   /orders/{id}/confirm | /cancel
POST   /orders/{id}/deliveries          POST /orders/{id}/deliveries/{did}/revert
POST   /orders/{id}/payments            POST /orders/{id}/payments/{pid}/refund
GET    /orders/{id}/history
GET    /orders/overview                  DELETE /orders/{id}/payments/{pid}

GET    /purchase-cycles   POST   GET /purchase-cycles/{id}   POST /purchase-cycles/{id}/close
GET    /purchase-cycles/{id}/list       # lista de compras consolidada
PATCH  /purchase-cycles/{id}/products/{productId}   # estimativa, indisponível
POST   /purchase-cycles/{id}/demand     # adicionar ou remover pedidos do ciclo
POST   /purchase-lines   PATCH/DELETE /purchase-lines/{id}
POST   /allocations/move
GET    /leftovers        POST /leftovers/allocate    POST /write-offs
GET/POST /expenses

GET    /reports/dashboard?from=&to=
GET    /reports/orders/{id}/profit
GET    /reports/purchase-cycles/{id}/summary
```

---

## 8. Frontend

- **App Router**, com Server Components para layout, shell e verificação de sessão. As telas de dados são Client Components com TanStack Query: a aplicação é autenticada e muito interativa, e SEO é irrelevante.
- **Sem Server Actions.** Toda escrita vai para a API Nest. Uma porta de escrita só.
- `features/<domínio>/` concentra hooks de query e mutation, componentes de tela e mapeamentos. `components/ui` concentra só componentes do design system, sem regra de negócio.
- **Atualizações otimistas** só onde o erro é raro e fácil de reverter (marcar indisponível, por exemplo). Pagamentos e alocações esperam a confirmação do servidor.
- O estado de filtro e busca fica na URL (`searchParams`), o que permite compartilhar links e usar o botão voltar.
- Formatação de dinheiro, datas e números centralizada em `lib/format`, com `Intl` e locale da organização. Textos da interface em `messages/pt-BR.json` (ver PRODUCT §2).

---

## 9. Estratégia de testes

| Nível | Ferramenta | Cobre | Onde |
|---|---|---|---|
| Unitário | Vitest | `packages/domain`: Money, conversão, arredondamento, totais, descontos, status derivados, plano de alocação, rateio. Meta: 100% das ramificações. | `packages/domain` |
| Integração | Vitest + Supertest + Postgres real | Casos de uso da API com banco real: invariantes, transações, concorrência (alocações paralelas), idempotência, regras de edição e cancelamento | `apps/api/test` |
| Multi-tenancy | Vitest + Supertest | Toda rota contra acesso cruzado (§5) | `apps/api/test/tenancy` |
| Reconciliação | Vitest | Contadores e status gravados = recálculo | `apps/api/test` |
| Contrato | Vitest | Responses validadas contra os schemas de `contracts` | `apps/api/test` |
| E2E | Playwright + axe | UC1 a UC10 do PRODUCT §7, em viewport mobile e desktop, conforme as telas surgem; hoje contas e cadastros | `e2e/` |

- O banco de teste sobe com Docker (Testcontainers localmente, serviço Postgres na CI). Cada arquivo de teste usa um schema isolado.
- **Critério de pronto:** uma regra de negócio só está concluída com teste de integração. Um fluxo principal, com E2E. Interface funcionando não basta.

---

## 10. Infraestrutura, operação e segurança

**Ambientes:** local (Compose) → produção. O staging fica para quando houver clientes pagantes (decidido em 09/12/2026): até lá, a CI sobe a stack completa com Postgres de verdade e roda os E2E. Previews por PR ficam para depois.

**Hospedagem — [DECIDIDO para o início] (T3).** Vercel para web e API (no mesmo projeto, com Services, em beta), Postgres no Neon. Critérios: sem a espera de inicialização do plano gratuito do Render, região em São Paulo e custo zero no começo. **O plano gratuito da Vercel não permite uso comercial**: antes dos primeiros clientes, plano pago (etapas e custos em [DEPLOYMENT.md](DEPLOYMENT.md)).
Consequências para a API, que passa a rodar como função: sem estado em memória entre requisições, conexão com o banco por agrupador e nenhum processo de longa duração. Alternativa avaliada: Railway (US$ 5 ou mais, sempre ligado, sem adaptação).

**CI (GitHub Actions):** a cada PR e na `main`, `lint → typecheck → test (unit + integração + tenancy) → build → API empacotada`. Os testes de navegador (E2E) e o ensaio do backup rodam uma vez por noite e pelo botão "Run workflow" (decidido pelo dono do projeto em 03/12/2026, para o push não esperar por eles). Mudança só em documentação não dispara a CI. A publicação é feita pela integração da Vercel com o GitHub, sem esperar a CI.

**Migrations:** `prisma migrate deploy` em etapa de release, antes de a nova versão receber tráfego. Migrations só aditivas entre versões consecutivas (expand/contract) para evitar downtime.

**Observabilidade:** Sentry (erros da API e da página, ligado pelo DSN; desempenho fica de fora porque a API vai num arquivo único), logs JSON com contexto (de cada requisição, só método, endereço sem tokens, status, agente e identificador da hospedagem: nunca cabeçalhos, corpo ou IP), health check `/api/v1/health` (responde 503 sem banco) e alertas de taxa de erro e latência.

**Segurança (checklist do MVP):**
- Validação Zod em toda entrada; tamanhos máximos em strings e arrays.
- Hash de senha pela biblioteca de autenticação (argon2 ou scrypt).
- Cookies `httpOnly`, `Secure`, `SameSite`; proteção CSRF pela mesma origem mais verificação de `Origin` nas mutações.
- Headers de segurança (CSP, HSTS, `X-Content-Type-Options`) no Next e na API, que também proíbe cache. No web, a CSP leva um nonce novo por página (`src/proxy.ts`) e só scripts com ele rodam. O `connect-src` libera, além da própria origem, o ViaCEP (busca do endereço pelo CEP no cadastro do cliente) e o Sentry quando configurado.
- Rate limiting (§6).
- Segredos só em variáveis de ambiente do provedor; `.env` fora do git.
- Auditoria das operações críticas (PRODUCT §9).
- Dependabot e `pnpm audit` na CI.
- Exportação e exclusão de dados da organização (LGPD), como processo manual assistido no MVP.

**Backups:** diários com 7 dias de retenção no mínimo, mais PITR do provedor. Restauração testada antes do lançamento e depois a cada trimestre. Procedimentos e situação em [OPERATIONS.md](OPERATIONS.md).

---

## 11. Decisões técnicas em aberto

| # | Decisão | Recomendação | Prazo |
|---|---|---|---|
| T1 | Biblioteca de autenticação | **Decidido:** Better Auth, só para identidade | — |
| T2 | Login com Google | **Decidido:** sim | — |
| T3 | Hospedagem | **Decidido para o início:** Vercel e Neon (§10). Revisar custo antes de chamar os primeiros clientes | — |
| T4 | Provedor de cobrança da assinatura | Depende de onde a empresa vai faturar (Stripe não atende empresas sediadas no Paraguai; no Brasil, Pix e boleto pesam: Asaas, Mercado Pago, Pagar.me ou Stripe BR). Precisa de assinatura no cartão com período de teste e página de pagamento hospedada | E12 |
| T5 | Provedor de e-mail | **Decidido** (29/11/2026): Gmail por SMTP com senha de app, sem domínio. Remetente padrão por variável de ambiente; cada loja pode conectar o próprio. Resend fica como alternativa para quando houver domínio | — |
| T6 | Domínio de produção | Depende de D1 (nome) | Antes do lançamento |
| T7 | Provedor do link de pagamento dos vendedores | **Decidido** (04/12/2026): Mercado Pago (OAuth na conta do vendedor; tokens cifrados com a chave de dados (`DATA_ENCRYPTION_KEYS`), renovados antes de vencer) e InfinitePay (checkout integrado pela InfiniteTag, sem chave). O aviso de cada um chega em `/api/v1/webhooks/<provedor>/<cobrança>` e só vale depois de conferido no provedor (`/v1/payments/{id}` com `external_reference` igual à cobrança; `payment_check` na InfinitePay). Idempotência por `<provedor>:<pagamento>`. **Ton** (07/12/2026): sem API pública; o link é colado pela loja (`payment_links.external_url`, só domínios do Ton e da Stone), o checkout devolve esse endereço, não há cobrança em `payment_checkouts` nem aviso, e a baixa é manual | — |

---

## 12. Registro de decisões (ADRs)

Formato curto. Uma decisão nova ou uma revisão entra aqui. Quando a discussão de uma decisão passar de um parágrafo, ela ganha arquivo próprio em `docs/adr/`.

| ADR | Decisão | Contexto e consequência |
|---|---|---|
| 001 | **Monólito modular** | Equipe pequena e domínio coeso. Um deploy e um banco. Fronteiras por módulo Nest e por regra de lint. Microsserviços estão descartados. |
| 002 | **Monorepo pnpm + Turborepo** | Contratos e regras compartilhados sem publicar pacotes. Custo: configuração inicial de workspace. |
| 003 | **Contratos em Zod compartilhados, validados por um `ZodPipe` próprio** (o `nestjs-zod` não suporta o Nest 12) | Elimina a divergência entre frontend, backend e OpenAPI. Abre mão do padrão `class-validator`, mais comum em Nest. |
| 004 | **Prisma, com SQL cru para locks, busca e sobras** | O Prisma não expõe `FOR UPDATE`. Esses pontos ficam em helpers tipados, com tenant obrigatório e testes. |
| 005 | **Tenant por coluna + FK composta + extensão Prisma + testes; RLS adiada** | Proteção em profundidade sem o custo de RLS com pool de conexões. Revisada em 01/12/2026 para a primeira rota de terceiros (E13): mantida. Rever antes de abrir mais rotas a chaves. |
| 006 | **Dinheiro em `bigint` na menor unidade + moeda ISO; taxa congelada por transação** | Sem erro de ponto flutuante. Sem reavaliação cambial. Moedas com expoentes diferentes tratadas por uma tabela estática. |
| 007 | **Status e contadores derivados, gravados na mesma transação e protegidos por `CHECK`** | Desempenho de filtro sem abrir mão da consistência. Exige um único caminho de escrita e um teste de reconciliação. |
| 008 | **Sem Redis nem fila no MVP** | Nenhum job justifica. Quando surgir o primeiro (e-mail em massa, exportação pesada), avaliar pg-boss (usa o Postgres existente) antes de BullMQ e Redis. |
| 009 | **Sessão em cookie httpOnly via proxy de mesma origem** | Sem tokens no navegador e sem CORS. Exige que web e API fiquem atrás do mesmo domínio. |
| 010 | **Vitest em todo o monorepo** | Um runner, mais rápido, ESM nativo. Nest exige SWC para decorators. |
| 011 | **PWA sem offline no MVP** | Sincronização offline de dados financeiros é fonte de conflito. Manifest e instalação, sim. Cache offline só para leitura, se o uso pedir. |
| 012 | **Alocação por ordem de confirmação, com ajuste manual, sem motor de regras** | Previsível e explicável. Atende o caso real. A configurabilidade fica descartada até haver demanda observada. |
