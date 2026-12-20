<p align="center">
  <img src="apps/web/public/ordely-open-graph.png" alt="Ordely — Da demanda à compra, em um só lugar." width="720">
</p>

<p align="center">
  <strong>Gestão comercial para quem vende primeiro e compra depois.</strong><br>
  <a href="https://ordely-app.vercel.app">ordely-app.vercel.app</a>
</p>

---

## O que é a Ordely

A Ordely é feita para revendedores que trabalham sob encomenda: quem traz produtos do Paraguai, dos EUA, da China ou de outra cidade, quem revende eletrônicos, roupas, cosméticos e acessórios, quem compra em lotes para atender os pedidos que já recebeu.

Esse negócio costuma viver no WhatsApp, em planilhas e em anotações. A Ordely troca tudo isso por um fluxo só, do pedido ao dinheiro no bolso:

```
Pedido → Lista de compras → Compra → Alocação → Entrega → Recebimento
```

Você registra os pedidos à medida que chegam. A Ordely junta o que precisa ser comprado, devolve a cada pedido o que foi comprado, acompanha a entrega e mostra quanto cada cliente ainda deve.

## Como funciona

**Pedidos em segundos.** Um pedido novo sai pelo celular em menos de 30 segundos, mesmo com cliente e produto que ainda não existem. Preço negociado, desconto, observações e previsão de entrega ficam no próprio pedido.

**A lista de compras monta sozinha.** Cada ciclo de compra (uma viagem, um pedido ao fornecedor) reúne a demanda de todos os pedidos por produto: o que comprar, quanto, para quem e por quanto. Dá para imprimir, exportar em planilha e registrar compras parciais e itens indisponíveis. Ao fechar o ciclo, a viagem inteira (compras, despesas, pedidos, sobras e resultado) sai numa planilha.

**O que foi comprado volta para os pedidos.** As unidades compradas são alocadas aos pedidos automaticamente, com ajuste manual quando precisar. O que sobra vira estoque leve, reaproveitado no próximo pedido.

**Pagamentos como acontecem de verdade.** Adiantamentos, parcelas e estornos dentro do pedido, com o saldo de cada pedido e de cada cliente sempre à vista.

**Compra numa moeda, vende em outra.** Compras e despesas podem ser em dólar, guarani, euro ou qualquer moeda, com a cotação comercial ou de turismo do dia, mais a margem que você definir. Cada compra guarda a sua taxa.

**Custo e lucro de cada pedido.** Estimado enquanto a compra não acontece, realizado depois dela, com frete, passagem e outras despesas do ciclo repartidas entre os pedidos.

**Pronto para mandar ao cliente.** A proposta do pedido e o saldo do cliente viram texto pronto para o WhatsApp. O recibo sai em A4, com a logo e os dados da loja.

**Financeiro sem retrabalho.** A receber por cliente, recebimentos, compras e despesas do mês, entradas menos saídas. Tudo vem do que já foi registrado, sem lançamento duplicado.

**Equipe com perfis.** Proprietário, Gerente, Vendedor e Comprador, cada um vendo só o que precisa. O que um perfil não pode ver nem sai do servidor.

**Pedidos do site.** A loja pode receber na Ordely os pedidos feitos no próprio site, por uma API documentada. Eles chegam como rascunho, para o vendedor conferir e confirmar.

## O que a Ordely não é

Não é ERP, sistema fiscal, contábil ou de logística, nem loja virtual. Não tem vitrine nem carrinho, e o estoque é leve: o que já está em mãos e o que sobrou. O foco é um só: tirar o vendedor da planilha e ser mais rápido que ela.

## Princípios

1. **Velocidade de registro** acima de tudo.
2. **Clareza sobre o que fazer agora:** toda tela responde "o que precisa da minha atenção?".
3. **Números que nunca divergem** entre telas.
4. **Celular como uso principal**, não como adaptação.
5. **Rastreabilidade:** de qualquer valor chega-se ao pedido, ao cliente e à compra de origem.
6. **Simplicidade antes de flexibilidade.**
7. **Isolamento total** entre as lojas.

## Tecnologia

Monorepo com pnpm e Turborepo, em TypeScript do começo ao fim.

| Camada  | Escolha                                                                                 |
| ------- | --------------------------------------------------------------------------------------- |
| Web     | Next.js (App Router), React, Tailwind CSS, shadcn/ui, TanStack Query                    |
| API     | NestJS, Zod, Better Auth                                                                |
| Dados   | PostgreSQL 17 com Prisma                                                                |
| Domínio | Regras de dinheiro, alocação e status num pacote próprio, compartilhado entre web e API |
| Testes  | Vitest, Supertest e Playwright (desktop, celular e acessibilidade)                      |

```
apps/
  web/        interface (Next.js)
  api/        API (NestJS)
packages/
  domain/     regras de negócio puras
  contracts/  schemas compartilhados entre web e API
  config/     configurações comuns
e2e/          testes de navegador
docs/         produto, domínio, arquitetura, design e operação
```

## Onde roda

| Peça   | Onde                                                                                                 |
| ------ | ---------------------------------------------------------------------------------------------------- |
| Web    | Vercel, região São Paulo                                                                             |
| API    | Vercel, no mesmo projeto e domínio do web: `/api` vai para a API, o resto para o web                 |
| Banco  | PostgreSQL no Neon, em São Paulo                                                                     |
| E-mail | Gmail por SMTP, com o Resend como alternativa: confirmação de conta, convites e recuperação de senha |

Cada push na `main` publica uma nova versão de web e API e aplica as migrations do banco. A CI roda lint, typecheck e todos os testes, inclusive os da API, a cada push, e os de navegador uma vez por noite. Uma cópia cifrada do banco de produção é feita todo dia.

Detalhes de publicação, variáveis e custos em [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Rodando localmente

Requisitos: Node 24 e pnpm (`corepack enable`). Docker é opcional.

```bash
pnpm install
cp .env.example .env   # preencha AUTH_SECRET: openssl rand -base64 32
pnpm db:start          # Postgres embutido do Prisma, sem Docker
pnpm db:migrate
pnpm dev               # web em :3000, api em :3001
```

Para criar a primeira conta, abra `http://localhost:3000/criar-conta` e use o link de confirmação que a API escreve no log.

O protótipo visual fica em `/prototipo` e não precisa de banco nem da API. Para abrir também no celular, na mesma rede:

```bash
pnpm build && pnpm --filter @ordely/web start
```

### Verificações

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Para incluir os testes com banco, defina `TEST_DATABASE_URL` (e `TEST_DATABASE_POOL_MAX=1` com o banco embutido).

Testes de navegador: depois de `pnpm build` e das migrations, rode `pnpm --filter @ordely/e2e e2e` com `E2E_DATABASE_URL` apontando para um banco de testes (e `DATABASE_POOL_MAX=1` com o embutido). Na primeira vez, `pnpm --filter @ordely/e2e exec playwright install chromium`. As portas 3001 e 3300 precisam estar livres.

## Documentação

| Documento                                      | Conteúdo                                                        |
| ---------------------------------------------- | --------------------------------------------------------------- |
| [docs/PRODUCT.md](docs/PRODUCT.md)             | Visão, público, escopo, regras de negócio e indicadores         |
| [docs/DOMAIN_MODEL.md](docs/DOMAIN_MODEL.md)   | Entidades, invariantes, concorrência e dinheiro                 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)   | Stack, módulos, multi-tenancy, autenticação, API, testes e ADRs |
| [docs/DESIGN.md](docs/DESIGN.md)               | Marca, direção visual e design system                           |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)       | Publicação e banco local                                        |
| [docs/OPERATIONS.md](docs/OPERATIONS.md)       | Acompanhamento, backup, LGPD e segurança                        |
| [docs/ADMIN_CONSOLE.md](docs/ADMIN_CONSOLE.md) | Painel de administração interna: plano e etapas                 |
| [docs/ROADMAP.md](docs/ROADMAP.md)             | Entregas e critérios de aceite                                  |

Esses documentos são a fonte de verdade do projeto, para pessoas e agentes de IA.

Para contribuir com código, siga o [CONTRIBUTING.md](CONTRIBUTING.md).
