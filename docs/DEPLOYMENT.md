# Ordely — Deploy

Arquitetura e operação em [ARCHITECTURE.md §10](ARCHITECTURE.md#10-infraestrutura-operação-e-segurança).

## Etapas

| Etapa | Web | API | Banco | Custo |
|---|---|---|---|---|
| Protótipo (publicado) | Vercel Hobby | não usa | não usa | zero |
| **Agora: E2 (publicada)** | Vercel Hobby | Vercel Hobby | Neon (plano gratuito) | zero enquanto o uso não for comercial |
| Com clientes reais | Vercel Pro | Vercel Pro | Neon | a partir de US$ 20 por membro ao mês, mais o banco se exceder o gratuito |

**Atenção: o plano Hobby da Vercel é só para uso não comercial.** A Ordely é um produto comercial. Antes de qualquer cliente ou usuário real, passar para o Pro ou trocar de provedor. Não há confirmação oficial de que testar um protótipo próprio se enquadre como não comercial: conferir os [termos](https://vercel.com/legal/terms).

Preços e limites consultados em 28/11/2026; confirmar nas páginas oficiais.

## Publicar o protótipo na Vercel

**Estado:** o protótipo sai junto com o app, em <https://ordely-app.vercel.app/prototipo>. O projeto `ordely-sales-management`, que o publicou sozinho de 28/11/2026 até ganhar o app, foi apagado em 05/12/2026.

Verificado como visitante sem login: telas em celular e desktop, criação de um pedido, ícones e imagem de compartilhamento. As páginas estáticas saem da borda em São Paulo, e as funções rodam na mesma região (`regions: ["gru1"]`; o padrão seria Washington). O banco, na E2, deve ficar junto.

1. Enviar a `main` para o GitHub.
2. Na Vercel, entrar com a conta do GitHub e escolher **Add New → Project**, importando o repositório.
3. Antes de confirmar:
   - **Root Directory:** `apps/web`;
   - manter ativa a opção de incluir arquivos fora do diretório raiz (os pacotes de `packages/` são necessários);
   - **Environment Variables:** `ENABLE_EXPERIMENTAL_COREPACK` = `1`, para usar a versão do pnpm declarada no `package.json`.
4. Fazer o deploy e abrir `https://<projeto>.vercel.app/prototipo`.

O endereço é público. O protótipo tem apenas dados fictícios e pede aos buscadores que não o indexem. Cada push na `main` publica uma nova versão.

Sem `API_URL`, o web publicado não encaminha `/api` para lugar nenhum. `APP_URL` é opcional: na Vercel, o endereço de produção é detectado.

## Login com Google

Opcional em desenvolvimento: sem as credenciais, o botão não aparece.

1. No [Google Cloud Console](https://console.cloud.google.com/), criar um projeto e configurar a **tela de consentimento OAuth** (tipo externo; escopos de e-mail e perfil).
2. Em **Credenciais → Criar credenciais → ID do cliente OAuth**, tipo **Aplicativo da Web**.
3. Em **URIs de redirecionamento autorizados**, cadastrar o endereço do web seguido de `/api/v1/auth/callback/google`:
   - local: `http://localhost:3000/api/v1/auth/callback/google`
   - publicado: `https://ordely-app.vercel.app/api/v1/auth/callback/google`
4. Colocar `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env` local (e, depois, nas variáveis da Vercel). Nunca no repositório.

Enquanto a tela de consentimento estiver em modo de teste, só os e-mails cadastrados como testadores conseguem entrar.

### Estado em produção (03/12/2026): publicado

**[DECIDIDO]** App publicado no Google, sem usuários de teste. Login com Google funcionando em `https://ordely-app.vercel.app` desde 03/12/2026.

- Conta Google do Ordely (`ordelysales@gmail.com`) com verificação em duas etapas; projeto `Ordely` (id `lithe-joy-516620-n5`) no Google Cloud.
- Google Auth Platform: público **Externo**, status **Em produção**. Escopos só de e-mail, perfil e openid, por isso sem verificação do Google.
- **Branding:** nome `Ordely`; e-mail de suporte `ordelysales@gmail.com`; página inicial, política (`/privacidade`) e termos (`/termos`) em `https://ordely-app.vercel.app`; domínio autorizado `ordely-app.vercel.app`. Sem logo: enviar um exigiria a verificação do Google.
- Páginas públicas `/privacidade` e `/termos` (`apps/web/src/app/`), abertas sem login, com link no rodapé das telas de entrada. O texto é o de [legal/](legal/).
- **Cliente OAuth** `Ordely produção` (Aplicativo da Web, ID `993925610694-h1rh…`), com a URI de redirecionamento `https://ordely-app.vercel.app/api/v1/auth/callback/google`. A chave secreta fica fora do repositório.
- **Vercel**, projeto `ordely-app`, ambiente Production: `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, ambos sensíveis. Mudar uma variável só vale depois de um **Redeploy**, e a Vercel pede um código por e-mail para confirmar essas ações.
- Conferido em 03/12/2026: `/api/v1/auth-options` responde `{"google":true}`, o botão "Continuar com o Google" aparece em `/entrar` e a entrada pelo Google chega ao painel.

## E-mails em desenvolvimento

Não há provedor: a API escreve no log cada mensagem, com o link de confirmação, de convite ou de nova senha.

## Publicar web e API juntos

**Estado: publicado em 28/11/2026** em <https://ordely-app.vercel.app>, projeto `ordely-app`, com a configuração de [`vercel.json`](../vercel.json) e o banco Neon `ordely-db` em São Paulo. Cada push na `main` publica uma nova versão. O projeto antigo, só com o protótipo, continua no ar e nele as telas de conta apresentam erro.

E-mail pelo Resend, sem domínio verificado (entrega confirmada em 28/11/2026): **só quem tem o e-mail da conta do Resend consegue se cadastrar**. O login com Google está publicado: ver "Estado em produção" em "Login com Google".

Web e API vão no **mesmo projeto**, com o recurso [Services](https://vercel.com/docs/services) da Vercel (em **beta**). Motivo: a API recebe o pedido direto da borda, com o IP real do visitante, de que depende o limite de tentativas. Em dois projetos, a Vercel sobrescreveria `x-forwarded-for` com o IP do intermediário. Há um domínio só, sem `API_URL` nem CORS.

A API é compilada pelo `tsc` e depois reunida com as dependências num único arquivo, `apps/api/bundle/main.js` (`pnpm --filter @ordely/api run bundle`), que é o que a Vercel publica (`outputDirectory` do serviço). Sem isso, o construtor da Vercel move a saída do `tsc` para fora de `apps/api` e a função não encontra o `node_modules` do monorepo. A CI sobe esse arquivo isolado para conferir. O [`apps/api/server.js`](../apps/api/server.js) só existe para a Vercel reconhecer o Nest. Em produção, o build aplica as migrations (`pnpm --filter @ordely/api run release`); em prévias, não.

### Passos

1. Enviar a `main` para o GitHub.
2. Na Vercel, **Add New → Project**, importar o repositório num **projeto novo**, com Root Directory na raiz e o preset **Services**. O projeto atual do protótipo continua como está até o novo funcionar.
3. Em **Storage**, criar o banco **Neon** na região de **São Paulo** (`sa-east-1`) e conectá-lo ao projeto. Ele cria `DATABASE_URL` (com agrupador) e `DATABASE_URL_UNPOOLED`.
4. Variáveis do projeto (marcar como sensíveis):

| Variável | Valor |
|---|---|
| `AUTH_SECRET` | `openssl rand -base64 32`, exclusivo de produção |
| `DATA_ENCRYPTION_KEYS` | `k1:` seguido de `openssl rand -base64 32`, exclusivo de produção. Cifra senhas de app, tokens de provedor e códigos dos links; sem ela, o `AUTH_SECRET` cifra tudo, como antes. Depois de definir, rodar a troca descrita em OPERATIONS, "Trocar as chaves" |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | ver "E-mails em produção" |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | ver "Login com Google" |
| `APP_URL` | só com domínio próprio; sem ele, usa o endereço de produção da Vercel |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | opcionais: erros da API e da página no Sentry (ver OPERATIONS) |
| `MERCADOPAGO_CLIENT_ID`, `MERCADOPAGO_CLIENT_SECRET` | opcionais, as duas juntas: link de pagamento pelo Mercado Pago (ver "Link de pagamento") |
| `CRON_SECRET` | opcional, 32 caracteres ou mais: autentica o agendamento diário dos avisos de cobrança; sem ele a rota responde `404` (ver OPERATIONS, "Avisos de cobrança") |

5. Fazer o deploy.

### Conferências depois do primeiro deploy

- `/api/v1/health` responde `{"status":"ok","database":"up"}`. ✔ 28/11/2026
- **Limite de tentativas:** seis entradas seguidas, cada uma com um `X-Forwarded-For` inventado diferente, devem ser barradas na sexta (prova que o valor do cliente é ignorado), e outro aparelho, em outra rede, continua conseguindo entrar (prova que o contador não é um só). Primeira parte ✔ 28/11/2026; falta testar de outra rede.
- O log da API não mostra o aviso "could not determine a client IP". ✔ 28/11/2026
- Cadastro, convite e Google funcionando; cookie com `Secure`. Cadastro ✔ 28/11/2026; Google ✔ 03/12/2026; faltam convite e a inspeção do cookie.

### E-mails em produção

**[DECIDIDO]** (29/11/2026) Sem domínio próprio: os e-mails saem por uma conta **Gmail**.

1. Usar de preferência uma conta Gmail só para o sistema.
2. Na conta Google, ativar a verificação em duas etapas.
3. Em [Senhas de app](https://myaccount.google.com/apppasswords), criar uma com o nome "Ordely".
4. Na Vercel, definir `GMAIL_USER` (o endereço) e `GMAIL_APP_PASSWORD` (as 16 letras), marcadas como sensíveis, e fazer um novo deploy.

- Com as duas, o Gmail tem prioridade sobre o Resend (`RESEND_API_KEY` e `EMAIL_FROM`), que exige domínio e pode ser removido depois.
- O Google limita o envio de uma conta Gmail comum a algumas centenas de mensagens por dia. Suficiente para os primeiros clientes; um provedor com domínio passa a valer a pena depois.
- Sem nenhum provedor, nada é enviado. Atenção: o cadastro **parece** funcionar, mas a confirmação nunca chega; o erro aparece só no log da API.
- Cada loja pode ainda conectar o **próprio Gmail** (Configurações → Loja), usado nos convites dela.

## Publicar só com a CI verde

(05/12/2026) Antes, a Vercel publicava cada push na `main` sozinha, em paralelo com a CI: um commit com teste vermelho chegava à produção, e a migration dele rodava (`release`, no build da API). (05/12/2026, ligado) A CI tem o job `deploy`, que publica só depois do `verify` verde, pelo Deploy Hook `ci-verde` da Vercel (projeto `ordely-app`), e a Vercel não publica mais a `main` sozinha. O que foi feito, nesta ordem (para refazer, se precisar):

1. Na Vercel, projeto `ordely-app`, Settings → Git → Deploy Hooks: criar um gancho para a branch `main` e copiar o endereço.
2. No GitHub, Settings → Secrets and variables → Actions: criar o segredo `VERCEL_DEPLOY_HOOK_URL` com o endereço, e a variável `DEPLOY_FROM_CI` com `true`.
3. Num commit, desligar a publicação automática da `main` em `vercel.json`, acrescentando `"git": { "deploymentEnabled": { "main": false } }` no topo. As prévias de outras branches continuam.
4. Conferir no próximo push: a CI termina, o job `deploy` chama o gancho e a Vercel publica.

Até o passo 3, as duas coisas publicam (a Vercel no push e a CI depois): é a mesma `main`, sem dano, só um build a mais. A migration continua no build da API (`release`), agora depois da CI verde. Se o `verify` falhar, nada é publicado; corrigir e fazer push de novo. O gancho publica a ponta da `main`: se outro push chegou antes da CI terminar, quem publica é a CI do commit novo.

## Migrations e rollback

(05/12/2026) O código volta atrás num clique (Vercel, Deployments, "Instant Rollback"); o banco não: migration só anda para a frente. Por isso toda migration precisa funcionar com o código de **antes** e o de **depois**, e uma mudança que quebraria isso é feita em duas publicações:

1. **Acrescentar.** Coluna nova anulável ou com valor padrão, tabela nova, índice (`CREATE INDEX CONCURRENTLY` em tabela grande fica num arquivo próprio). O código novo passa a gravar e ler o novo; o antigo ignora.
2. **Tirar ou apertar**, numa publicação seguinte, depois de a anterior estar no ar sem rollback: apagar coluna, renomear (é acrescentar a nova, copiar, trocar a leitura, e só então apagar a velha), `NOT NULL` ou `CHECK` que dados antigos não cumprem.

Nunca, numa publicação só: apagar ou renomear coluna que o código no ar lê, mudar o tipo de uma coluna em uso, apagar dados.

O cabeçalho de cada `migration.sql` diz em uma linha se ela só acrescenta. Uma migration que não só acrescenta diz qual publicação anterior a preparou.

**Rollback, passo a passo:**

1. Código com defeito e migration compatível (o caso normal): Instant Rollback na Vercel. O banco fica como está, e o código anterior funciona com ele.
2. Migration com defeito: **não** reverter à mão em produção. Publicar uma migration nova que corrige, pelo caminho normal. Se dados se perderam, restaurar a cópia num banco à parte (OPERATIONS, "Restaurar uma cópia") e copiar de volta só o que falta.
3. Anotar no OPERATIONS o que aconteceu, a hora e o que foi feito.

## Link de pagamento

- **Ton** não precisa de nada no servidor: a loja cola em cada pedido o link criado no app do Ton.
- **InfinitePay** não precisa de nada no servidor: cada loja informa a InfiniteTag e ativa o checkout integrado no app da InfinitePay.
- **Mercado Pago:** em https://www.mercadopago.com.br/developers/panel/app, criar uma aplicação (Checkout Pro, pagamentos on-line) com a conta da empresa. Em "Redirect URLs", pôr `<APP_URL>/api/v1/payment-providers/mercadopago/callback` (hoje, `https://ordely-app.vercel.app/api/v1/payment-providers/mercadopago/callback`). Copiar o Client ID e o Client Secret das credenciais de produção para `MERCADOPAGO_CLIENT_ID` e `MERCADOPAGO_CLIENT_SECRET` na Vercel, sensíveis, e fazer um Redeploy. Sem elas, a tela mostra o Mercado Pago como "em breve".
- Os avisos dos dois provedores chegam em `/api/v1/webhooks/...`, informados em cada cobrança: não há URL a cadastrar no painel deles.

## Antes dos primeiros clientes (E7)

Plano pago, backup com restauração testada e domínio próprio.

## Banco local

```bash
pnpm db:start     # Postgres embutido do Prisma, sem Docker (usar DATABASE_POOL_MAX=1)
pnpm db:migrate
pnpm db:stop
```

O banco embutido serve ao desenvolvimento. Testes que dependem de concorrência (locks de alocação, E5) precisam de um Postgres real: o do `docker-compose.yml` ou o da CI.

**Cuidado: o banco embutido não separa bancos pelo nome** (09/12/2026). `CREATE DATABASE outro` e uma conexão para `outro` caem nos mesmos dados do `template1`, que é o banco que o `.env` usa. Ele é o seu **único** banco de desenvolvimento, com a conta de demonstração (`DEMO_EMAIL`, `DEMO_PASSWORD`) e os dados dela. Por isso:

- **Nunca rode os testes de integração da API contra ele.** Cada suíte começa com `TRUNCATE users, organizations ... CASCADE` (`resetDatabase`) e apaga tudo. A CI e o `TEST_DATABASE_URL` só devem apontar para um Postgres real e descartável (o do `docker-compose.yml`, em `localhost:5432`).
- **Nem o `seed` nem o `run --writes` do teste de carga** ([OPERATIONS](OPERATIONS.md), "Teste de carga"): gravam dados na loja.
- Antes de qualquer comando que grave em massa, confira o alvo: `select count(*) from users`.
- Os dados de demonstração se recriam com `pnpm demo:seed` (`pnpm demo:seed -- --create-account` cria antes a conta e a loja). O script entra com `DEMO_EMAIL` e `DEMO_PASSWORD`, só fala com a API em localhost, só escreve na loja "Loja de demonstração" e não faz nada se ela já tem clientes, produtos ou pedidos. Ele nunca apaga: para recomeçar, apague a loja com `apps/api/scripts/organization-data.mjs delete`.
