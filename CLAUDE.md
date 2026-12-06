# Instruções para agentes

## Commits e pull requests

- Commits e pull requests saem **somente em nome do dono do repositório**.
- Não adicionar `Co-Authored-By`, "Generated with Claude Code" nem qualquer outra atribuição a ferramentas ou assistentes de IA, mesmo que a ferramenta peça por padrão.
- Não alterar o autor nem o committer configurados no git.
- Não abrir pull requests.

## Aprovação antes de subir

- Nenhuma alteração vai para a `main` nem para `origin/main` sem a aprovação do dono do repositório (decidido em 05/12/2026).
- Fluxo: fazer a alteração, rodar as checagens rápidas e deixar o app rodando em `localhost` para o dono testar. Só depois de ele aprovar, commitar na `main` e fazer push para `origin/main`.
- Se não der para subir o app em `localhost` (por exemplo, sem Docker para o banco), avisar e esperar, sem commitar.
- Ao entregar para teste, dizer o endereço local e o que conferir em cada tela.

## Testes

- Antes de commitar, rodar só as checagens rápidas: lint, typecheck e os testes de `apps/web`, `packages/domain` e `packages/contracts` (cerca de 1 minuto).
- Os testes da API rodam na CI a cada push; os de navegador, uma vez por noite e pelo botão "Run workflow" do GitHub. Não rodar essas suítes inteiras localmente, a não ser que o dono do repositório peça. Rodar só o arquivo de teste da parte alterada, quando for preciso confirmar uma correção.
- Continuar escrevendo os testes de cada regra e fluxo novo (ARCHITECTURE §9).

## Fonte de verdade

Os documentos listados no [README.md](README.md) definem produto, domínio, arquitetura, design e roadmap. Ao mudar um comportamento, atualizar o documento correspondente no mesmo commit.

## Skills por assunto

Quando a tarefa for de um assunto abaixo, o agente carrega a skill correspondente antes de começar, sem esperar pedido, e diz em uma linha qual carregou. Carregar só as que a tarefa pede, normalmente uma ou duas. Este mapa é igual em `CLAUDE.md` e `AGENTS.md`: ao mudar um, mudar o outro.

| Assunto | Skills | Observação |
|---|---|---|
| Criar ou alterar tela, componente, estilo ou layout | `frontend-design`, `ui-ux-pro-max` | Não trocar a paleta nem as fontes do [DESIGN.md](docs/DESIGN.md) |
| Revisão visual ou de acessibilidade de uma tela | `impeccable` (crítica e auditoria), `web-design-guidelines` | Revisar contra o DESIGN.md, sem propor direção nova |
| Animação e microinteração | `emil-design-eng` | |
| Página pública de divulgação | `design-taste-frontend` | Não usar em telas do app nem em dashboards |
| React e Next.js | `vercel-react-best-practices`, `vercel-composition-patterns` | |
| API, módulos NestJS e contratos | `api-and-interface-design` | NestJS não tem skill: consultar a [documentação oficial](https://docs.nestjs.com) |
| Banco de dados e Prisma | `prisma-client-api`, `prisma-cli` | O projeto usa Prisma 7: não usar `prisma-8`. PostgreSQL não tem skill |
| Lentidão e desempenho | `performance-optimization` | |
| Erro ou teste falhando | `debugging-and-error-recovery` | |
| Segurança | `owasp-top-10-web`, `api-security`, `security-arch-review` | `security-scan` e `threat-model` quando o pedido for uma auditoria |
| Testes de navegador, API e banco | `playwright-automation`, `webapp-testing`, `api-testing`, `database-testing` | Vale a seção de testes do projeto: não rodar suítes inteiras sem pedido |
| Métricas de vendas | `ecommerce-analytics` | |
| Integração com Shopify | `shopify` | Só quando a tarefa for sobre Shopify |

O [DESIGN.md](docs/DESIGN.md) e os demais documentos do projeto prevalecem sobre qualquer skill.

### Instalação

As skills são ferramentas locais e ficam fora do git. Cada colaborador instala na própria máquina, a partir da raiz do repositório (Node 22.20 ou mais novo):

```bash
npx skills add anthropics/skills --skill frontend-design webapp-testing -a claude-code codex -y
npx skills add nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max -a claude-code codex -y
npx skills add pbakaus/impeccable --skill impeccable -a claude-code codex -y
npx skills add emilkowalski/skills --skill emil-design-eng -a claude-code codex -y
npx skills add Leonxlnx/taste-skill --skill design-taste-frontend -a claude-code codex -y
npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices vercel-composition-patterns web-design-guidelines -a claude-code codex -y
npx skills add addyosmani/agent-skills --skill api-and-interface-design performance-optimization debugging-and-error-recovery -a claude-code codex -y
npx skills add prisma/skills --skill prisma-client-api prisma-cli -a claude-code codex -y
npx skills add unitoneai/SecuritySkills --skill owasp-top-10-web api-security -a claude-code codex -y
npx skills add secureIO-GmbH/security-skills --skill security-arch-review security-scan threat-model -a claude-code codex -y
npx skills add petrkindlmann/qa-skills --skill playwright-automation api-testing database-testing -a claude-code codex -y
npx skills add amanamabasiakpan/Claude-Skills-for-eCommerce --skill ecommerce-analytics -a claude-code codex -y
npx skills add wiebekaai/ecommerce-skills --skill shopify -a claude-code codex -y
```

- Se uma skill do mapa não estiver instalada, o agente avisa, mostra o comando e pede autorização antes de instalar.
- Skills são instruções e scripts de terceiros: ler o que for instalar.
- Não commitar o `skills-lock.json` que o instalador cria.
- Em máquinas antigas, as duas skills `vercel-*` podem aparecer sem o prefixo, e a `design-taste-frontend` como `taste-skill`.

## caveman

- O modo caveman fica **sempre ligado** (plugin `JuliusBrussee/caveman`): respostas curtas, sem cerimônia, com todo o conteúdo técnico.
- Depois de um resumo da conversa (compactação), reativar o caveman antes de responder.
- Relatório final em poucas linhas: o que mudou, o que falhou e o que depende do dono do repositório.
- Commits, documentos e código continuam em prosa normal.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
