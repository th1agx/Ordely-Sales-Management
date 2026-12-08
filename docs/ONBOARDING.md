# Ordely — visão geral para quem vai desenvolver

## O que é

A Ordely é um sistema de gestão comercial para revendedores que **vendem primeiro e compram depois**: quem traz produtos do Paraguai, dos EUA ou da China sob encomenda, ou compra em lotes para atender pedidos já recebidos. Hoje esse negócio costuma viver em WhatsApp, planilhas e anotações.

Produção: [ordely-app.vercel.app](https://ordely-app.vercel.app)

## A ideia

Um fluxo só, do pedido ao dinheiro recebido:

```
Pedido → Lista de compras → Compra → Alocação → Entrega → Recebimento
```

- **Pedido:** registrado no celular em menos de 30 segundos.
- **Lista de compras:** cada ciclo (uma viagem, um pedido ao fornecedor) soma a demanda de todos os pedidos por produto.
- **Alocação:** o que foi comprado volta para os pedidos, por ordem de confirmação, com ajuste manual. A sobra vira um estoque leve.
- **Dinheiro:** adiantamentos, parcelas e estornos por pedido; compras em outras moedas; custo e lucro estimados e realizados.

Também há perfis de equipe (Proprietário, Gerente, Vendedor, Comprador), recibos, links de pagamento, planos de assinatura, entrada de pedidos do site da loja por API e um console interno de administração.

**Não é** ERP, sistema fiscal ou contábil, nem loja virtual.

Na dúvida sobre uma decisão de produto: velocidade de registro vem antes, o celular é o uso principal e os números nunca podem divergir entre telas.

## Stack

| Camada | Escolha |
|---|---|
| Linguagem e runtime | TypeScript 6 (versão fixada), Node 24 |
| Monorepo | pnpm workspaces e Turborepo |
| Web | Next.js (App Router), React, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form |
| API | NestJS (REST em `/api/v1`), Better Auth |
| Validação | Zod, com os mesmos schemas no web e na API |
| Dados | PostgreSQL 17 com Prisma 7 |
| Testes | Vitest, Supertest, Playwright e axe |
| Infra | Vercel (web e API, São Paulo), Neon (banco), GitHub Actions, Sentry |

## Arquitetura

Monólito modular: uma API e um banco.

```
Navegador ──▶ apps/web (Next.js) ──/api/*──▶ apps/api (NestJS) ──Prisma──▶ PostgreSQL
```

O navegador fala com uma única origem: a sessão é um cookie `httpOnly` e não há CORS.

```
apps/web            interface; telas por domínio em src/features
apps/api            regras e dados; um módulo Nest por domínio em src/modules
packages/domain     regras puras: dinheiro, status, alocação, rateio, permissões, planos
packages/contracts  schemas Zod de requests e responses
packages/config     configurações comuns
e2e                 testes de navegador
```

`domain` não depende de nada. `contracts` depende de `zod` e `domain`. `web` e `api` nunca importam um do outro.

Módulos principais da API: `identity`, `customers`, `catalog`, `orders`, `purchasing`, `fulfillment` (alocação), `results` (painel, lucro e financeiro, só leitura), `integrations`, `payment-links`, `plans` e `platform` (auditoria e administração).

## Regras que não podem quebrar

1. **Isolamento entre lojas.** Todo dado comercial tem `organization_id`, definido no servidor e nunca enviado pelo cliente. Modelo novo entra em `TENANT_FIELDS`, usa chave composta `(organization_id, id)` e precisa passar nos testes de isolamento. SQL cru filtra a organização na própria consulta.
2. **Permissões falham fechadas.** Rota de loja sem `@Requires(...)` responde `403`. Dado que o perfil não pode ver (custo, lucro) sai como `null` do servidor.
3. **Dinheiro é `bigint` na menor unidade mais a moeda.** Nunca `float`. A taxa de câmbio fica congelada em cada transação.
4. **A API é a autoridade.** O web calcula prévias com as funções de `domain`, mas vale o resultado do servidor. Não há Server Actions.
5. **Um só caminho para alocação.** Apenas o `AllocationLedger` grava alocações e os contadores ligados a elas, na mesma transação, com trava por loja.
6. **Escritas sensíveis são idempotentes.** Pagamentos e estornos exigem `Idempotency-Key`.

## Rodando localmente

Requisitos: Node 24 e pnpm (`corepack enable`). Docker é opcional.

```bash
pnpm install
cp .env.example .env   # preencha AUTH_SECRET: openssl rand -base64 32
pnpm db:start          # Postgres embutido do Prisma
pnpm db:migrate
pnpm dev               # web em :3000, API em :3001
```

Crie a primeira conta em `http://localhost:3000/criar-conta`; o link de confirmação aparece no log da API.

## Como trabalhamos

- **Cada push na `main` vai para produção** e aplica as migrations, sem esperar a CI. Por isso, nada sobe sem a aprovação do dono do repositório, e as migrations só acrescentam entre versões consecutivas.
- Antes de commitar: `pnpm lint`, `pnpm typecheck` e os testes de `web`, `domain` e `contracts`. Os da API rodam na CI; os de navegador, uma vez por noite.
- Regra de negócio nova pede teste de integração; fluxo principal novo pede teste de navegador.
- Mudou um comportamento? Atualize o documento correspondente no mesmo commit.

Passo a passo de envio em [CONTRIBUTING.md](../CONTRIBUTING.md).

## Para se aprofundar

| Documento | Quando ler |
|---|---|
| [PRODUCT.md](PRODUCT.md) | Regras de negócio e escopo |
| [DOMAIN_MODEL.md](DOMAIN_MODEL.md) | Antes de mexer no banco |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Antes de mexer na API |
| [DESIGN.md](DESIGN.md) | Antes de mexer em tela |
| [DEPLOYMENT.md](DEPLOYMENT.md) e [OPERATIONS.md](OPERATIONS.md) | Publicação, variáveis, backup e segurança |
| [ROADMAP.md](ROADMAP.md) | O que já foi entregue e o que vem |
