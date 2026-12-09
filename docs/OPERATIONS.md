# Ordely — Operação

Publicação em [DEPLOYMENT.md](DEPLOYMENT.md); decisões em [ARCHITECTURE.md §10](ARCHITECTURE.md#10-infraestrutura-operação-e-segurança).

## Acompanhar o serviço

- **Está no ar?** `GET /api/v1/health` responde `200` com `"database":"up"`; sem banco, `503`.
- **Erros:** Vercel → projeto `ordely-app` → **Logs**, filtrando por nível. O `requestId` mostrado numa resposta de erro identifica a requisição.
- **Erros no Sentry** (04/12/2026): o código está pronto e fica desligado até haver DSN. Só erros, sem desempenho: a API vai num arquivo único, e a medição automática do Sentry não funciona assim.
  - API: `SENTRY_DSN`. Cada erro 500 vai com o padrão da rota (`POST /orders/:orderId/payments`) e o `requestId`, sem cabeçalhos, corpo nem IP.
  - Página: `NEXT_PUBLIC_SENTRY_DSN`. Erros não tratados no navegador, com o caminho sem ids nem query e sem dados de quem usa. O SDK só é baixado com o DSN, e só então a origem do Sentry entra no `connect-src`.
  - **Conta (04/12/2026):** plano gratuito, organização `ordely` (região US), projetos `ordely-api` e `ordely-web`. Os DSN ficam em cada projeto, em Settings, Client Keys; um DSN não é segredo. Um erro de teste da API chegou (ORDELY-API-1).
  - **Ligado em produção (04/12/2026):** o DSN de `ordely-api` está em `SENTRY_DSN` e o de `ordely-web` em `NEXT_PUBLIC_SENTRY_DSN`, nas variáveis da Vercel (Production, tipo Config). Um erro de teste da página em produção chegou sem usuário nem IP (ORDELY-WEB-1). Trocar o DSN só vale depois de um Redeploy.
  - Nos dois SDKs, `dataCollection` desliga usuário, cookies, cabeçalhos, corpos, query, variáveis locais e dados de banco: no SDK 11, sem ele, tudo isso é coletado.
  - Alternativa gratuita compatível: GlitchTip aceita o mesmo SDK; trocar é só mudar os DSN.
- **Disponibilidade** (05/12/2026): o workflow [`uptime.yml`](../.github/workflows/uptime.yml) confere a cada 15 minutos `/api/v1/health` (com o banco) e a página de entrada, com três tentativas. Se falhar, o GitHub manda e-mail a quem fez o último commit do agendamento. Para outro endereço, definir a variável de repositório `PRODUCTION_URL`. Conferir em GitHub, Settings, Notifications, que "Actions: failed workflows only" está ligado. O GitHub desliga agendamentos de repositório sem commits por 60 dias: um commit reativa.
- **Alertas do Sentry:** em Monitors → Alerts, `ordely-api` e `ordely-web` mandam e-mail quando surge um problema novo ou quando o Sentry marca um problema como de alta prioridade (plano gratuito). Latência e taxa de erro ficam para quando houver plano pago. No plano gratuito, os logs da Vercel ficam por pouco tempo.

## Administração da plataforma

- Defina `PLATFORM_ADMIN_EMAILS` (e-mails separados por vírgula) nas variáveis da Vercel e refaça o deploy. Só essas contas veem `/admin`, onde se muda plano e situação de cada loja; para as demais a rota não existe (`404`).
- (07/12/2026) Administrar exige a verificação em duas etapas: ligar na própria tela `/admin` e, depois, entrar com e-mail, senha e código (o Google não vale). A confirmação dura 12 horas. **Ligue logo depois de publicar:** enquanto a verificação de um administrador estiver desligada, quem tiver a senha dele pode ligá-la no próprio celular.
- O registro do que foi visto e mudado fica na tabela `admin_access_log`.

## Backup e restauração

**Requisito:** cópia diária com 7 dias de retenção, no mínimo, e restauração testada.

**[DECIDIDO]** (01/12/2026) **Nada será pago por enquanto**, então o plano pago do Neon fica de fora. O plano gratuito guarda só **6 horas** de histórico: cobre um erro recente, mas não um problema percebido no dia seguinte nem uma falha do provedor. A cópia é própria e gratuita:

- **Cópia diária automática** ([`backup.yml`](../.github/workflows/backup.yml)): todo dia às 03:17, no horário de Brasília, o GitHub roda o `pg_dump`, cifra o arquivo com a **chave pública** do dono (age) e o guarda como um _release_ num **repositório privado**: este repositório é público, e a cópia tem dados pessoais de clientes. Ficam as 30 mais recentes. Sem a chave privada, que só o dono tem, ninguém abre o arquivo, nem o GitHub.
- **Ensaio automático**, a cada push, na CI ([`rehearsal.sh`](../scripts/backup/rehearsal.sh)): copia um banco de teste com uma chave descartável, restaura num banco novo e roda o `db:check`. Se a cópia ou a restauração quebrarem, a CI fica vermelha antes de a cópia real falhar.
- **Sem a configuração abaixo, a cópia diária falha de propósito**, e o GitHub avisa por e-mail: uma cópia que não roda não pode passar em silêncio.

O plano pago do Neon (janela de 7 dias, cobrada pelo histórico de mudanças: US$ 0,20 por GB ao mês na Launch, em consulta de 01/12/2026, em [neon.com/docs/introduction/plans](https://neon.com/docs/introduction/plans)) fica para quando houver receita.

### Configuração (uma vez, a cargo do dono)

1. **A chave.** Baixe o `age` para macOS em [github.com/FiloSottile/age/releases](https://github.com/FiloSottile/age/releases), descompacte e rode `./age-keygen -pq=false -o ordely-backup.key` (a partir do age 1.4, sem `-pq=false` sai uma chave pós-quântica `age1pq1…`, que o age 1.1 instalado na CI não lê). Ele mostra `Public key: age1…`: é a chave pública, que pode ser copiada. O arquivo `ordely-backup.key` é a **chave privada**: guarde-o em **dois lugares seguros** (gerenciador de senhas e outro dispositivo) e nunca o coloque no GitHub nem o envie a ninguém. **Sem ele, nenhuma cópia abre.**
2. **O repositório das cópias.** No GitHub, crie um repositório **privado**, por exemplo `ordely-backups`, marcando "Add a README" (o GitHub recusa _release_ em repositório sem nenhum commit: `Repository is empty`).
3. **O token.** Em GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens, gere um token com acesso **somente a esse repositório** e a permissão **Contents: Read and write**. Anote a validade: ao vencer, a cópia para de rodar até ele ser renovado.
4. **Um usuário só de leitura no banco** (recomendado). No SQL Editor do Neon: `CREATE ROLE ordely_backup WITH LOGIN PASSWORD '<uma senha longa>'; GRANT pg_read_all_data TO ordely_backup;`. Copie o endereço de conexão **direto** (sem _pooler_) desse usuário. Usar o endereço do dono do banco também funciona, mas dá poder de escrita a quem não precisa.
5. **Os segredos.** No repositório do projeto, em Settings → Secrets and variables → Actions, crie quatro _repository secrets_:
   - `BACKUP_DATABASE_URL`: o endereço do passo 4;
   - `BACKUP_AGE_RECIPIENT`: a chave pública `age1…` do passo 1;
   - `BACKUP_REPO`: `dono/nome` do repositório do passo 2;
   - `BACKUP_REPO_TOKEN`: o token do passo 3.
6. **A primeira cópia.** Em Actions → Backup → Run workflow. Ao terminar, o repositório privado ganha um _release_ `backup-AAAAMMDD-HHMM` com um arquivo `.dump.age`.

### Restaurar uma cópia

Precisa de `age` e `pg_restore` (cliente do Postgres 17 ou mais novo) no computador.

1. Baixe o arquivo `.dump.age` do _release_ no repositório privado.
2. Crie um banco **vazio** de destino: nunca restaure sobre o banco em uso. No Neon, `CREATE DATABASE ordely_restauracao;` no SQL Editor, e copie o endereço de conexão desse banco.
3. `scripts/backup/restore.sh <arquivo>.dump.age <chave privada> <endereço do destino>`.
4. `DATABASE_URL=<endereço do destino> pnpm --filter @ordely/api db:check`. Ele confere as migrations, mostra as contagens e até quando vão os dados, e compara cada contador com a soma dos registros. Sai com erro se algo não bater.
5. Abra um pedido conhecido num app apontado para o banco restaurado.
6. Apague o banco de teste.

### Registro dos ensaios

O ensaio automático da CI prova que a cópia e a restauração funcionam. O **ensaio real**, com a cópia de produção e a chave do dono, vale como o teste de restauração do requisito: o primeiro antes dos primeiros clientes e depois a cada trimestre.

| Data | Como | Duração | Resultado |
| ---- | ---- | ------- | --------- |
| —    | ensaio real ainda não feito | — | — |

## Avisos de cobrança

O e-mail que avisa o Proprietário da primeira cobrança, três dias antes do fim do teste (PRODUCT §6.12), sai de um agendamento diário do GitHub, às 09:00 de Brasília ([`trial-notices.yml`](../.github/workflows/trial-notices.yml)). A API não tem agendador próprio. **Está desligado**: só ligue junto com a cobrança de verdade, porque o e-mail promete uma cobrança. A API também se recusa a enviar enquanto `billingActive` for falso (`apps/api/src/modules/plans/billing.ts`).

Para ligar, quando a cobrança existir:

1. Gere um segredo longo (32 caracteres ou mais), por exemplo com `openssl rand -base64 36`.
2. Na Vercel, crie a variável `CRON_SECRET` com esse valor e faça um novo deploy.
3. No GitHub, em Settings, Secrets and variables, Actions, crie o **segredo** `CRON_SECRET` com o mesmo valor.
4. No mesmo lugar, na aba Variables, crie `BILLING_ENABLED` com o valor `true`.
5. Em Actions, rode "Avisos de cobrança" uma vez pelo botão "Run workflow" e confira que termina verde.

- Sem `CRON_SECRET` na Vercel, a rota `POST /api/v1/billing/trial-notices` responde `404`. Com o segredo errado, `401`.
- Ligado no GitHub e sem o segredo, a execução **falha de propósito** e o GitHub avisa por e-mail.
- Se nenhum Proprietário de uma loja recebe o e-mail, a execução termina vermelha e a próxima rodada tenta de novo. Cada teste recebe um aviso só.
- Enquanto o e-mail da plataforma não tiver domínio remetente (T5), o provedor só entrega para o dono da conta dele: os avisos não chegam aos clientes. Resolva o domínio **antes** de ligar a cobrança.

## Trocar as chaves

Há dois segredos, com papéis separados (05/12/2026):

- `AUTH_SECRET` assina as sessões e o `state` do Mercado Pago. Trocar desconecta todo mundo, e nada mais se perde.
- `DATA_ENCRYPTION_KEYS` cifra o que fica guardado: a senha de app do Gmail de cada loja, os tokens do Mercado Pago e o código dos links de pagamento. É uma lista `id:segredo` separada por vírgula. A primeira cifra o que é gravado agora; as outras só abrem o que foi gravado com elas. Cada valor guarda o id da chave que o cifrou (`k1.<dados>`). Valor sem id foi cifrado pelo `AUTH_SECRET`, antes desta lista existir, e continua abrindo com ele.

Para trocar a chave de dados (por rotina ou suspeita de vazamento):

1. Gerar a nova: `openssl rand -base64 32`.
2. Na Vercel, pôr a nova **na frente** da antiga: `DATA_ENCRYPTION_KEYS=k2:<nova>,k1:<antiga>`. Fazer o Redeploy.
3. Rodar `node --env-file=<variáveis de produção> scripts/rotate-encryption-key.mjs` em `apps/api`, depois de `pnpm --filter @ordely/api build`. Ele abre cada valor com a chave dele e cifra de novo com a primeira, numa transação só, e mostra quantos trocou por tabela. Pode rodar de novo sem efeito.
4. Só então tirar a antiga: `DATA_ENCRYPTION_KEYS=k2:<nova>`, e Redeploy.

A primeira vez é igual: `DATA_ENCRYPTION_KEYS=k1:<nova>` e o passo 3 passa tudo o que o `AUTH_SECRET` cifrou para a chave nova. Depois disso, trocar o `AUTH_SECRET` não afeta os dados guardados.

## Teste de carga

[`scripts/load/load.mjs`](../scripts/load/load.mjs) simula várias pessoas usando a loja ao mesmo tempo e confere os tempos e os erros. Sem dependências: precisa só do Node 22 ou mais novo. Rode perto do lançamento, **no domínio definitivo**, e de novo antes de qualquer mudança grande de infraestrutura (banco, hospedagem). Os testes de desempenho da CI medem uma requisição por vez; este mede a concorrência, o limitador de requisições, o banco e a Vercel juntos.

**Cuidados**
- **Use uma loja só para o teste**, com uma conta própria (e-mail confirmado, sem segundo fator). `seed` e `run --writes` gravam clientes, produtos e pedidos. Nunca aponte para a loja de um cliente.
- Loja gratuita (sem plano) não tem limite de pedidos. Numa loja com plano, o `seed` esbarra no limite mensal (`402`).
- **Não há como apagar pedidos pela API.** Ao terminar, descarte a loja inteira com o script de exclusão (seção "Pedidos de titulares (LGPD)").
- Rode fora do horário de uso dos clientes e com o painel do Neon e da Vercel abertos para ver o consumo.
- Sem `--yes`, o roteiro só mostra o alvo e a conta e para.

**Como rodar** (PowerShell, na raiz do repositório)

```powershell
$env:LOAD_BASE_URL = "https://<domínio definitivo>"
$env:LOAD_EMAIL = "<conta de teste>"
$env:LOAD_PASSWORD = "<senha da conta de teste>"
$env:LOAD_ORGANIZATION_ID = "<id da loja de teste>"
node scripts/load/load.mjs seed --yes --customers 500 --products 200 --orders 10000
node scripts/load/load.mjs run --yes --vus 20 --duration 300 --ramp 30
node scripts/load/load.mjs run --yes --writes --vus 10 --duration 120
```

- `seed` cria os dados pela própria API, o que também exercita a escrita. Acompanhe o andamento: 10 mil pedidos levam tempo, e o limite de tentativas de login (uma entrada por execução) não atrapalha.
- `run` sorteia telas de leitura, com o peso de cada uma, e opcionalmente a página pública de um link de pagamento (`LOAD_PAYMENT_LINK_TOKEN`). `--writes` acrescenta a criação de pedidos.
- Opções úteis: `--vus` (pessoas ao mesmo tempo), `--duration` e `--ramp` (segundos), `--p95-ms` (limite, padrão 800) e `--max-error-percent` (padrão 1).

**Como ler o resultado**
- Sai com código `1` (REPROVADO) se algum cenário passar do p95 combinado ou se mais de 1% das requisições falharem (erro de rede ou `5xx`).
- Os tempos são medidos **de fora**, com a rede de quem roda o teste. A meta do produto, **p95 abaixo de 300 ms no servidor** (PRODUCT §9), se confere nas métricas do console da plataforma, que medem só o servidor. O limite de 800 ms do roteiro é uma margem para a rede, uma escolha do desenvolvimento: ajuste com `--p95-ms`.
- `429` (limitadas) aparecem à parte e não contam como erro: o limitador barrando muitas requisições do mesmo endereço (a página pública do link, por exemplo, aceita 300 por minuto por IP) é o esperado quando todo o teste sai de uma máquina só.
- Cenário com poucas requisições tem p95 sem valor. Aumente a duração.

**Nunca rode o `seed` nem o `run --writes` contra o banco embutido local** ([DEPLOYMENT](DEPLOYMENT.md), "Banco local"): ele não separa bancos pelo nome, e a carga cai nos dados de desenvolvimento. Use um Postgres descartável.

**Validado em 09/12/2026** só contra uma API local com o banco embutido (4 pessoas, 15 s): prova que o roteiro funciona, aprova, reprova e grava, mas **não mede desempenho**. A primeira medição de verdade ainda não foi feita.

## Pedidos de titulares (LGPD)

O que a própria tela já resolve, sem passar por aqui (05/12/2026):

- **Cliente de uma loja** pede a exclusão: a loja usa "Apagar dados pessoais" na ficha do cliente (PRODUCT §6.2).
- **Pessoa com conta** quer sair: Conta, "Excluir minha conta". Um link vai ao e-mail e só ele apaga, aberto com a pessoa logada, em até 1 hora. Nome, e-mail, senha, sessões e vínculos com as lojas saem; os registros das lojas ficam, e cada loja guarda no histórico que a pessoa saiu, sem nome nem e-mail. Quem é o único Proprietário de uma loja passa o perfil a outra pessoa ou pede a exclusão da loja antes.

A exclusão de uma **organização inteira** segue manual, pelo script abaixo, dentro dos 30 dias prometidos na política de privacidade.

Confirmar a identidade de quem pede (o Proprietário da organização) antes de qualquer passo. Rodar de `apps/api`, com `DATABASE_URL_UNPOOLED` de produção no ambiente, sem gravar a conexão em arquivo:

```bash
node scripts/organization-data.mjs export <id-da-organização> > dados.json
node scripts/organization-data.mjs delete <id-da-organização> "<nome exato da organização>"
```

- A exportação traz tudo o que é da organização, com nome e e-mail dos membros, sem senhas, sessões ou segredos. Entregar por canal seguro e apagar o arquivo depois.
- A exclusão **não tem volta**. Exige o nome exato, apaga também o histórico de auditoria da organização e mantém as contas das pessoas. Exportar antes.

## Checklist de segurança

| Item | Situação (28/11/2026) |
|---|---|
| Validação de toda entrada, com tamanhos máximos | ✔ schemas Zod compartilhados |
| Senhas com hash forte | ✔ Better Auth (scrypt) |
| Cookies `httpOnly`, `Secure`, `SameSite`; origem conferida nas escritas | ✔ testes de integração |
| Cabeçalhos de segurança no web e na API | ✔ CSP, HSTS, `nosniff`, sem cache na API |
| Limite de tentativas | ✔ por IP na entrada, no link de pagamento e na prévia de convite; por pessoa na exportação. Falta conferir no ar a partir de uma segunda rede |
| Isolamento entre organizações | ✔ suíte que percorre todas as rotas |
| Segredos fora do repositório | ✔ variáveis do provedor |
| Auditoria das operações críticas | ✔ somente inserção |
| Dependências | ✔ `pnpm audit` na CI e Dependabot |
| Logs sem cabeçalhos, tokens ou IP | ✔ inclusive o token do link de pagamento no caminho (`redact.ts`) |
| Exportação e exclusão (LGPD) | ✔ script acima, testado |
| Backup diário e restauração testada | **✘ pendente, severidade alta**: scripts e CI prontos; falta o dono configurar os segredos e fazer o primeiro ensaio real |
| Proteção da `main` contra merge com a CI vermelha | ✘ pendente (configuração no GitHub) |
| Publicação só depois da CI verde | ✔ job `deploy` da CI pelo Deploy Hook; publicação automática da `main` desligada (DEPLOYMENT, "Publicar só com a CI verde") |
| Verificação em duas etapas para quem usa o Ordely | ✔ opcional, em Minha conta (aplicativo autenticador e códigos de reserva). Torná-la obrigatória para Proprietários é decisão do dono |
| Autenticação em dois fatores nas contas de operação (Vercel, GitHub, Neon e a conta Gmail que envia os e-mails) | ✘ pendente, a cargo do dono |

`script-src` só aceita scripts com o nonce de cada página (gerado em `apps/web/src/proxy.ts`), então as páginas são geradas no servidor a cada pedido. `'unsafe-inline'` ficou só em `style-src`, que não executa código.
