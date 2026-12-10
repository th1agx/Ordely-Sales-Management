# Ordely — Direção visual e design system

> **Status: direção atual escolhida em 28/11/2026 (E8)**: mistura das opções "Fluxo" e "Gerencial", entre três aplicadas ao painel e à lista de compras. Substitui a direção "Operacional" (commit `002adc8` e anteriores), da qual ficam uma cor só para a ação (hoje o violeta) e a barra por unidade. Antes recebemos o catálogo de marca (`docs/brand/`), que define símbolo, logotipo, paleta, tipografia e a frase de apresentação. Tokens, tipografia e componentes abaixo são os que estão no código.

---

## 0. Marca

Arquivos de origem em [`docs/brand/`](brand/); os usados pelo app, em `apps/web/public/`.

- **Cor (30/11/2026):** a marca passou de laranja para **violeta**, a pedido do dono do projeto, porque o laranja lembrava o de outro produto (Claude). O desenho não mudou.
- **Fonte:** os vetores de [`brand/`](brand/). Foram redesenhados a partir da [folha de marca laranja](brand/anterior/identidade-visual-laranja.png), recebida em 29/11/2026, que vale para o desenho e não para a cor. A marca anterior a ela está na mesma pasta.
- **Frase:** "Da demanda à compra, em um só lugar."
- **Símbolo:** uma fita violeta em degradê que forma um "O" aberto, com cauda. Em [`ordely-symbol.svg`](brand/ordely-symbol.svg) e, no app, no componente `BrandMark`.
- **Logotipo:** símbolo + "Ordely" em Inter 700, espaçamento −0,035 em, com ™.
- **Ícones:** favicon 16, 32 e 48 px, ícone da Apple 180 px e do app 192 e 512 px, com o símbolo sobre carvão. Imagem de compartilhamento 1200 × 630. Os endereços do favicon e do ícone da Apple levam uma versão (`?v=2`, em `layout.tsx`), que muda a cada troca dos ícones para o navegador não seguir mostrando o antigo.

| Fundo | Arquivo |
|---|---|
| Escuro | [`ordely-logo-on-dark.svg`](brand/ordely-logo-on-dark.svg) |
| Claro | [`ordely-logo-on-light.svg`](brand/ordely-logo-on-light.svg) |
| Violeta | [`ordely-logo-on-violet.svg`](brand/ordely-logo-on-violet.svg), com o [símbolo branco](brand/ordely-symbol-white.svg) |

O degradê é só do símbolo: não se estende a botões, fundos ou gráficos.

**[ABERTO] Arquivos originais.** O desenho vetorial é uma reprodução fiel da folha, não o arquivo do autor. Se ele existir, substituir.

**[ABERTO] Logotipo em curvas.** Os SVGs usam texto vivo e dependem de a fonte Inter estar instalada. **Recomendação:** exportar o logotipo com o texto convertido em curvas.

**[ABERTO] Marca registrada.** A folha usa ™; a disponibilidade do nome ainda não foi verificada (PRODUCT §1).

---

**Arte das telas de conta.** (07/12/2026) Todas as telas fora da área autenticada ficam sempre no tema escuro e usam a mesma arte, a oficina (trazida do PR #5, de Isaac Almeida): a partir de 1024 px, à esquerda, uma ilustração em imagem (`public/auth-workshop.webp`) do gato operando a máquina que transforma a conversa do celular em pedidos, caixas e recibo, com luzes pulsando, o pedido descendo pelo tubo e a esteira andando (`features/auth/login-workshop.tsx`). Atrás de tudo, uma parede escura com brilho violeta que respira e partículas de luz flutuando, que ficam também no celular, onde a ilustração some. Ao entrar com a senha, uma caixa violeta atravessa a tela até a porta em 740 ms e a navegação começa 320 ms depois; enquanto isso, o formulário fica inerte. Quem ligou a verificação em duas etapas vai direto para o código, sem a entrega. Com movimento reduzido, nada se move e a navegação é imediata. O título tem 36 px (48 px no desktop) e o formulário, até 500 px. É uma peça de apresentação: o estilo dela não se aplica ao restante da interface. A cidade à noite, desenhada em SVG, foi removida.

**E-mails.** Um modelo só, em [`email-template.ts`](../apps/api/src/infrastructure/email-template.ts): no topo, a arte de apresentação da marca (a mesma imagem de compartilhamento, `ordely-open-graph.png`, que traz o logotipo e a frase; sem imagens, aparece o nome), título grande, uma frase, um painel com os dados da mensagem (loja, perfil, conta), um botão violeta de largura total com texto branco, o prazo do link e o endereço por extenso. O rodapé lembra que a Ordely nunca pede a senha por e-mail. Tem versão em modo escuro para os leitores que a aceitam e sempre acompanha a versão em texto. Os dados do painel nunca levam endereços: o primeiro endereço do texto é o da ação.

---

## 1. Direção

### Fluxo e gestão: o caminho do pedido à vista

Quem usa a Ordely está conduzindo pedidos: vender, comprar, entregar, receber. A interface mostra em que etapa cada coisa está e deixa os números à mão.

- **O painel é uma mesa de análise** (05/12/2026): os números do mês com a tendência, o gráfico dos seis meses ao lado de "Para fazer" e um gráfico por pergunta (§9).
- **Menu lateral escuro e largo**, com ícone e nome, em grupos (03/12/2026); no celular, barra inferior escura.
- **Filetes no lugar de caixas** nas listas, nos formulários e nas telas de um registro. Cada seção tem um filete no alto e o título; as linhas se separam por filetes, direto sobre o fundo.
- Na revisão das listas, o celular mantém produto e cliente juntos: Clientes mostra a foto ou inicial do produto mais comprado e o nome dos produtos sob a pessoa; Pedidos mostra a data junto do número no desktop. Produtos reúne nome e SKU na primeira coluna, em duas linhas, para reduzir colunas sem perder o código. As linhas compartilhadas ganham altura para separar registros sem cartões. Em Compras, as ações do cabeçalho descem juntas no celular para preservar o título da tela.
- **Números grandes sobre a página**, entre dois filetes: o saldo de um pedido, o que falta comprar numa lista. Sem cartão em volta.
- **Cantos quase retos.** Nada em formato de pílula.
- **Violeta significa "agir".** Nas listas, o quadro violeta claro é a quantidade que falta comprar. Fora delas, violeta é a ação primária.
- **Uma barra por unidade.** Cada unidade pedida é uma barra, preenchida quando atendida.

### Listas com foto (30/11/2026)

O dono do projeto achou o visual só de filetes "quase um Excel" e, antes, reprovou blocos com ícones, selos e gráficos por parecerem feitos por IA. Aprovada em maquete a direção que vale para as listas:

- **Foto do produto** nas listas de pedidos, compras, produtos e clientes; sem foto, a inicial.
- **Sub-abas** para a etapa ou a categoria, só com o nome; o total da aba escolhida fica na linha de baixo.
- **O próximo passo em palavras** ("Entregar 2 un.", "Receber") no lugar de selos.
- **O registro escolhido num trilho ao lado**, nas telas a partir de 1280 px; nas menores, abre a tela dele. O trilho segue as regras das fichas (02/12/2026): separado da lista por um filete, sem cartão; o título é o mesmo da ficha ("Pedido #n") e o número principal também (num rascunho, o total "no rascunho", nunca "R$ 0,00 a receber").
- **Archivo** em títulos e valores, na largura normal (a expandida foi retirada a pedido do dono do projeto em 30/11/2026); Inter no resto, inclusive nas abas. (Substituídas por Instrument Sans em 03/12/2026, §3.)
- Continuam fora: quadro em colunas (reprovado), gráficos pequenos em linhas de lista (reprovados) e cartões de número.

### Redesenho de 03/12/2026

Aprovado em maquete pelo dono do projeto, depois de duas rodadas (a primeira reprovada por ter "cara de painel de avião" e ícones demais; a segunda, pelas fontes que "todo site feito por IA usa"):

- **Uma família só, Instrument Sans**, para texto, títulos e números (§3).
- **Menu lateral escuro e largo (232 px)**, com ícone e nome, em grupos: Operação (Painel, Pedidos, Compras, Estoque), Dinheiro (Financeiro) e Cadastros (Clientes, Produtos). A marca no alto; Configurações e a conta no rodapé. Recolhe numa faixa só com os ícones, pelo símbolo da marca: a largura anima em 200 ms os nomes esmaecem no lugar e os títulos dos grupos fecham, deixando os ícones numa coluna só, sem espaços entre os grupos (nenhuma animação com movimento reduzido).
- **O conteúdo num painel sobre a mesma cor do menu lateral** (`--ink`), nos dois temas (06/12/2026), com 8 px de margem e borda fina, no desktop.
- **Tudo o que é clicável mostra a mãozinha** (botões, links, abas, opções, caixas de marcar); desabilitado mostra o cursor de bloqueado. A regra é global, em `globals.css`.
- **Ícones só no menu e nos controles que precisam deles** (buscar, fechar, abrir e recolher, remover). Botões, títulos, abas e listas ficam só com texto.
- **Sem medidores nas linhas**: o próximo passo e o quanto falta receber são texto. Barras ficam só nos gráficos do painel (inclusive sob as linhas das listas ordenadas dele, desde 05/12/2026) e no progresso de uma lista de compras.
- **Títulos mais leves**: tela em 26 px e seção em 14 px, peso 600; o número em destaque na cor do texto, não em violeta.

### Referências de aprendizado (sem copiar)

Linear (hierarquia e navegação), Stripe (números como protagonistas), Shopify Admin (pedido como centro operacional), Attio (densidade), Mercury (apresentação de saldo), Vercel (consistência de tokens).

### Camadas e caminho (08/12/2026, aprovado no localhost)

O pedido foi de um produto que não pareça planilha, sem cartões nem enfeites. O que mudou:

- **Faixa do cabeçalho.** Nas telas que abrem com números (fichas de pedido, cliente, produto e lista de compras, Estoque e Despesas), voltar, título, situação, ações e os números ficam num plano claro (`--surface`), de borda a borda do painel, fechado por um filete. É um plano, não um cartão. Nas telas só com título (listas, Painel, Financeiro, Configurações, Novo pedido) não há faixa: o dono do projeto reprovou o filete que passava a poucos pixels do "Novo pedido" do menu.
- **Caminho do pedido.** As quatro etapas viram trechos preenchidos na medida do que andou, com a marca de concluída, a de agora ou a de por vir (§6).
- **Resposta ao gesto** (§8).

### Marca no topo e listas em linhas (08/12/2026, aprovado em maquete)

O dono do projeto pediu para tirar a cara de planilha e de documento sem cair em cartões exagerados e etiquetas. **Esta seção prevalece sobre o que, mais abaixo e acima, disser o contrário.**

- **Topo roxo em toda tela** (`.band`): um gradiente radial de `#7A55EE` a `#1F1650`, de borda a borda do painel, igual nos dois temas, com título de 32 px; a ação principal é branca. É o único gradiente do app. Substitui a faixa clara das fichas.
- **Números sem caixa** (`KeyFigures`, 09/12/2026, a pedido do dono: os blocos pareciam feitos por IA): os números formam uma faixa só, dentro do roxo, sem borda, fundo nem cantos, separados por filetes verticais finos (sem filete no alto; 10/12/2026, o dono achou os filetes de cima exagerados e os números soltos e grandes demais). O primeiro é um pouco maior (30 px contra 22 px); os rótulos ficam na mesma altura. O roxo cobre o título e os números (o fundo passa do cabeçalho para a faixa). No celular, duas colunas sem filetes. Só números que o sistema tem. No Painel levam a linha dos seis meses.
- **Toda listagem é uma lista**, um item abaixo do outro (`table.rows` e `.row-list`). Nas telas de lista (Pedidos, Clientes, Produtos, Compras), cada linha tem borda, cantos de 6 px e 8 px de respiro (classe `cards`). Dentro de uma ficha (itens do pedido, pagamentos, histórico, listas das configurações) a lista é plana: sem borda, fundo nem cantos, só um filete entre as linhas (ajuste de 09/12/2026, a pedido do dono: nem tudo vira cartão). O Estoque e os movimentos do Financeiro também são listas planas, no mesmo ajuste. Nunca uma grade de cartões. Nas listas de Pedidos e na ficha do cliente o cabeçalho das colunas fica só para o leitor de tela.
- **Pedido na linha:** foto, cliente e itens; quatro trechos (pedido, compra, entrega, pagamento) sobre a situação em texto; valor e o que falta; o próximo passo. O trilho lateral só abre ao escolher um pedido.
- **Iniciais num círculo colorido** (`Initials`) para pessoas e, no Painel, para produtos.
- **Blocos** só para números, gráfico, formulário e resumo.
- **Painel:** o título é a saudação ("Bom dia, Marina"), sem a linha da data e da loja embaixo (10/12/2026, a pedido do dono); gráfico e "Para fazer" à esquerda, mais vendidos e quem mais deve à direita, e um bloco por pergunta embaixo. Substitui a folha única dividida por filetes.
- **Configurações:** logo no topo, números de plano, equipe e dólar; menu em linhas com ícone; cada assunto num bloco, só com título e texto, sem ícone (09/12/2026, a pedido do dono: os quadrados com ícone pareciam feitos por IA); em Identidade, a prévia do link de pagamento (marcada como exemplo) e a equipe à direita, a partir de 1280 px.

### Proibido

Gradientes fora do topo das telas · glassmorphism · emojis ou caracteres Unicode no lugar de ícones · sombras em superfícies estáticas · cartões soltos com um número dentro · etiquetas de situação com fundo · botões, filtros e campos em pílula · ilustrações em estados vazios · animações de entrada em listas · rótulo pequeno acima de um título · listra colorida na lateral de itens · ícone dentro de botão com texto · marcador decorativo nas abas · controles nativos de lista suspensa e janelas de confirmação do navegador.

---

## 2. Cor

Definidos em `apps/web/src/app/globals.css`.

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--bg` | `#F3F2F6` | `#13171C` | Fundo da aplicação, com menos brilho no tema claro |
| `--surface` | `#FCFBFD` | `#171B21` | Listas, painéis, campos |
| `--surface-subtle` | `#ECEAF1` | `#1F242C` | Hover, quadros neutros |
| `--border` | `#D8D5DF` | `#2A313B` | Divisórias |
| `--border-strong` | `#BCB8C7` | `#3B4452` | Campos, barra de unidade vazia |
| `--text` | `#11151B` | `#E8EBF0` | Texto principal (carvão da marca) |
| `--text-muted` | `#5E687C` | `#A0A9B8` | Rótulos e metadados |
| `--text-faint` | `#8A93A1` | `#6B7485` | **Só elementos não textuais** |
| `--accent` | `#6A42E0` | `#7350E6` | Preenchimento: falta comprar, ação primária |
| `--on-accent` | `#FFFFFF` | `#FFFFFF` | Texto sobre o violeta |
| `--accent-text` | `#5630C4` | `#B6A1FF` | Texto, link, ícone e foco em violeta |
| `--success` | `#12713C` | `#4CCF86` | Comprado, entregue, pago |
| `--warning` | `#8A5300` | `#F2B04A` | Parcial, aguardando |
| `--danger` | `#B42318` | `#FF7A6E` | Erro, indisponível, ação destrutiva |
| `--on-danger` | `#FFFFFF` | `#11151B` | Texto sobre o vermelho |
| `--ink` | `#11151B` | `#06080A` | Navegação e avisos |
| `--chart-sold` | `#6A42E0` | `#8F72F0` | Gráfico: vendido |
| `--chart-received` | `#0B857A` | `#2BB8A6` | Gráfico: recebido |
| `--chart-profit` | `#B36A00` | `#F2B04A` | Gráfico: lucro realizado |
| `--chart-1` a `--chart-5` | `#6A42E0` `#0B857A` `#C98A1C` `#2F6FD6` `#C2417A` | `#8F72F0` `#2BB8A6` `#E0A040` `#5B9BF0` `#E070A0` | Partes de um todo no painel, da maior para a menor (05/12/2026) |
| `--chart-rest` | `#AEB5C1` | `#4A5363` | "Outras" e barras neutras do painel |

**Dois ajustes à paleta da marca, por contraste:**
- o laranja original da folha foi trocado pelo violeta. O texto sobre violeta é branco (6,1:1 no claro) e o texto violeta usa um tom próprio em cada tema (`#5630C4` e `#B6A1FF`);
- o cinza `#667085` fica em 4,4:1 sobre a superfície `#F0F1F3`. O app usa `#5E687C` (4,96:1).

**Superfície escura (`.ink-surface`).** Navegação, a primeira etapa da faixa do painel e avisos são escuros nos dois temas. A classe redefine os tokens localmente (violeta `#7350E6`, texto branco), então os mesmos componentes funcionam dentro e fora dela.

Contraste verificado no navegador: todo texto visível das telas do protótipo atinge WCAG AA (4,5:1) nos temas claro e escuro. O tema segue o sistema, com opção de forçar claro ou escuro. (06/12/2026) O interruptor de modo escuro, sem texto à vista (o nome aparece na dica) e centralizado, desenhado como um céu em que o sol atravessa e vira lua (nuvem de dia, estrelas à noite), fica no rodapé do menu lateral e no "Mais" do celular; a escolha vale para aquele navegador, guardada no cookie `ordely-theme`, e o servidor já entrega a página no tema escolhido. Ao clicar, o tema novo se abre em círculo a partir do interruptor (520 ms); pelo teclado ou com movimento reduzido, a troca é imediata.

---

## 3. Tipografia

- (03/12/2026) **Instrument Sans** em tudo: texto, títulos, números e campos. Substituiu Inter, Archivo e JetBrains Mono, que o dono do projeto reprovou por serem as fontes de todo site feito por IA. A marca continua em Inter (§0).
- (10/12/2026) O título da tela (`PageHeader`) fica em itálico, no mesmo peso e tamanho, para não se confundir com os números do cabeçalho. Pedido do dono, depois de reprovar a versão estreita e a mais leve.- As classes `font-display` e `font-mono` continuam, na mesma família: a primeira aperta o espaçamento dos títulos e números grandes; a segunda liga os algarismos tabulares, só em colunas e tabelas. Número em destaque fora de tabela usa algarismos proporcionais.

Servidas pelo próprio app (`next/font`).

| Uso | Tamanho | Peso |
|---|---|---|
| Número do cabeçalho | 30 px no celular, 40 px no desktop; 48 px no vendido do painel | 600 |
| Título da tela | 22 / 26 px | 600 |
| Título de seção | 14 px | 600 |
| Nome em linha de lista | 15 px no celular, 13 px no desktop | 600 |
| Metadados | 12 px | 400 |
| Título de grupo | 12 px | 700 |
| Campos | 16 px no celular (evita zoom do iOS) | 400 |

---

## 4. Espaço, forma e elevação

- Base de 4 px.
- Linha de lista com no mínimo 56 px; alvo de toque mínimo de 44 px no celular.
- Raios: 4 px em botões, campos, listas suspensas e quadros; 8 px em painéis, diálogos, fotos e no destaque da linha. Redondo só o ponto de situação e o botão de opção.
- Sem sombra em superfícies estáticas. Só painéis, diálogos, listas suspensas e avisos.
- Conteúdo com no máximo 1240 px.
- Na lista de compras em 390 × 844, o primeiro produto começa antes da metade da tela, mesmo com nome longo, categorias e aviso de pedido fora da lista (conferido nos testes de navegador). Para isso, no celular, o nome da lista ocupa uma linha, cortado no fim, e "Sem estimativa" só aparece quando há algum produto sem ela.

---

## 5. Iconografia

Lucide, 17 px no menu lateral e 20 px na navegação móvel. Fora do menu, ícone só nos controles universais sem texto (buscar, fechar, abrir e recolher, remover), sempre com nome acessível (03/12/2026). Cada quadro e barra com significado tem rótulo acessível.

---

## 6. Códigos visuais

### Quadro da linha

| Quadro | Significado |
|---|---|
| Violeta claro com número | Unidades que faltam comprar |
| Neutro com ✓ verde (ícone) | Tudo comprado |
| Neutro com ✕ vermelho (ícone) | Indisponível |
| Tracejado | Rascunho |

### Status

Ponto de 6 px + rótulo.

| Operacional | Ponto | Financeiro | Ponto |
|---|---|---|---|
| Rascunho | contorno cinza | Pendente | cinza |
| Aguardando compra | âmbar | Parcialmente pago | âmbar |
| Parcialmente atendido | âmbar pela metade | Pago | verde |
| Pronto para entrega | contorno verde | Estornado | cinza |
| Entregue | verde | | |
| Cancelado | cinza | | |

**Estimado × realizado:** o estimado aparece em `--text-muted` com o prefixo "≈".

**Unidades:** acima de 12, as barras viram fração ("7/20").

---

## 7. Componentes fundamentais

Seguem os tokens acima, em `apps/web/src/components/`. Componentes novos só quando um padrão se repete três vezes.

| Componente | Notas |
|---|---|
| **Button** | `primary` (violeta), `secondary` (borda), `ghost`, `destructive` (vermelho cheio, para confirmar) e `danger` (texto vermelho, que ainda pede confirmação). Tamanhos `md` (44 px no celular, 40 no desktop), `sm` (44 / 32) e `icon`. `buttonClass` dá a mesma aparência a links. Um único `primary` por tela ou contexto. |
| **Actions** | As ações de uma tela. **Até duas ficam à vista; com mais, só a principal, e o resto entra no botão "Ações"** (decidido pelo dono do projeto em 30/11/2026). Sem principal, tudo entra no menu. O que é destrutivo vai ao fim, em vermelho; o que o perfil ou o momento não permitem não aparece. |
| **BackButton** | O único botão de voltar, lido como "Voltar para …". No desktop, um botão pequeno com seta e o nome do destino ("← Compras"), acima do título; no celular e nas folhas, só a seta, à esquerda do título (03/12/2026). Leva à tela de cima, não ao histórico do navegador. Exceção (07/12/2026): nas telas de conta, voltar é um link de texto "Voltar para …" abaixo do formulário. |
| **PageHeader / Summary** | Voltar, título, uma linha de contexto e ações. `Summary` acrescenta o número principal entre dois filetes, nas telas de um registro. |
| **Panel** | Seção com filete no alto e título, sem caixa. |
| **Pagination** | A única navegação entre páginas: o trecho mostrado ("1–30 de 41") à esquerda; "Anterior", "Página X de Y" e "Próxima" à direita. No celular, os botões ficam só com a seta. Some quando tudo cabe numa página. |
| **StageTabs** e **TabTotal** | As abas do app (02/12/2026, um desenho só): etapa, categoria, situação e as visões de uma tela, com o nome, a fatia da fita e o traço violeta na escolhida. A contagem aparece quando ajuda a escolher (filtros de situação). `inline` serve ao cabeçalho, sem filete. O total da escolhida vem na linha de baixo. `FilterTabs` é o mesmo componente, para filtros com contagem. |
| **ProductPhoto** e **PhotoStack** | A foto do produto, ou a inicial. A pilha sobrepõe só quem tem foto. |
| **Field, Input / Textarea** | Rótulo acima, ajuda abaixo, erro substitui a ajuda. O erro vem pela prop `error` do `Field`, que marca o campo (`aria-invalid`) e o liga à mensagem (`aria-describedby`). Foco com contorno violeta; erro com contorno vermelho. Sem placeholder no lugar de rótulo. Num formulário longo, o erro aparece junto do campo e é repetido acima do botão de envio. |
| **Select** | Toda lista suspensa (Radix Select). Nunca o `<select>` do navegador. |
| **ChoiceGroup** | Até cinco opções à vista, com um toque (forma de pagamento, o que fazer com o valor pago). |
| **DateField** | Calendário em português (`react-day-picker`), sempre com seis semanas: a altura não muda de um mês para outro e o calendário não troca de lado. |
| **CheckRow** | Linha inteira marcável. |
| **Disclosure** | Conteúdo opcional recolhido, com seta. |
| **Combobox com criação** | Cliente, produto e categoria: um botão abre a lista com busca; a última opção é "Criar '{texto}'", que abre a folha de cadastro completa, com o nome já preenchido (05/12/2026). Sobre Radix Popover e `cmdk`. Peça central da criação rápida de pedidos. Quando uma escolha obrigatória falha na validação, o botão e a busca recebem `aria-invalid` e `aria-describedby` apontando para o erro junto do campo. |
| **MoneyInput** | Prefixo da moeda e entrada estilo caixa registradora (os dígitos entram pela direita: 1 → 0,01). Teclado numérico no mobile. |
| **QuantityStepper** | − / campo / +, alvos de 44 px, aceita digitação direta. |
| **RecordList** | Tabela no desktop, lista no celular. |
| **KeyFigures** | A fileira de números das telas: sem caixa, separados por filetes verticais finos; o primeiro, em destaque, um pouco maior. Um componente só para isso (02/12/2026, no lugar do antigo `Figures`). |
| **Tile** | Quadro à esquerda da linha (§6). |
| **Units** | Uma barra por unidade (§6). |
| **StatusIndicator** | Ponto e rótulo, sem fundo (§6). |
| **Sheet** | Painel inferior no celular e lateral no desktop, para ações rápidas. Cabeçalho com **um controle só**: fechar (X) ou, numa etapa interna, voltar. Rodapé só com ações, nunca com outro "fechar". Entra e sai esmaecendo (180 ms na entrada, 140 ms na saída), com 12 a 16 px de deslocamento vindo da borda onde fica; com movimento reduzido, só a opacidade. |
| **ConfirmDialog** | `useConfirm()`: pergunta antes do que não se desfaz e antes de descartar alterações. Dois botões, o da ação repete o verbo. |
| **Toast** | Confirmação de ação com "Desfazer" quando a reversão é segura. Canto inferior; acima da barra de navegação no mobile. Até três empilhados; some em 8 s, e espera enquanto o ponteiro ou o foco estão nele (WCAG 2.2.1). **Erro** (`notify(mensagem, 'error')`) fica até ser fechado e é anunciado na hora. |
| **EmptyState** | Uma frase sobre o que aparece ali e uma ação primária. Sem ilustração. |

**CommandMenu** (⌘K no desktop) continua previsto e não implementado.

---

## 8. Padrões

### Tabelas e listas
- Cabeçalho de colunas no desktop em 12 px e `--text-muted`, sem caixa alta.
- Números alinhados à direita, tabulares. Texto à esquerda.
- A linha inteira é clicável e abre o detalhe. Ações secundárias no menu "⋯" do fim da linha.
- **No mobile, tabelas viram listas** de duas linhas (título e valor principal em cima, metadados e status embaixo). Nada de rolagem horizontal em telas principais.
- Listas longas em páginas, sempre com o componente `Pagination` (decidido em 30/11/2026, no lugar de "carregar mais"). Total visível; sem ele, como na busca de pedidos, só o número da página.

### Busca e filtros
- Busca sempre visível no topo das listas, com foco por `/` no desktop.
- **Filtros rápidos** como segmentos acima da lista, com contagem (ex.: "Todos 84 · Aguardando compra 12 · Prontos 5 · Com saldo 19"). Cobrem 90% dos usos.
- Filtros avançados num popover, aplicados como chips removíveis.
- O estado de filtros e busca fica na URL.
- (04/12/2026) Endereços curtos: a ficha abre pelo número na loja (`/pedidos/41`, `/pedidos/41/editar`, `/clientes/7`, `/produtos/12`, `/compras/3`) e o link de pagamento é `/p/<código>`. Um link antigo, com o id, ainda abre a ficha e troca o endereço pelo número sem recarregar. Número que não existe na loja: "Não encontramos este endereço nesta loja", com o caminho de volta para a lista.

### Formulários
- Nenhuma tela abre com um campo aberto ou com o cursor num campo: a pessoa toca no que quer preencher (05/12/2026). O cursor só se move em resposta a uma ação dela, como o preço do produto sem preço recém-adicionado.
- Validação ao sair do campo e ao enviar, nunca a cada tecla.
- Campos com formato recebem a máscara enquanto se digita (05/12/2026): telefone `(00) 00000-0000` ou `(00) 0000-0000` (com `+` no começo, número de outro país, sem máscara), CPF `000.000.000-00`, CNPJ `00.000.000/0000-00` (também com letras), CEP `00000-000`, UF em maiúsculas. Moeda segue o `MoneyInput`.
- Mensagens de erro dizem o que fazer ("Informe uma quantidade maior que zero"), não só o que está errado.
- No mobile, o botão de envio fica fixo no rodapé e acima do teclado.
- Mudanças não salvas: aviso ao sair.

### Estados de interface
| Estado | Tratamento |
|---|---|
| Carregando | Skeleton no formato real do conteúdo, só depois de 300 ms (evita piscar) |
| Vazio (primeiro uso) | Explicação de uma frase e a ação para começar |
| Vazio (filtro) | "Nenhum pedido com esses filtros", com ação para limpar os filtros |
| Erro | Mensagem clara, botão "Tentar novamente" e detalhe técnico recolhido |
| Sem conexão | Faixa discreta no topo; ações de escrita desabilitadas com explicação |
| Sucesso | Toast curto; a lista reflete a mudança imediatamente |
| Erro de ação | Aviso que fica até ser fechado, com a mensagem do servidor |

### Movimento
- 120 a 180 ms, `ease-out`. Só em mudanças de estado: abrir sheet, expandir linha, toast.
- Botões afundam levemente ao toque (escala 0,975) e links, botões e linhas trocam de cor em 120 a 140 ms (08/12/2026).
- As barras de progresso (caminho do pedido e listas de compras) crescem em 520 ms: mostram o quanto andou.
- "Há alterações por salvar" e "Salvo" sobem 4 px em 180 ms ao aparecer.
- Sem animação de entrada em listas ou páginas. Com movimento reduzido, nada disso se move.

### Carregamento
- (04/12/2026) Nada de "Carregando…" solto. Cada espera tem a forma do que vem, e só aparece depois de 300 ms, para uma resposta rápida não piscar (`components/ui/loading.tsx`).
- **Abertura do aplicativo:** o símbolo da marca se monta peça por peça (base, lado, topo, 1,8 s em ciclo), com uma trilha fina na cor de destaque correndo embaixo. Aparece na hora e fica ao menos 1,4 s ao abrir o app (um ciclo quase inteiro), mesmo com a sessão já pronta; navegar dentro do app não a repete.
- **Fichas** (pedido, cliente, produto, lista, estoque, financeiro, novo pedido): esqueleto da página, com título, quatro blocos e linhas.
- **Listas:** linhas do esqueleto. **Seções:** três linhas.
- As barras do esqueleto têm um brilho que passa da esquerda para a direita em 1,5 s.
- Com movimento reduzido, nada se desloca: as barras, o símbolo e a trilha só pulsam na opacidade.
- `prefers-reduced-motion` desliga tudo, menos mudanças de opacidade.

### Texto da interface
- pt-BR direto e verbal: "Registrar compra", "Confirmar entrega", "Enviar proposta".
- Sem exclamações, sem emojis, sem "Ops!".
- Valores sempre com moeda; datas relativas até 7 dias ("ontem"), absolutas depois.

---

## 9. Navegação e telas principais

### Navegação
- **Desktop (03/12/2026):** menu lateral escuro de 232 px, com ícone e nome em cada destino (os ícones saíram e voltaram no mesmo dia, a pedido do dono do projeto). No alto, a marca Ordely; o símbolo é também o botão de recolher, que aparece no lugar dele ao passar o mouse ou focar; depois os grupos Operação (Painel, Pedidos, Compras, Estoque), Dinheiro (Financeiro) e Cadastros (Clientes, Produtos); no rodapé, o interruptor de modo escuro, Configurações e, logo abaixo, a conta (logo, loja e pessoa; abre trocar de organização, nova organização e sair). Recolhido, o menu vira uma faixa de 56 px só com os ícones (o nome vira a dica), "+" para o pedido novo e Configurações no rodapé; a escolha fica guardada no navegador.
- **Mobile:** barra inferior com Painel, Pedidos, **+** (novo pedido), Compras e Mais (Estoque, Financeiro, Clientes, Produtos, Configurações, o interruptor de modo escuro e a conta).

### Lista de compras — a tela mais importante
Objetivo: em 3 segundos, saber o que falta comprar, quanto e para quem.

- **Cabeçalho do ciclo:** nome, **unidades que faltam** como número principal (com produtos e clientes), gasto, quanto ainda vai gastar (≈), produtos sem estimativa e a barra de progresso do ciclo.
- **Filtros rápidos:** Falta comprar · Parcial · Comprado · Indisponível · Todos. Busca por produto, SKU ou cliente.
- **Agrupamento** por categoria, com título e contagem.
- **Linha do produto:** quadro com a quantidade que falta · nome · quem espera e quantas unidades · barras de unidades · valor a gastar · valor gasto.
- **Mobile:** tocar na linha abre a folha "Registrar compra" com a quantidade que falta já preenchida, custo (de cada unidade ou o total pago, e nesse caso a tela mostra o custo de cada unidade e a diferença de centavos, PRODUCT §6.5), moeda (com a taxa sugerida), a prévia de quem recebe e a confirmação. O aviso de sucesso oferece "Desfazer".
- **Desktop:** o mesmo painel, aberto à direita. A edição inline na tabela ficou para depois, se o uso pedir.
- (01/12/2026) **Registrar várias compras**, no botão "Ações", abre um painel com a moeda no alto e, por produto, quantidade vazia e custo (o rótulo diz "(estimado)" enquanto ninguém o muda), quem recebe e o que vira sobra. O rodapé fixo traz unidades, total na moeda da loja e o botão com a contagem. Com erro, nada é gravado e o produto é marcado.
- (02/12/2026) No desktop, "Falta gastar" e "Gasto" têm cabeçalho sobre as colunas, e o leitor de tela ouve o rótulo junto de cada valor.
- As ações da lista (comprar outro produto, CSV, imprimir, compartilhar, despesa, fechar) ficam no botão "Ações" do cabeçalho, que não empurra o primeiro produto.
- (30/11/2026) As categorias são sub-abas (**Todas** e uma por categoria, quando há mais de uma), com o quanto falta gastar na linha de baixo; cada produto traz a foto. No celular, o aviso de pedido fora da lista ocupa uma linha.
- (30/11/2026) No desktop, o cabeçalho alterna **Produtos · Pedidos · Compras feitas**, com "Corrigir" em cada compra de lista aberta; no celular, as duas últimas abrem em folhas, pelo menu "Ações". O cabeçalho ganha o total dos pedidos e as despesas em telas largas.
- Imprimir: versão de alto contraste, sem cor, agrupada, com caixas de marcação. CSV com os mesmos campos.
- (07/12/2026) "Resultado da lista" ganha o bloco **Câmbio** (trocas, taxa média e sobra em dólar), com "Registrar troca" também no menu "Ações". Com troca registrada, o campo de taxa do dólar fica só de leitura. Loja que vende em dólar não vê o bloco.
- (07/12/2026) Fechar a lista baixa o relatório da viagem (.xlsx, PRODUCT §6.5); na lista fechada, "Ações" traz "Baixar relatório". Se a planilha falhar, o aviso diz que a lista fechou e onde baixar. A planilha usa as cores da marca: faixa de título grafite, cabeçalho violeta, linhas alternadas, totais em destaque, valor negativo em vermelho, filtro e cabeçalho fixos, impressão deitada na largura da página. O Resumo separa Resultado, Compras e Clientes.

### Novo pedido
- Uma tela só, sem passos. Nada vem aberto (05/12/2026): a pessoa toca na escolha do cliente. O cursor vai para o preço do produto sem preço recém-adicionado e, no celular, a barra de navegação dá lugar ao rodapé com o total.
- Cliente (combobox com criação; sem busca, quem comprou há pouco vem primeiro; criar abre a folha do cadastro completo, e um lápis ao lado do nome escolhido abre a mesma folha para editar) → itens (produto com criação pela folha de cadastro e lápis ao lado do nome para editá-lo; abaixo do nome, o SKU e o preço de tabela; quantidade e "Preço neste pedido", preenchido pelo sugerido e editável só para este pedido) → "Detalhes" sempre visíveis: taxa (com a escolha "No pedido" ou "Por produto"; por produto, um campo para cada item, ali mesmo), previsão e observação (decidido em 28/11/2026, no lugar de recolhidos), com o desconto logo abaixo da taxa, recolhido, e aberto quando o pedido já tem desconto (08/12/2026) → adiantamento opcional.
- Total fixo no rodapé, com o botão "Confirmar pedido". "Salvar rascunho" fica como ação secundária.
- A partir de 1024 px (08/12/2026), duas colunas: o preenchimento à esquerda e, parado à direita, o resumo com cliente, unidades, subtotal, desconto, taxa, total e os botões.
- Escolher não leva a outro campo (08/12/2026, no lugar da decisão de 02/12/2026): a busca de produto fecha depois de cada escolha, e um produto sem preço não puxa o cursor para o preço; cada opção traz a foto, quantas unidades já estão no pedido, para quem cuida de compras a sobra, e sempre o preço sugerido e o SKU, em cinza ao lado do nome (05/12/2026). Na busca do cliente, cada opção mostra, também em cinza, o WhatsApp (ou o telefone) e o documento com parte escondida (`***.982.247-**`), para separar clientes de mesmo nome. O cliente escolhido mostra o mesmo abaixo do nome, ou "Sem WhatsApp" e "Sem documento", e o endereço completo. A ficha do pedido lista o endereço em linhas (rua e número, bairro, cidade e UF, CEP). Ao escolher um produto com sobra: aviso inline "2 em sobra: dá para usar depois de salvar o pedido" (a sobra só se aloca a um pedido que já existe, §6.6). Forma de pagamento e tipo de desconto são `ChoiceGroup`, e ⌘ ou Ctrl com Enter confirma o pedido.

### Fichas
Pedido, cliente e produto seguem o mesmo desenho (aprovado em 30/11/2026): voltar, título e uma linha de contexto; as ações (componente `Actions`: a principal e o menu) no cabeçalho, à direita do título, e no celular numa linha própria abaixo dele (02/12/2026); os números (`KeyFigures`), o primeiro em destaque; o que se movimenta à esquerda e os dados à direita (abaixo, no celular e em telas médias). Sem cartões.

- **Pedido:** título "Pedido #n" com o cliente em link; status e ações (principal: a primeira que valer entre Confirmar pedido, Confirmar entrega e Registrar pagamento; no menu: WhatsApp, Enviar proposta, Duplicar, Imprimir recibo, Editar e Cancelar); A receber, Total, Pago e Lucro; o caminho do pedido (08/12/2026): quatro trechos com uma barra preenchida na medida do que andou (verde quando completa, violeta no meio), a marca de concluída, de agora ou de por vir, o nome e a nota em texto; no celular, duas colunas; no trilho da lista, a versão curta, só barra e nome. Os números e o caminho ficam dentro da faixa do cabeçalho; itens em tabela (barras do que foi comprado, entregues, preço, custo com a moeda de origem e a lista), entregas, observações e histórico com "Anotar"; ao lado, pagamentos, resultado e cliente. Os pontos de situação usam um gradiente radial e brilho curto por cor, mantendo sempre o nome textual do estado.
- **Pedido do site (01/12/2026):** enquanto é rascunho, uma faixa sob as etapas diz de onde veio e o número no site, lista os itens que a Ordely não pôs no pedido, o desconto ignorado e o pagamento que o site disse ter recebido. O aviso do pagamento segue à vista, mesmo depois de confirmado, até haver um pagamento registrado. No histórico, "Rascunho recebido de Shopify, nº 1001".
- **Cliente:** no desktop, a carteira ocupa uma coluna lateral com total a receber e navegação Com saldo, Todos e Arquivados; busca e registros ocupam a área principal. No celular, as mesmas situações aparecem em abas acima da lista. Cada registro reúne nome, contato, pedidos, produto mais comprado, valor comprado e saldo, sem cabeçalho de tabela.
- **Cliente:** Novo pedido, Receber (abre a folha que reparte o valor entre os pedidos com saldo, do mais antigo ao mais novo, com cada parte ajustável, PRODUCT §6.8), Enviar saldo, WhatsApp, Editar e Arquivar; pedidos e pagamentos; contato e o que mais compra. O clique na lista abre a ficha, e o cadastro se edita numa folha dentro dela.
- **Produto:** Novo pedido com ele, Compra avulsa, Editar, Duplicar e Inativar; pedidos; compras recentes e cadastro. O clique na lista abre a ficha.

### Estoque
- Lista, e não cartões (decidido pelo dono do projeto em 30/11/2026).
- Cabeçalho: **unidades em mãos** como número principal, com sobras, para entregar e o custo parado em sobras; "Compra avulsa".
- Busca por produto ou SKU e filtros Tudo · Com sobra · Para entregar.
- Uma linha por produto, 20 por página: em mãos, sobra, para entregar, custo parado, quem aguarda entrega, "Alocar" e "Dar baixa". A sobra que um pedido ainda precisa comprar diz "faltam N em pedidos". A linha se abre nas compras que sobraram (custo e origem) e nos pedidos que aguardam entrega. Nas telas estreitas ficam o nome, o número em mãos e o botão de abrir.
- Primeiro as sobras que um pedido está esperando.
- Com estoque vazio, a tela explica quais movimentações aparecem ali e oferece diretamente Registrar compra avulsa ou Ver listas de compras, sem exibir três métricas zeradas.

### Financeiro
- No topo: **a receber** como número principal, entradas, saídas e entradas menos saídas do mês; o mês se escolhe no cabeçalho.
- A receber por cliente vem logo depois dos números principais no celular. No desktop largo, fica à direita dos movimentos; a composição do mês aparece abaixo dele. Movimentos do mês traz o filtro Todos · Entradas · Saídas e o link para o pedido ou a lista.
- Movimentos de 15 em 15 e quem deve de 8 em 8, com `Pagination`; o CSV leva todos.

### Pedidos, Clientes e Produtos (listas)
- Pedidos (30/11/2026): abas Todos, Entregar, Comprar, Receber, Rascunhos, Concluídos e Cancelados, nesta ordem (decidida pelo dono do projeto); Rascunhos e Cancelados só aparecem quando há algum. Abre na primeira etapa com algo a fazer; uma busca procura em todas. Cada aba traz a contagem. No desktop, uma tabela (03/12/2026): Pedido · Cliente e itens (com a foto) · Próximo passo · Falta receber (some quando o trilho está aberto e a tabela fica estreita) · Total; no celular, uma lista de duas linhas. A partir de 1280 px, o pedido escolhido abre no trilho: número e datas, o cliente como título, ações, "Próximo passo" e "Falta receber" em texto, itens, pagamentos com o lucro e histórico.
- (02/12/2026) O saldo da linha fica na cor do texto; âmbar só quando o pedido já foi entregue e não foi pago, a mesma regra do próximo passo "Receber".
- Clientes: ver Fichas. Produtos: lista com a foto; o clique abre a ficha.
- Em Produtos, situação e categoria ficam junto da busca e dos registros, sem uma segunda coluna de navegação. Colunas sem nenhum dado na página atual não ocupam espaço. Clientes mostra as situações e o total a receber acima da lista. Em Compras, listas abertas aparecem em "Em andamento" antes das fechadas em "Concluídas", com contagem por grupo; a situação não precisa repetir-se em cada linha. Cada lista de compras mostra o progresso (barra e "x de y un.", 08/12/2026).
- **Ordenar** (08/12/2026, aguardando aprovação): uma lista suspensa junto da busca. Clientes: Nome, Maior saldo, Maior valor comprado, Pedido mais recente. Produtos: Nome, Mais novos, Maior preço, Menor preço. Estoque: Quem espera primeiro, Nome, Mais unidades, Maior custo parado. Em Clientes e Produtos ela some durante uma busca, que vem por semelhança, e fica no endereço (`?ordem=`).
- **Ações na linha** (08/12/2026): em Clientes, a partir de 768 px, "WhatsApp" e "Novo pedido" ao lado de cada nome; no celular, a linha abre a ficha.
- **Primeiro uso** (08/12/2026): uma lista sem nenhum registro diz o que falta, explica em uma frase o que vai aparecer ali e oferece o próximo passo. Um filtro sem resultado continua com a frase e "Limpar filtros". Sem ilustrações.
- Se a contagem das abas de Clientes falhar, a lista abre em Todos e continua utilizável. Um aviso persistente oferece nova tentativa; os números só aparecem quando puderem ser carregados. Uma falha de atualização em lista paginada mantém os registros anteriores à vista, com aviso de dados possivelmente desatualizados e nova tentativa.

### Configurações
- **Uma navegação só** (08/12/2026, no lugar das abas no alto com um segundo menu dentro de Loja): à esquerda, em dois grupos. **Loja**: Identidade da loja, Operação e mensagens, Integrações e taxas. **Pessoas e conta**: Equipe, Plano e Minha conta. Cada perfil vê só o que alcança; quem não cuida da loja cai direto na própria conta. No celular, a mesma lista numa linha que rola, com o item aberto à vista. As áreas da loja trocam sem recarregar, mantendo os demais formulários montados para preservar rascunhos. O endereço pode pedir a área (`?area=operacao` ou `?area=integracoes`): o aviso de recebimento não conectado no link de pagamento e a volta da autorização do Mercado Pago abrem direto em Integrações e taxas.
- **Seção em duas colunas** (08/12/2026): o nome e o que muda à esquerda, os campos à direita; um sobre o outro em colunas estreitas.
- Conteúdo: **Loja** (organização, contato, vendas, mensagens, logo, pedidos do site (as chaves de API), e-mail que envia, só o Proprietário, e câmbio), **Equipe** (pessoas, convites e o que cada perfil faz), **Plano** (todos veem) e **Minha conta** (nome, senha e aparelhos).
- Cada bloco salva o que é dele, com o botão no próprio bloco. Com mudanças, o botão vira violeta e avisa "Há alterações por salvar"; depois, confirma "Salvo" no mesmo lugar.
- **Taxas de câmbio** (03/12/2026): uma linha por moeda com "1 USD", o nome e, na linha de apoio, a cotação em uso e a hora ("5,6539 (hoje, 16:21) · com margem: 5,8801"), ou "última usada" quando a moeda não tem cotação. Sem escolha salva, a origem aparece como Comercial, o padrão. À direita, a origem (Digitada, Comercial, Turismo — só as que existem para a moeda), o campo da taxa (Digitada) ou da margem em % (cotações) e "Salvar". No celular, os controles descem para a linha de baixo.
- **Plano** (`/configuracoes/plano`, 05/12/2026; a seção simples da aba Loja "não passava credibilidade para assinar", nas palavras do dono do projeto). De cima para baixo:
  - **Meu plano**: uma folha com filetes, como o painel. À esquerda, o nome do plano em 28 px, a situação com um ponto colorido e uma frase com a data e o valor do que vem a seguir (teste até X e a primeira cobrança, próxima cobrança, atraso e quando a loja fica só para consulta, ou o acesso que resta depois de cancelar); "Cancelar assinatura" discreto, em vermelho, só para o Proprietário. À direita, pessoas e pedidos do mês com barra (violeta; no limite, âmbar; acima, vermelha).
  - **Planos**: os três lado a lado numa folha só, com Mensal ou "Anual, 2 meses grátis" nas abas. Cada coluna tem nome, para quem é, o preço por mês em 32 px (no anual, o equivalente mensal e o total do ano), o botão e a lista do que inclui. Aqui o visto verde e o traço cinza são permitidos (exceção à regra de não usar ícone decorativo), com o texto "Inclui"/"Não inclui" para leitor de tela. O plano atual leva um filete violeta no alto e "Seu plano"; o Profissional, "Teste grátis de 14 dias" e o botão violeta. Quem não é Proprietário não vê botões e lê que só ele assina.
  - **Como funciona a cobrança**: seis perguntas em duas colunas com filetes (onde pago, quando cobra, trocar e cancelar, pagamento que falha, percentual sobre vendas, os dados da loja).
  - **Exportar meus dados**, só para o Proprietário.
  - Assinar ou trocar abre uma folha com plano, período, valor e a data da primeira cobrança, e os passos até o Mercado Pago; "Continuar para o Mercado Pago" fica desligado enquanto a cobrança não está ativa, com a frase que explica. Cancelar abre uma folha que diz o que acontece, pergunta o motivo (opcional) e oferece "Manter assinatura" ao lado do botão destrutivo.
  - A faixa de aviso do teste, do atraso e do limite de pedidos leva "Ver planos".
- **Faixa de aviso** no topo do app: limite de pedidos perto ou passado, atraso, teste acabando e somente leitura. Informa e diz o que fazer; não bloqueia a leitura.
- **Console da plataforma** (`/admin`, só quem cuida da plataforma; [ADMIN_CONSOLE.md](ADMIN_CONSOLE.md)): menu na tinta escura e a tela dentro de uma moldura com borda e cantos de 10 px, que rola sozinha (no celular, sem moldura). Números, gráficos e listas ficam em folhas com borda e cantos de 8 px, como no painel (07/12/2026, aprovado em maquete).

### O que o perfil não permite
- A ação some, em vez de aparecer desabilitada. O item de menu também (sem "Compras" para o Vendedor, sem "+" para o Comprador).
- Quem só consulta abre o registro com os campos travados.
- Uma tela aberta pelo endereço, sem permissão, diz isso e leva ao painel.

### Painel
- **Mesa de análise** (05/12/2026, escolhida pelo dono do projeto entre três maquetes, porque o painel de 03/12 parecia "uma lista de texto"; ele pediu "um BI completo"). Substitui o desenho de 03/12, que punha o mês à esquerda, "Para fazer" à direita e três colunas de texto embaixo.
- **Uma folha só**, com borda e cantos de 8 px, dividida em quadros por filetes de 1 px, sem cartões soltos nem sombra.
- **No alto, a fileira de números do mês**: "Vendido em <mês>" em destaque, recebido, lucro realizado e ticket médio, cada um com a variação sobre o mês anterior e a linha dos seis meses embaixo. Na última posição fica "A receber", com a parte acima de 30 dias em âmbar e a barra repartida por idade no lugar da linha; com uma idade só, a barra sai inteira de uma cor e some (10/12/2026). No celular, o vendido ocupa a largura e os outros ficam dois por linha.
- **Depois, o gráfico dos seis meses** (2/3 da largura): vendido em barras, o mês escolhido em violeta cheio e os outros claros; recebido em linha cheia com círculos e lucro realizado em linha tracejada com quadrados, para não depender só da cor. O eixo tem cinco marcas redondas ("40 mil"). Ao passar o mouse, os números do mês. A tabela com todos os números continua em "Ver os números dos seis meses" e é o que o leitor de tela lê.
- **"Para fazer" ao lado do gráfico** (no celular, antes dele; PRODUCT §8): comprar (as unidades e os pedidos sem lista), atrasados, rascunhos (confirmados na própria linha), prontos, entregues com saldo e indisponíveis. Cada assunto se abre nos itens com a ação direta.
- **Embaixo, dois blocos de três quadros, um por pergunta**: "Vendas por categoria" (rosca com o total no meio e a lista com valor e parte; a rosca fica acima da lista até 1536 px), "Produtos mais vendidos" (com as unidades), "Vendido e recebido por semana" (barras lado a lado), "A receber" (barra por idade e uma linha por parte; o valor acima de 30 dias em âmbar), "Quem mais deve" (os cinco maiores, com a data do mais antigo; a barra fica âmbar quando a dívida passa de 30 dias) e "Melhores clientes" (com os pedidos).
- Nas listas ordenadas, cada linha tem uma barra fina embaixo, do tamanho proporcional à maior. É a exceção à regra "sem medidores nas linhas" (§1), só no painel.
- Os gráficos são SVG desenhados na largura real do quadro (`features/dashboard/charts.tsx`), com o texto sempre no mesmo tamanho, e ficam fora do leitor de tela: os números estão escritos ao lado ou numa tabela.
- Quem não vê o financeiro fica com as contagens do mês (pedidos, prontos e com saldo) e "Para fazer".
- **Sem nenhum pedido, "Primeiros passos"** (04/12/2026, onboarding da E14): uma lista numerada em texto, sem ícones nem barra de progresso. Loja (logo ou WhatsApp), produtos, primeiro pedido, compras e equipe, cada passo só para quem tem a permissão. O próximo passo tem o botão principal; os outros, um link; os feitos ficam marcados "· feito". Some quando chega o primeiro pedido.
- Todo número ou gráfico novo responde a uma pergunta e tem definição no PRODUCT §8.

### Páginas abertas sem conta
- (04/12/2026, E14) **Conheça** (`/conheca`), **Ajuda** (`/ajuda`), **Privacidade** e **Termos** dividem a mesma moldura: faixa escura com a marca (leva a Conheça), "Ajuda" e "Entrar"; no rodapé, os documentos e o e-mail de contato. Coluna de 720 px, só texto.
- Conheça: a frase da marca como título, uma frase de para quem é, "Criar conta" e "Entrar"; o fluxo em cinco passos numerados, para quem é e o que não é, e o preço. Sem ilustração, ícone, depoimento ou número inventado.
- Ajuda: perguntas curtas por assunto (começar, pedidos, lista de compras, entrega e pagamento, equipe, dados), com o índice no alto. O texto segue o PRODUCT §6: mudar uma regra lá é mudar a ajuda.
- As telas de entrada levam a Conheça, Ajuda, Privacidade e Termos.

### Página de pagamento
- (04/12/2026, E11) `/p/<código>`, com 12 letras e números, é da loja, não da Ordely. Uma faixa suave da cor de destaque no alto; no topo, logo da loja (ou a inicial num quadrado da cor de destaque), nome, número do pedido, primeiro nome do cliente e data. No celular é uma coluna de 440 px com o pagamento primeiro; no computador são duas colunas, com o pagamento fixo à direita. Cartão de pagamento: o valor grande ("Valor a pagar" ou "Sinal do pedido"), uma frase sobre o que ele cobre, "Pix ou cartão de crédito" em texto e o botão "Pagar R$ X"; abaixo, "Como funciona" em três passos. Ao lado: os itens com foto do produto (ou a inicial), quantidade × preço e total, seguidos de subtotal, desconto, taxa, total do pedido em destaque, já pago e a cotação do dólar (o que falta pagar fica no cartão de pagamento); "Entrega" com a situação em palavras do cliente e a previsão; "Pagamentos" já feitos (data, forma, valor; devolução à parte); e "Fale com a loja" com telefone (WhatsApp), e-mail e endereço cadastrados. Sem ícones nem barras de progresso: tudo em texto. Quando o link não vale, o motivo ocupa o cartão; pago, um sinal de confirmação cresce e assenta. A Ordely aparece só numa linha no rodapé, com o símbolo.
- Na volta do provedor, a página avisa que a confirmação chega em instantes e confere sozinha por um minuto.
- Na ficha do pedido, "Link de pagamento" abre uma folha. Ao criar: o valor em destaque, "Saldo inteiro" ou "Um sinal" (sugestões de 30% e 50%, em reais redondos) e "Gerar link". Com o link ativo: o valor, "Ativo" com data e autor, o endereço sem `https://` com "Copiar", "Enviar no WhatsApp", a mensagem recolhida, "Ver como o cliente vê", "Mudar o valor" e "Desativar". Nas configurações, "Recebimento por link" fica só para o Proprietário.

---

## 10. Validação antes de construir telas

Antes da E3, construir um **protótipo navegável** com dados fictícios realistas de três telas: lista de compras (mobile e desktop), novo pedido (mobile) e detalhe do pedido. O objetivo:
1. aprovar paleta, tipografia e densidade;
2. medir se um pedido sai em menos de 30 segundos no celular;
3. testar a leitura da lista de compras com 40 ou mais produtos.

O resultado ajusta os tokens deste documento, e a partir daí eles viram contrato.

### Estado do protótipo (28/11/2026)

Disponível em `/prototipo`, com dados fictícios em memória e as regras de `packages/domain`: painel, pedidos, novo pedido, detalhe do pedido e lista de compras, nos temas claro e escuro.

**Tempo de pedido:** 39 s estimados para cliente novo e dois produtos novos (ROADMAP, E1), acima da meta de 30 s. Falta confirmar com uma pessoa num celular.

**Diferenças em relação à §9**
- no desktop, o registro de compra abre o painel lateral; não há edição inline na tabela;
- impressão e CSV da lista não estão no protótipo;
- **[DECIDIDO]** (28/11/2026) `Sheet` e `Combobox` passaram para Radix e `cmdk` (base do shadcn/ui), também no protótipo.

---

## 11. Uso de skills de design

Várias skills de design já estão instaladas no ambiente (por exemplo `impeccable`, `taste-skill`, `design-system`). Usar muitas ao mesmo tempo produz direções conflitantes.

**Regra:** **este documento é a fonte de verdade.** Uma skill de crítica e auditoria (recomendação: `impeccable`, nos modos de crítica e auditoria) pode ser usada para revisar telas *contra* este documento, nunca para escolher uma direção nova. Skills de domínio ERP não são usadas, para não puxar o produto nessa direção.

- (09/12/2026) "Novo pedido" saiu do menu lateral: no desktop é o botão principal no topo da tela Pedidos; no celular continua no "+" da barra inferior.
