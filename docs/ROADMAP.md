# Ordely — Roadmap

> Entregas pequenas e verificáveis. Regras em [PRODUCT.md](PRODUCT.md), decisões técnicas em [ARCHITECTURE.md](ARCHITECTURE.md).
> Uma entrega só termina quando seus critérios de aceite passam **com testes automatizados** e a documentação afetada está atualizada.

## Visão geral

```
E1 Fundação ─▶ E2 Contas e organizações ─▶ E3 Clientes e produtos ─▶ E4 Pedidos e pagamentos
                                                                              │
          ┌───────────────────────────────────────────────────────────────────┘
          ▼
E5 Lista de compras, alocação e entrega ─▶ E6 Custos e resultado ─▶ E7 Painel e preparo do uso real
                                                                              │
          ┌───────────────────────────────────────────────────────────────────┘
          ▼
E8 Visual e navegação ─▶ E9 Equipe e configurações ─▶ E10 Financeiro, estoque e painel
                                                                              │
          ┌───────────────────────────────────────────────────────────────────┘
          ▼
E11 Link de pagamento ─▶ E12 Planos e assinatura ─▶ E13 Pedidos do site ─▶ E14 Lançamento

SEM PILOTO (04/12/2026): quem entra já é cliente real, desde a E10.
```

**O que mudou em relação ao plano original:**
- **Mobile não é mais uma etapa final.** Toda tela nasce mobile a partir da E3 e é aceita nos dois tamanhos.
- **Pagamentos e adiantamentos vêm junto com os pedidos (E4)**, não no financeiro: fazem parte do registro do pedido.
- **A entrega fica na E5**, porque depende de unidades alocadas.
- **A monetização vem depois das permissões**, de que os planos dependem. Enquanto a cobrança não existe, as lojas usam de graça.
- **Sem piloto à parte** (decidido em 04/12/2026): quem entra já é cliente real. O que o piloto ia medir sai do uso real (seção "Uso real").
- **Link de pagamento e pedidos do site do vendedor** entraram em 28/11/2026.
- **Revisão de 28/11/2026, depois da E7:** antes de vender, o produto ganha novo visual, equipe com permissões, configurações, financeiro, estoque leve, painel com gráficos, cobrança do cliente final e assinatura. Os ajustes que o uso real pedir entram na etapa em curso.

---

## E1 — Fundação

**Objetivo:** repositório pronto para construir com qualidade desde o primeiro módulo, e direção visual validada.

**Escopo**
- Monorepo pnpm + Turborepo com `apps/web`, `apps/api`, `packages/domain`, `packages/contracts`, `packages/config`.
- TypeScript strict, ESLint (incluindo as regras de fronteira de importação), Prettier, Vitest.
- `docker-compose.yml` com Postgres. Prisma configurado com a primeira migration (extensão `pg_trgm`). IDs UUID v7 gerados na aplicação.
- `packages/domain`: tipo `Money` (bigint), tabela de expoentes de moeda, conversão e arredondamento, com testes.
- API: health check, logger, tratamento de erros RFC 9457. O OpenAPI passou para a E13, quando surge o primeiro consumidor externo.
- Web: shell com navegação desktop e mobile, tokens do DESIGN.md, fonte, temas claro e escuro.
- CI no GitHub Actions: lint, typecheck, test, build.
- Publicação do protótipo (T3).
- **Protótipo de validação visual** (DESIGN §10).

**Pré-requisitos:** Docker instalado; pnpm via corepack; decisão T3 (hospedagem).

**Estado (28/11/2026)**
- Feito: monorepo, TypeScript strict, ESLint com fronteiras, Vitest, `Money` com testes (19), contratos Zod, API Nest (health, erros RFC 9457, logs), shell do web com tokens e navegação desktop e mobile, manifest PWA, Compose, CI.
- Direção visual "Operacional" escolhida e aplicada ao protótipo (`/prototipo`: painel, pedidos, novo pedido, detalhe e compras), verificada de 320 a 1440 px, claro e escuro (DESIGN.md).
- Banco local sem Docker (Postgres embutido do Prisma), primeira migration (`pg_trgm`), health check com banco real e teste de integração; a CI aplica as migrations e roda esse teste.
- Menu "Mais" na navegação móvel e página de Configurações.
- Hospedagem decidida: Vercel, com custo zero no início ([DEPLOYMENT.md](DEPLOYMENT.md)); web preparado para publicar o protótipo.
- Protótipo publicado em 28/11/2026; hoje em <https://ordely-app.vercel.app/prototipo>.
- Funções fixadas em São Paulo (`gru1`).
- Protótipo conferido no celular pelo dono do projeto (28/11/2026).
- CI conferida num PR de exemplo com erro de tipo proposital: barrou (PR #1, 28/11/2026). O PR foi incorporado por engano e desfeito em seguida. Recomendado: proteger a `main` contra merge com a CI vermelha.
- Tempo de pedido medido em 28/11/2026 por roteiro automatizado no protótipo publicado, em tela de 390 px e ritmo humano estimado (1,35 s para pensar e 1,1 s por toque, 0,4 s por letra): **39 s** para cliente novo e dois produtos novos (9 toques, 44 letras). **Acima da meta de 30 s**; a E4 precisa reduzir toques e é onde o critério é cobrado.
- Pendente: confirmar o tempo com uma pessoa num celular.

**Critérios de aceite**
- `pnpm i && pnpm dev` sobe web, api e banco localmente.
- A CI passa num PR de exemplo e falha com um erro de tipo ou de lint introduzido de propósito.
- O protótipo abre no endereço publicado. A verificação da API publicada com banco passa para a E2.
- Testes de `Money`: soma, conversão BRL↔USD↔PYG, arredondamento meio para cima, nunca `number` para valores.
- Protótipo aprovado; tokens do DESIGN.md ajustados e marcados como definitivos.

---

## E2 — Contas e organizações

**Objetivo:** uma pessoa cria a conta, cria a organização e convida alguém, com isolamento garantido.

**Escopo**
- Autenticação (T1, e T2 se aprovado): cadastro, login, logout, verificação de e-mail, recuperação de senha.
- Criação de organização com moeda base; várias organizações por usuário; troca da organização ativa.
- Papéis Proprietário e Membro; convite por e-mail; remoção de membro; garantia de pelo menos um Proprietário.
- `TenantContext`, client Prisma com tenant, guards, `@Roles`.
- `audit_events` e o serviço `AuditLog`.
- **Suíte de multi-tenancy** que percorre todas as rotas (ARCHITECTURE §5).
- Rate limiting em autenticação.

**Dependências:** E1 · T1 · T5.

**Estado (03/12/2026): publicada e em uso pelo dono do projeto; e-mail restrito à conta do Resend; login com Google publicado**
- Feito: todo o escopo abaixo, com telas de entrada, cadastro, recuperação de senha, convite, criação e troca de organização e configurações. Os critérios de aceite têm testes de integração, e os fluxos foram percorridos no navegador em ambiente local.
- Publicada em <https://ordely-app.vercel.app> com Neon em São Paulo; o limite de tentativas ignora IP informado pelo cliente.
- Testes de navegador (`e2e/`, antecipados da E7) cobrem cadastro, confirmação, organização, sessão, convite, papel de membro e recuperação de senha, em desktop e celular, nos dois temas, sem violações WCAG 2.1 AA apontadas pelo axe.
- Percorrido no endereço publicado: cadastro, confirmação por e-mail, criação da organização e acesso ao painel. Convite e recuperação de senha ainda não foram concluídos ali.
- Login com Google publicado e conferido em 03/12/2026.
- Pendente: domínio remetente para o e-mail (T5); teste do limite de tentativas a partir de uma segunda rede; conferir no site publicado o convite e a troca de senha.

**Critérios de aceite**
- Um usuário da organização A recebe `404` em qualquer recurso da organização B, verificado automaticamente para toda rota existente.
- Um Membro não acessa rotas de membros e configurações (`403`).
- Não é possível remover o último Proprietário.
- O convite expira e só pode ser aceito pelo e-mail convidado.
- A sessão é revogada no logout e o cookie é `httpOnly`, `Secure` e `SameSite`.

---

## E3 — Clientes e produtos

**Objetivo:** cadastros enxutos que a criação de pedidos usa sem atrito.

**Escopo**
- Clientes: criar (só o nome é obrigatório), editar, arquivar, busca por trigram, aviso de telefone duplicado.
- Produtos: criar (só o nome é obrigatório), editar, inativar, categorias, busca, sugestão de nomes parecidos (D9), duplicar produto (D4).
- Endpoints de criação rápida usados pelos comboboxes.
- Componentes: Combobox com criação, DataTable e lista mobile, filtros rápidos, estados vazios.

**Dependências:** E2 · decisões D4 e D9.

**Estado (28/11/2026): publicada**
- Feito: clientes, produtos e categorias na API e nas telas; busca sem acentos e tolerante a erro de digitação; aviso de telefone repetido; SKU automático e não editável, com prefixo configurável; sugestão de nomes parecidos; duplicação; `Combobox` e `Sheet` sobre Radix.
- O combobox com criação aparece aqui no campo de categoria. Os de cliente e produto dependem da tela de pedido: o critério correspondente passou para a E4. A criação rápida usa `POST /customers` e `POST /products` só com o nome.
- Testes de navegador cobrem produtos, categorias e clientes em 360 px e 1280 px, com teclado e WCAG 2.1 AA (axe) nos dois temas. Falta a aprovação visual do dono do projeto.
- Não há exclusão de clientes nem de produtos, apenas arquivamento e inativação; a regra "com pedidos não pode excluir" fica atendida por construção.

**Critérios de aceite**
- A busca encontra "joao" para "João" e tolera um erro de digitação.
- Todo produto criado (cadastro, criação rápida ou duplicação) recebe um SKU sequencial único. Criações simultâneas nunca geram SKU repetido. O SKU não pode ser definido nem alterado pelo cliente.
- Um cliente ou produto com pedidos não pode ser excluído, só arquivado ou inativado.
- Telas aprovadas em 360 px e 1280 px, com navegação por teclado e contraste AA.

---

## E4 — Pedidos e pagamentos

**Objetivo:** registrar pedidos rapidamente e controlar quanto cada cliente deve.

**Escopo**
- Pedido: rascunho e confirmado, número sequencial, itens com snapshot, preço negociado, desconto em valor ou percentual, previsão, observações.
- Status operacional e financeiro derivados (`packages/domain`), gravados por um único caminho.
- Regras de edição e cancelamento (PRODUCT §6.4), com concorrência otimista (`If-Match`).
- Pagamentos, adiantamentos e estornos, com idempotência e janela de exclusão de 10 minutos. A idempotência deve servir também à baixa automática da E11.
- Histórico do pedido (auditoria).
- Lista de pedidos com filtros rápidos; detalhe do pedido; saldo por cliente.
- "Enviar proposta" (antes "Enviar resumo") e "Enviar saldo" (WhatsApp ou cópia).

**Dependências:** E3.

**Estado (28/11/2026): publicada**
- Feito: todo o escopo acima, com lista, pedido novo, detalhe, edição, pagamentos, estornos, cancelamento, histórico, resumo e saldo para o WhatsApp. Regras cobertas por testes de integração (inclusive as barreiras do banco e a reconciliação) e fluxos por testes de navegador em 360 px e 1280 px.
- Alocação e entrega entram na E5: os contadores já existem e as regras de edição os respeitam, mas nada os preenche ainda.
- **Meta de 30 s não atingida pela estimativa:** o fluxo caiu de 39 s para **32 s** (6 toques e 44 letras, a 2,45 s por toque e 0,4 s por letra). O teste de navegador impede que passe de 6 toques. **Em 05/12/2026, por decisão do dono do projeto, o fluxo passou a 11 toques e 55 letras** (cerca de 49 s pela mesma estimativa): nenhum campo vem aberto, criar cliente ou produto abre a folha de cadastro completa, salva com um toque à parte, e o cliente novo exige CPF ou CNPJ; o tempo precisa ser medido com uma pessoa num celular. No iPhone, o teclado pode não abrir sozinho quando o cursor é movido pelo sistema.
- (08/12/2026, a pedido do dono do projeto) Escolher um produto deixou de levar o cursor ao preço, e a busca fecha a cada escolha. O pedido de referência passa a 13 toques, um a mais por produto novo.

**Critérios de aceite**
- Criar um cliente e um produto a partir do combobox, sem sair da tela de pedido, nos dois tamanhos.
- Um pedido com cliente novo e dois produtos novos é criado em menos de 30 segundos num celular (medido no E2E com roteiro fixo). Partida: 39 s no protótipo (E1); levar o foco ao preço após adicionar o produto e abrir a escolha do cliente ao entrar na tela.
- Totais: o desconto percentual arredonda corretamente; o total nunca é negativo; o total nunca fica abaixo do valor pago.
- O pagamento duplicado com a mesma `Idempotency-Key` cria um único registro.
- Não é possível pagar mais que o saldo; o estorno não passa do valor do pagamento original.
- Cancelar um pedido com saldo pago exige a escolha entre estornar e manter com motivo.
- O teste de reconciliação de `paid_minor` e dos status passa.

---

## E5 — Lista de compras, alocação e entrega

**Objetivo:** o diferencial da Ordely. Do conjunto de pedidos à lista de compras, da compra de volta aos pedidos, até a entrega.

**Escopo**
- Ciclos: criar com demanda proposta, incluir e remover pedidos, fechar com liberação da demanda pendente.
- Lista consolidada: necessário, comprado, falta, estimado, efetivo, clientes e pedidos vinculados, estado de aquisição, indisponível, agrupamento por categoria, busca e filtros.
- Registro de compras (várias por produto, moedas e taxa sugerida), edição e exclusão com reprocessamento de alocações.
- Alocação automática pela ordem de confirmação; mover alocação manualmente.
- Sobras: saldo por produto, oferta de uso ao confirmar um pedido, baixa com motivo, compra avulsa (D8).
- Entrega dentro do pedido: total ou parcial, desfazer.
- Impressão e CSV da lista.

**Dependências:** E4 · D8.

**Estado (28/11/2026): publicada**
- Feito: todo o escopo acima, com listas, registro de compra (com prévia de quem recebe e desfazer), correção e exclusão, remanejamento, indisponível, sobras (usar, alocar, baixar, compra avulsa), entrega total, parcial e desfazer no pedido, impressão e CSV.
- Critérios cobertos por testes de integração (exemplo 6/5, compras paralelas, invariantes e barreiras do banco, demanda em uma lista, cancelamento, entrega) e de navegador em 360 px e 1280 px (registro em dois toques depois de abrir o produto; primeiro produto antes da metade da tela).
- Desempenho: o teste com 200 produtos e 500 pedidos exige p95 abaixo de 300 ms na CI e passou em 28/11/2026; no banco embutido local, mais lento, só informa o valor.
- Diferença do desenho: sem edição inline na tabela do desktop (DESIGN §9).

**Critérios de aceite**
- O exemplo do PRODUCT §6.6 (necessidade 6, compra 5) aloca exatamente João 2, Maria 1, Pedro 2, com Pedro 1 pendente.
- **Concorrência:** duas compras simultâneas do mesmo produto nunca alocam mais que a demanda (teste com requisições paralelas).
- Os invariantes 1 a 4 nunca são violados em nenhum teste; o `CHECK` do banco rejeita a violação mesmo contornando o serviço.
- Uma demanda pendente não aparece em dois ciclos abertos.
- Cancelar um pedido alocado transforma as unidades em sobra com o custo de origem preservado.
- Entrega parcial atualiza o progresso; a entrega total leva o pedido a "Entregue"; desfazer volta ao status anterior.
- A lista de compras com 200 produtos e 500 pedidos vinculados carrega com p95 < 300 ms no servidor.
- Registrar uma compra pelo celular, a partir da lista, leva no máximo 3 toques depois de abrir o produto.

---

## E6 — Custos e resultado

**Objetivo:** saber quanto se ganhou, por pedido e por ciclo, separando estimado de realizado.

**Escopo**
- Despesas de ciclo e gerais, em qualquer moeda com taxa.
- Taxas de câmbio sugeridas por organização.
- Custo estimado e realizado por item e por pedido; rateio de despesas (D3).
- Lucro por pedido (estimado e realizado); resumo do ciclo (gasto, receita alocada, despesas, margem).
- Incluir o yuan (CNY) nas moedas, para compras na China. BRL, USD, EUR, ARS e PYG já existem.

**Dependências:** E5 · D3.

**Estado (28/11/2026): publicada**
- Feito: despesas de lista e gerais, taxas sugeridas por organização, yuan, custo e lucro por pedido e item (estimado e realizado), rateio e resultado da lista.
- Critérios cobertos por testes de integração (guarani e dólar, custo incompleto, rateio que soma o total, recálculo sem escrita) e de navegador em 360 px e 1280 px.
- Despesas não são editadas: exclui-se e registra-se de novo. O resultado do período (lucro realizado) entra com o painel, na E7.

**Critérios de aceite**
- Custo realizado = Σ alocações × custo da compra de origem convertido, com arredondamento por alocação (DOMAIN_MODEL §7), validado com compras em PYG e USD vendidas em BRL.
- Um item sem estimativa aparece como "custo incompleto", nunca como zero.
- O rateio soma exatamente as despesas do ciclo, com diferença máxima de 1 unidade mínima por pedido devida ao arredondamento.
- Alterar uma compra recalcula o lucro dos pedidos afetados sem nenhuma escrita extra.

---

## E7 — Painel e preparo do uso real

**Objetivo:** o produto pronto para ser usado de verdade por poucas pessoas.

**Escopo**
- Painel: lista de atenção e indicadores definidos no PRODUCT §8 (nenhum outro).
- PWA básico: manifest, ícones, instalação.
- Sentry, alertas, backups com restauração testada.
- Checklist de segurança (ARCHITECTURE §10).
- Revisão de acessibilidade e de desempenho das telas principais.
- E2E completos de UC1 a UC10 em mobile e desktop.
- Política de privacidade e termos de uso (texto revisado por quem for responsável legal).

**Dependências:** E6 · D1 · T6.

**Estado (28/11/2026): parte técnica publicada**
- Conferido no ar: rotas novas exigem sessão, cabeçalhos de segurança presentes e telas públicas sem bloqueio da política de conteúdo. As telas com login foram testadas na CI, não no endereço publicado.
- Feito: painel com lista de atenção e os seis indicadores do PRODUCT §8, cada um conferido contra uma consulta de referência; manifest e ícones (instalação); cabeçalhos de segurança no web e na API; `pnpm audit` na CI e Dependabot; script de exportação e exclusão (LGPD); jornada de navegador cobrindo UC1 a UC10 em desktop e celular, com acessibilidade; medição de desempenho com 10 mil pedidos; [OPERATIONS.md](OPERATIONS.md) com o checklist; [privacidade](legal/PRIVACIDADE.md) e [termos](legal/TERMOS.md) publicados em `/privacidade` e `/termos` (03/12/2026), ainda sem revisão jurídica.
- **Pendente, depende de contas, dinheiro ou revisão:** backup e restauração testada (**severidade alta**); alertas além do e-mail de novo problema do Sentry (ligado em 04/12/2026); staging, adiado até haver clientes pagantes (os E2E rodam contra um ambiente criado na CI); revisão jurídica e publicação das políticas; domínio e nome (D1, T6); plano pago; conferir a instalação num celular.

**Critérios de aceite**
- Cada indicador bate com uma consulta de referência escrita no teste.
- Restauração de backup executada e documentada.
- Todos os E2E passando na CI, com a stack completa (web, API e Postgres de verdade) e, em produção, a checagem de disponibilidade a cada 15 minutos. (Trocado em 09/12/2026, a pedido do dono do projeto: o staging fica para quando houver clientes pagantes, porque os E2E sobem o próprio ambiente na CI e rodá-los contra um ambiente remoto exigiria reescrevê-los.)
- Nenhuma pendência de severidade alta no checklist de segurança.

---

## Uso real

**[DECIDIDO]** (04/12/2026) **Não há piloto.** Quem entra já é cliente real, e os dados dele precisam do mesmo cuidado de produção desde o primeiro dia: por isso o backup com restauração testada (E7) vem antes de chamar qualquer pessoa.

O que o piloto ia responder sai do uso real, sem uma etapa própria:
- Quais provedores de pagamento e plataformas de site os vendedores usam (E11 e E13): perguntar a quem entrar.
- Tempo para criar um pedido, pedidos por semana, ciclos fechados e retorno na semana seguinte: acompanhar pelos dados das lojas.
- O que ainda é feito fora da Ordely e por quê: conversar com quem usa.
- As decisões abertas que o uso responder (D4, D6, preços dos planos, multimoeda na venda) entram na etapa em curso.

---

## E8 — Visual e navegação

**Objetivo:** uma interface organizada e com identidade, em que as próximas telas já nasçam.

**Estado:** publicada em 29/11/2026. Falta a observação de vendedores.

**Escopo**
- Direção escolhida em 28/11/2026: mistura das opções "Fluxo" e "Gerencial" (DESIGN §1).
- Todas as telas, painéis e diálogos no novo visual, no celular e no desktop, nos dois temas.
- Botões, campos, listas suspensas, calendário e confirmações próprios; um botão de voltar único, sem painel com "fechar" e "voltar" juntos.
- Painel com faixa de etapas, gráfico de vendido e recebido por semana e quem mais deve (antecipados da E10).
- Menu lateral estreito, com espaço para Financeiro e Estoque. Equipe fica em Configurações até a E9.

**Critérios de aceite**
- Direção aprovada antes de ser aplicada a todas as telas, e registrada no DESIGN.md.
- Testes de navegador e de acessibilidade continuam passando.
- Um ou dois vendedores usam a interface e as observações são registradas.

## E9 — Equipe, permissões e configurações

**Objetivo:** o proprietário monta a equipe e decide o que cada pessoa vê e faz.

**Estado:** publicada em 29/11/2026. O envio por Gmail, sem domínio, está implementado e aguarda publicação e a conta do sistema.

**Escopo**
- Perfis de acesso (PRODUCT §6.1), com custo e lucro visíveis só para quem tiver permissão.
- Tela de equipe: convidar, mudar perfil, desativar.
- Configurações da loja: logo, dados de contato, mensagens do WhatsApp, formas de pagamento aceitas e preferências.
- Configurações da conta: nome, senha, sessões.

**Dependências:** E8 · uma conta Gmail para o envio (T5).

**Critérios de aceite**
- Cada rota declara a permissão que exige, e um teste percorre todas para cada perfil.
- Quem não tem permissão não recebe o dado na resposta, e não apenas deixa de vê-lo.
- Várias pessoas podem ter o mesmo perfil, inclusive Proprietário; sempre resta pelo menos um.
- O envio de logo aceita só imagem, com limite de tamanho.

## E10 — Financeiro, estoque e painel

**Objetivo:** enxergar o dinheiro e as unidades sem juntar informação à mão.

**Escopo**
- Financeiro: a receber por cliente, recebimentos e estornos, despesas e entradas menos saídas por período, com exportação.
- Estoque leve: por produto, o que está em mãos (para entregar e sobras), com as ações das sobras. Sem contagem, estoque mínimo, depósitos, inventário nem tela de histórico (decidido pelo dono do projeto em 30/11/2026).
- Painel: gráfico de lucro e outros que o uso pedir (vendido e recebido por semana já veio na E8). Cada número e gráfico ganha definição no PRODUCT §8 antes de ser construído.

**Dependências:** E9.

**Estado (01/12/2026): publicada**
- Feito: todo o escopo acima. Telas Financeiro (PRODUCT §6.13) e Estoque (PRODUCT §6.6), que substitui a de sobras, e o gráfico de lucro realizado por mês no painel. Em 30/11/2026, a pedido do dono do projeto: painel com a análise do negócio (PRODUCT §8), estoque em lista e uma paginação única em todas as listas. A primeira versão do painel, em blocos, foi reprovada e refeita (DESIGN §9). Ainda em 30/11/2026, fichas completas de pedido, cliente, produto e lista de compras (PRODUCT §6.11), com anotação no histórico, duplicar pedido e recibo sem valor fiscal.
- Ainda em 30/11/2026, depois de três maquetes: listas com foto do produto, sub-abas por etapa e categoria e o pedido num trilho ao lado (DESIGN §1). Traz uma migração (`product_photos`).
- 01/12/2026, a pedido do dono do projeto: a marca passou de laranja a violeta (DESIGN §0), os títulos voltaram à largura normal, as abas de pedidos começam por Todos, a lista de compras no celular mantém o primeiro produto na metade de cima mesmo com nome longo, o estoque diz "faltam N em pedidos" e a lista de compras ganhou **Registrar várias compras** (PRODUCT §6.5).
- Conferido: a CI, com Postgres de verdade, roda os testes de integração (totais contra consultas de referência, estoque contra as compras), a meta de 300 ms (p95) com 10 mil pedidos nas telas do financeiro, do estoque, do painel e das listas, e os testes de navegador em desktop e celular. No endereço publicado, as rotas novas exigem sessão.
- Pendente: a aprovação visual do painel pelo dono do projeto e conferir as telas, já com login, no endereço publicado.

**Critérios de aceite**
- Cada total bate com uma consulta de referência escrita no teste.
- As sobras do estoque são iguais à soma das sobras das compras, e em mãos = para entregar + sobras.
- As telas respondem em menos de 300 ms (p95) com 10 mil pedidos.

## E11 — Link de pagamento

**Objetivo:** o vendedor manda um link, o cliente paga e o pedido recebe a baixa sozinho.

**Escopo**
- O vendedor conecta a **própria conta** no provedor (T7). O dinheiro vai direto para ele: a Ordely não guarda nem repassa valores.
- Link público por pedido, com token aleatório e revogável.
- Página para o cliente, desenhada para o celular: resumo do pedido e valor a pagar (saldo ou sinal).
- Pix e cartão na página do provedor. Dados de cartão não passam pela Ordely.
- Baixa por aviso do provedor (webhook) verificado; estornos e contestações refletidos no pedido.

**Dependências:** E4 · E9 · T7 · plano pago de hospedagem.

**Critérios de aceite**
- O aviso repetido pelo provedor cria um único pagamento, e um aviso com assinatura inválida é recusado.
- O link de um pedido não dá acesso a outro nem mostra custo, lucro ou dados de outros clientes.
- Um pedido quitado ou cancelado não aceita pagamento pelo link.

**Estado (04/12/2026):** feita (PRODUCT §6.15). Mercado Pago pela conta do vendedor (OAuth) e InfinitePay pela InfiniteTag; link na ficha do pedido, página `/p/<código>` e baixa por aviso conferido no provedor. O aviso não é aceito pela assinatura: a Ordely consulta o pagamento no provedor antes de registrar, o que também recusa aviso forjado. **Ligado em produção em 06/12/2026**: aplicação "Ordely App" criada no Mercado Pago (Checkout Pro, API de Preferences, redirect da Ordely cadastrado) e as duas variáveis na Vercel; o botão "Conectar Mercado Pago" aparece em Configurações. **Conferido de ponta a ponta pelo dono do projeto (09/12/2026):** conta conectada e pagamento por Pix e por cartão, com baixa automática no pedido. O Mercado Pago avisou que a API de Preferences será descontinuada, mas **sem data**, e a documentação pública lida em 09/12/2026 não traz esse aviso (a página das Preferences, lida em parte, ainda a lista como seção normal): confirmar a fonte e a data no painel da aplicação. **A troca pela API de Orders foi avaliada e adiada** (09/12/2026). A Orders API (`POST /v1/orders`, `type: online`, `processing_mode: manual`) devolve uma página hospedada em `checkout_url`, com Pix e cartão, mas: (1) a criação do pedido não aceita `notification_url`, então o aviso por checkout (`/webhooks/mercadopago/:checkoutId`), que hoje identifica a loja, passaria a ser um aviso único configurado no painel da aplicação, e o webhook teria de achar o checkout pelo `external_reference` (até 64 caracteres); (2) não está documentado se ela aceita o token OAuth de cada vendedor, de que o E11 depende; (3) o estorno passa a `POST /v1/orders/{id}/refund`, com campos não lidos; (4) o corpo do aviso de pedidos, a resposta da consulta (`GET /v1/orders/{id}`) e a assinatura `x-signature` não foram confirmados. Só migrar com a data de descontinuação confirmada e uma conta sandbox que prove o token do vendedor, sem arriscar o fluxo que já foi validado com Pix e cartão. Contestações (chargeback) do Mercado Pago chegam como estorno; a InfinitePay não informa estornos por API. **Ton (07/12/2026):** sem API pública, entrou como link colado do app com baixa manual (PRODUCT §6.15). Falta testar com um link de verdade do Ton, para confirmar o domínio aceito.

## E12 — Planos e assinatura

**Objetivo:** cobrar pelo uso, com cada plano liberando o que promete.

**Escopo**
- Planos, limites e recursos (PRODUCT §6.12), verificados no servidor.
- Teste de 14 dias com cartão cadastrado no início, assinatura, troca de plano e cancelamento no provedor (T4).
- Situação da assinatura atualizada por aviso do provedor: em dia, atrasada, somente leitura, cancelada.
- Painel de administração da plataforma: assinantes, situação e plano.

**Estado (01/12/2026):** feita a parte que não depende do provedor de cobrança: tabela `subscriptions`, planos e limites verificados no servidor (pessoas, pedidos por mês, recursos), modo somente leitura, avisos na interface, seção Plano nas configurações, exportação dos dados da loja e a administração da plataforma (`/admin`, só para os e-mails de `PLATFORM_ADMIN_EMAILS`). Lojas existentes seguem gratuitas (tudo liberado). Faltam, e entram com a E11 e com plano pago: teste com cartão, cobrança, troca e cancelamento no provedor e o aviso do provedor que atualiza a situação (hoje, a administração muda a situação à mão).

**Estado (05/12/2026):** as telas da assinatura estão prontas em `/configuracoes/plano`: meu plano com situação e próxima cobrança, os planos lado a lado (mensal e anual), assinar, trocar e cancelar, e como funciona a cobrança. Os botões chamam `POST /subscription/checkout` e `POST /subscription/cancel`, que ainda não existem no servidor: ficam desligados enquanto `billingActive` é falso. Falta a cobrança de verdade no Mercado Pago (assinatura recorrente, T4), na conta do CPF do dono do projeto.

**Estado (09/12/2026):** o aviso por e-mail antes da primeira cobrança está construído e testado, e desligado até a cobrança existir (PRODUCT §6.12, OPERATIONS "Avisos de cobrança"). A documentação do Mercado Pago não define o teste grátis numa assinatura sem plano, a cobrança anual de 12 meses nem a lista de situações da assinatura: confirmar numa conta de teste antes de escrever `checkout` e `cancel`.

**Dependências:** E9 · T4 · plano pago de hospedagem · dados da empresa que vai faturar.

**Critérios de aceite**
- Um recurso fora do plano é recusado pela API, não só escondido na tela.
- Cancelar durante o teste não gera cobrança.
- Os termos de uso descrevem a cobrança automática, o cancelamento e o reembolso, revisados antes de cobrar.
- Aviso de pagamento repetido ou com assinatura inválida não muda nada.
- Assinatura vencida nunca apaga dados: passa a somente leitura, com exportação disponível.
- A administração da plataforma não dá acesso aos dados comerciais das organizações.

## E13 — Pedidos do site do vendedor

**Objetivo:** a compra feita no site do vendedor chega à Ordely sem digitação.

**Estado (01/12/2026): a entrada está pronta; falta um conector real**
- Feito: `POST /api/v1/integrations/orders`, com chave por loja (criada, listada e revogada em Configurações, mostrada uma só vez, só o hash guardado), limite de 60 requisições por minuto por chave e documentação OpenAPI em `/api/v1/integrations/openapi.json`. O pedido chega como rascunho, com o cliente achado por telefone ou e-mail, ou criado, e os itens casados pelo SKU; o que não for reconhecido fica no pedido e aparece ao vendedor. Reenviar o mesmo pedido devolve o que já existe (PRODUCT §6.14).
- **Decidido** o que estava aberto: o pedido que já chega pago **não vira pagamento sozinho**; o rascunho mostra o que o site informou, e o vendedor registra o pagamento depois de confirmar.
- **ADR 005 revisada**: mantida, porque a única rota de terceiros resolve a loja pela chave e passa pelas mesmas camadas de isolamento (ARCHITECTURE §5).
- Coberto por testes de integração (reenvio, isolamento entre lojas com o mesmo SKU e o mesmo pedido, chave revogada, de quem saiu da loja, limite de uso) e de navegador, em desktop e celular.
- Pendente: nenhum conector por plataforma, de propósito: entram um de cada vez, na ordem em que os clientes pedirem. O limite por plano já vale (só o plano Equipe cria chaves e recebe pedidos do site; nos outros, a API responde 402, coberto pelo teste de assinatura). Falta a aprovação visual da seção e da faixa do rascunho.

**Escopo**
- Uma entrada de pedidos única na API, com chave por organização, revogável, documentada em OpenAPI.
- O pedido chega como **rascunho**, para o vendedor conferir. Produtos são casados pelo SKU; os não reconhecidos ficam sinalizados.
- Conectores por plataforma (Shopify, WooCommerce, Nuvemshop, site próprio) sobre essa entrada, um de cada vez, na ordem em que os clientes pedirem.

**Dependências:** E4 · revisão da ADR 005 (feita). A dependência da E11 caiu: o pedido que chega pago vira um aviso, e não um pagamento.

**Critérios de aceite**
- Reenviar o mesmo pedido externo não cria outro.
- A chave de uma organização não lê nem grava nada de outra, coberta pela suíte de multi-tenancy.
- A entrada tem limite de requisições.

## E14 — Lançamento público

Domínio e marca definitivos, página pública, onboarding guiado, revisão final de segurança, teste de carga, documentação de suporte.

**Estado (04/12/2026)**
- Onboarding guiado: feito. O painel de uma loja sem pedidos mostra os primeiros passos (DESIGN, Painel).
- Página pública e documentação de suporte: feitas em `/conheca` e `/ajuda` (DESIGN, Páginas abertas sem conta). Quando houver domínio próprio, decidir se a raiz mostra a apresentação para quem não entrou.
- Erros no Sentry: ligado em produção em 04/12/2026 (OPERATIONS).
- Falta: domínio e registro da marca (a cargo do dono); revisão final de segurança e teste de carga, perto do lançamento, já no domínio definitivo.
- **Teste de carga (09/12/2026):** o roteiro está pronto (`scripts/load/load.mjs`, OPERATIONS "Teste de carga") e foi validado só contra uma API local. Falta rodar no domínio definitivo, com uma loja de teste de 10 mil pedidos.

---

## Backlog depois do MVP (sem compromisso)

Fornecedores como entidade e agrupamento por fornecedor · histórico de preços · relatórios por período, cliente e produto · venda em várias moedas · permissões ajustáveis por pessoa · portal do cliente final com histórico · importação de clientes e produtos por planilha · integração com a API do WhatsApp.

Cada item só sobe para uma entrega com um problema observado que o justifique (PRODUCT §3).
