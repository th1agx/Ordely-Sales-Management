# Ordely — Painel de administração interna

> **Situação (07/12/2026):** etapa 0 e o console com dados reais implementados, aguardando o teste do dono do repositório. A edição de planos também está feita. Falta o suporte (§7).

## 1. Diagnóstico da arquitetura atual

| Parte | Como é | O que isso implica para o painel |
|---|---|---|
| Web | Next.js 16, React 19, TanStack Query, Radix, Tailwind 4 | O painel entra como um grupo de rotas próprio, sem biblioteca nova |
| API | NestJS 12, Zod (`packages/contracts`), Prisma 7 | Um módulo de leitura no `platform`, no padrão do `results` |
| Banco | Postgres no Neon (plano gratuito, São Paulo) | Métricas precisam ser agregadas e ter prazo de descarte |
| Hospedagem | Vercel, API como função | Sem processo permanente, sem estado em memória, logs de vida curta |
| Identidade | Better Auth, sessão no banco, TOTP opcional | Há base para exigir segundo fator dos administradores |
| Multi-tenancy | `organization_id` resolvido no servidor, client Prisma com tenant, chaves compostas, testes de isolamento | O painel lê várias lojas: só o módulo `platform` pode usar o client sem escopo (regra de lint já existente) |

### O que já existe de administração

- `PLATFORM_ADMIN_EMAILS` e `PlatformAdminGuard` (`modules/identity/platform-admin.ts`): quem não está na lista recebe `404`; anônimo, `401`.
- `GET` e `PATCH /api/v1/admin/subscriptions`: lista as lojas e muda plano e situação.
- Tela `/admin`: uma lista, dentro da moldura do app do cliente.

### Lacunas encontradas

| # | Lacuna | Onde | Risco |
|---|---|---|---|
| L1 | O administrador não precisa de segundo fator | `platform-admin.ts` | Alto: uma senha vazada abre o painel |
| L2 | Entrar pelo Google não passa pelo TOTP da Ordely, e a sessão não guarda como a pessoa entrou | `auth.ts` | Médio |
| L3 | Acessos e consultas administrativas não ficam registrados; só a mudança de assinatura | `admin.service.ts` | Alto para LGPD |
| L4 | A sessão do administrador dura o mesmo que a de um cliente (7 dias parada, 30 no total) | `auth.ts` | Médio |
| L5 | A lista carrega todas as lojas de uma vez, sem paginação nem limite de requisições | `admin.service.ts` | Baixo hoje |
| L6 | O administrador sem loja é mandado para "criar organização" | `session-gate.tsx` | Mistura os dois ambientes |

## 2. Regra que limita o painel

O ROADMAP (E12) define: **a administração da plataforma não dá acesso aos dados comerciais das organizações.** **[DECIDIDO]** (07/12/2026, dono do projeto) O painel mostra, **por loja**, só contagens de uso (pedidos criados, pessoas ativas, última atividade), e **da plataforma inteira** também o total vendido, somado entre as lojas e sem separação. Nunca mostra valores de uma loja, clientes dela, produtos, preços ou lucro. "Quais lojas usam mais" é respondido por volume de uso, não por faturamento.

O total da plataforma só aparece quando há ao menos 3 lojas com venda no período: com menos que isso, o total revelaria o valor de uma loja.

## 3. Métricas

### Disponíveis hoje, direto do banco

| Métrica | Fonte |
|---|---|
| Usuários: total, novos por período, e-mail verificado, com 2FA | `users` |
| Organizações: total, novas por período, membros ativos | `organizations`, `memberships` |
| Ativação: lojas que cadastraram produto, criaram e confirmaram pedido | contagens em `products`, `orders` |
| Uso por loja: pedidos por período, último pedido | `orders.created_at` |
| Assinaturas por plano e situação; testes e atrasos a vencer | `subscriptions` |
| Histórico de ações dentro das lojas | `audit_events` |
| Integrações: lojas com provedor de pagamento, e-mail próprio, chave de API em uso | `payment_connections`, `organization_email_senders`, `api_keys.last_used_at` |
| Tamanho do banco | `pg_database_size` |

### Só com instrumentação nova (não há como recuperar o passado)

| Métrica | Por que não existe | Como obter |
|---|---|---|
| Último acesso; usuários ativos por dia, semana e mês | `sessions.updated_at` muda no máximo uma vez por dia e a linha some ao sair | `users.last_seen_at` e uma linha por pessoa por dia em `user_activity_days`, gravadas pelo `SessionGuard` |
| Requisições, por rota; latência; erros 4xx e 5xx | Só vão para o log da Vercel | Middleware que soma em baldes por hora (`api_metrics`) |
| Exceções | Estão no Sentry; o banco não as tem | Gravar rota, código, `requestId` e tipo em `error_events`, com link para o Sentry; sem mensagem, corpo nem IP |
| Falhas de e-mail e de aviso de pagamento | Só no log | Mesma tabela |
| Histórico de plano, conversão, churn | A situação atual substitui a anterior; a auditoria não guarda o estado de origem | `subscription_events` (antes, depois, quem, quando) |
| Disponibilidade ao longo do tempo | `uptime.yml` não grava resultado | Ler o histórico do workflow na API pública do GitHub |
| Tickets e tempos de atendimento | Não existe suporte no produto | Tabelas novas (§5) |

### Sem dado real, e o que a tela mostra

- **MRR e receita por plano:** não há cobrança (`billingActive` é falso) e as lojas são gratuitas. A tela diz "Sem cobrança ativa" e não calcula receita hipotética a partir da tabela de preços. Quando houver provedor, será preciso guardar também o período (mensal ou anual).
- **Churn e conversão de teste:** aparecem só depois de haver cancelamentos e testes encerrados, com o tamanho da base ao lado.
- **CPU, memória e custo da Vercel e do Neon:** exigem token das APIs deles. Fora do escopo.
- **Jobs:** a aplicação não tem. A tela mostra os workflows agendados (backup e disponibilidade).

## 4. Segurança

1. **Quem é administrador** continua definido por `PLATFORM_ADMIN_EMAILS`: só muda quem tem acesso à Vercel, e um defeito no app não consegue promover ninguém. Papéis de dono, membro ou vendedor não valem aqui.
2. **Segundo fator obrigatório na sessão.** A sessão passa a registrar quando o TOTP foi confirmado; sem isso, a API administrativa responde `403` com a orientação de ligar o 2FA. Entrada pelo Google não conta.
3. **Sessão administrativa curta:** 12 horas depois do TOTP.
4. **Registro de acesso** (`admin_access_log`, só inserção): quem, quando, qual consulta de detalhe ou alteração, qual loja, e o antes e depois.
5. **Respostas por lista de campos permitidos.** Nunca senha, token, hash, segredo cifrado, IP ou dado comercial.
6. **Paginação, ordenação por lista fechada e limite de requisições** em todas as rotas.
7. **Teste que percorre todas as rotas `/admin/*`:** anônimo, dono, gerente, vendedor e comprador não passam; administrador sem 2FA não passa.
8. **Separação:** layout próprio em `/admin`, sem a moldura do cliente e sem organização ativa. Mesmo domínio e mesma publicação.
9. **LGPD:** a política de privacidade passa a citar o registro de atividade e o suporte, antes de a instrumentação ir ao ar. Prazos: baldes de requisições 180 dias, atividade diária 13 meses, registro administrativo 2 anos. Excluir a conta apaga a atividade.

## 5. Banco e backend

Migrations só aditivas (DEPLOYMENT, "Migrations e rollback").

| Tabela ou coluna | Conteúdo |
|---|---|
| `sessions.mfa_verified_at` | quando o segundo fator foi confirmado |
| `users.last_seen_at` | último acesso, atualizado no máximo uma vez por hora |
| `user_activity_days` | pessoa, loja, dia |
| `subscription_events` | loja, plano e situação antes e depois, autor, momento |
| `api_metrics` | hora, método, padrão da rota, classe do status, contagem, soma e faixas de duração |
| `platform_entries` | lançamentos do caixa da Ordely |
| `admin_access_log` | autor, ação, alvo, antes e depois |
| `support_tickets`, `support_messages` (etapa 4) | loja, autor, assunto, situação, prioridade, primeira resposta, resolução |

Rotas, todas sob `/api/v1/admin/`: `session`, `overview`, `organizations`, `organizations/:id`, `organizations/:id/contacts`, `users`, `technical`, `audit`, `finance`, `finance/entries`, `subscriptions`. Contratos em `packages/contracts/src/admin.ts`.

- Os percentis de latência são aproximados, tirados das faixas de duração.
- Os agregados são calculados na consulta; o total do caixa fica em `platform_entries`. Não entra cron, fila, Redis nem serviço novo; o descarte dos dados vencidos segue o de `request_limits`.
- **A confirmar na etapa 1:** gravar a métrica depois de enviar a resposta numa função da Vercel pode perder amostras. Medir; se perder, gravar antes de responder e medir o custo.

## 6. Estrutura da interface

Menu: **Visão geral · Lojas · Usuários · Financeiro · Testes grátis · Cancelamentos · Assinaturas · Técnico · Auditoria.** Segue o [DESIGN.md](DESIGN.md): uma folha dividida por filetes, ponto e rótulo para situação, ícones só no menu.

| Tela | Responde |
|---|---|
| Visão geral | lojas e pessoas ativas, pedidos, total vendido somado, erros, gráfico por dia com o período anterior, o que pede atenção, quem mais usa, ativação |
| Lojas e ficha | busca, filtro por uso, ordenação; assinatura, pedidos por semana, pessoas, histórico, mudança de plano |
| Usuários | cadastro, último acesso, e-mail verificado, como entra, em que loja |
| Financeiro | lucro do mês e dos 12 meses, pelo que quem administra lança; não há valor estimado |
| Testes grátis | quem está em teste, quanto falta, chance de assinar, contato |
| Cancelamentos | canceladas, atrasadas, paradas ou usando menos, com contato |
| Assinaturas | lojas por situação e plano, quem passa do limite do plano |
| Planos | preço, pessoas, pedidos por mês, recursos e prazos; revisão antes de salvar e histórico das mudanças |
| Técnico | requisições, tempo de resposta (aproximado por faixas), erros por rota, tamanho do banco |
| Auditoria | o que foi consultado, mudado, lançado e quem foi contatado |

Regras do console, em `apps/web/src/features/admin/signals.ts`:

- **Loja parada:** sem pedido novo há 14 dias. **Em queda:** metade ou menos dos pedidos do período anterior de 30 dias, quando este teve ao menos 10.
- **Chance do teste:** um ponto por sinal (acesso nos últimos 7 dias, 10 pedidos, lista de compras, mais de uma pessoa); 3 ou 4 é alta, 2 é média. É uma regra, não uma previsão.
- **Contato:** o console abre o e-mail ou o WhatsApp de quem administra com a mensagem pronta; nada é enviado pelo servidor. O telefone é o que a loja cadastrou. Cada contato aberto fica no registro.

Ainda não existe: pedido de cancelamento feito pela própria loja e visita à tela de cancelar (dependem da cobrança), histórico de disponibilidade e exceções (estão no Sentry e na Vercel). As listas vêm inteiras da API, até 2.000 linhas, e são paginadas no navegador.

## 7. Etapas

Cada etapa termina com testes, documentos atualizados, app em `localhost` para o dono testar e commit só depois da aprovação.

| Etapa | Entrega | Situação |
|---|---|---|
| 0. Fundação segura | 2FA obrigatório, registro de acesso, layout `/admin` separado | feita |
| 1. Instrumentação | último acesso, atividade diária, histórico de assinatura, requisições; política de privacidade | feita |
| 2. Console | as telas da §6 | feita |
| 3. Planos | editar preço, limites, benefícios e prazos, com revisão e histórico. Sem cobrança, não há o que decidir sobre quem já paga: isso volta junto com o provedor | feita (`plan_settings`) |
| 4. Suporte | pedido de ajuda no app, fila e atendimento no console | a fazer |
| 5. Revisão final | modelo de ameaças, varredura, revisão visual, teste de navegador | a fazer |

### Revisão de segurança (07/12/2026)

Código do console conferido contra o OWASP API Security Top 10. Nenhum achado crítico ou alto.

**Conferido:** toda rota atrás do mesmo guard (`404` para quem não é da lista, `403` sem o segundo fator das últimas 12 horas), com teste rota a rota; entrada pelo Google ou por aparelho confiável não conta como segundo fator; o código do autenticador tem limite de 3 tentativas em 10 segundos e trava de 15 minutos após 10 erros; escrita só a partir da origem do web; consultas SQL parametrizadas; respostas sem senha, token ou dado comercial por loja; registro de acesso sem alteração nem exclusão, por trigger.

**Corrigido:** o descarte de requisições e atividade antigas só acontecia quando alguém abria a visão geral; agora roda também com o tráfego. O catálogo de planos recusa recurso repetido.

**Aceito, para rever quando houver mais gente administrando:**

- Quem tem a senha de um administrador **sem** o 2FA ativado pode ativá-lo no próprio aparelho. Ativar logo após publicar.
- A soma vendida aparece com 3 ou mais lojas, mas comparar períodos diferentes, ou ter uma loja muito maior que as outras, permite estimar o valor de uma delas.
- Tentativas recusadas não entram no registro de acesso; aparecem só como erros 4xx na tela Técnico.
- Mudar plano para todas as lojas não pede o código de novo.
- O nome do dono da loja entra na mensagem sugerida; ler antes de enviar.

## 8. Decisões do dono

| # | Decisão | Recomendação |
|---|---|---|
| D1 | Exigir 2FA e login com senha para administrar | Sim |
| D2 | Manter a regra de não ver dados comerciais das lojas | Sim, só contagens |
| D3 | Como nascem os tickets | Formulário dentro do app, com resposta por e-mail; o administrador também registra o que chegar por fora |
| D4 | Papéis internos diferentes (só leitura, suporte) | Depois, quando houver mais de uma pessoa operando |
| D5 | Publicar este documento, que descreve lacunas de segurança, num repositório público | Só depois da etapa 0 |

## Conta sem loja

(07/12/2026) Quem administra não precisa ter loja: o console não pede organização, e a tela "Sua organização" mostra a essas contas o link "Voltar para o console".
