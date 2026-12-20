# Ordely — Direção visual e design system

> **Status: direção atual pedida em 19/12/2026, "Vidro líquido, uma cor só"**, a partir de dois vídeos de referência e das correções do dono do projeto: um painel de vidro sobre fundo escuro e a limpeza, passo a passo, de um painel "com cara de IA". Substitui a direção "Fluxo e gestão" (28/11 a 15/12/2026), com o topo roxo, as listas planas e o menu lateral. Antes recebemos o catálogo de marca (`docs/brand/`), que define símbolo, logotipo, paleta, tipografia e a frase de apresentação. Tokens, tipografia e componentes abaixo são os que estão no código.

---

## 0. Marca

Arquivos de origem em [`docs/brand/`](brand/); os usados pelo app, em `apps/web/public/`.

- **Cor (30/11/2026):** a marca passou de laranja para **violeta**, a pedido do dono do projeto, porque o laranja lembrava o de outro produto (Claude). O desenho não mudou.
- **Fonte:** os vetores de [`brand/`](brand/). Foram redesenhados a partir da [folha de marca laranja](brand/anterior/identidade-visual-laranja.png), recebida em 29/11/2026, que vale para o desenho e não para a cor. A marca anterior a ela está na mesma pasta.
- **Frase:** "Da demanda à compra, em um só lugar."
- **Símbolo:** uma fita violeta em degradê que forma um "O" aberto, com cauda. Em [`ordely-symbol.svg`](brand/ordely-symbol.svg) e, no app, no componente `BrandMark`.
- **Logotipo:** símbolo + "Ordely" em Inter 700, espaçamento −0,035 em, com ™.
- **Ícones:** favicon 16, 32 e 48 px, ícone da Apple 180 px e do app 192 e 512 px, com o símbolo sobre carvão. Imagem de compartilhamento 1200 × 630. Os endereços do favicon e do ícone da Apple levam uma versão (`?v=2`, em `layout.tsx`), que muda a cada troca dos ícones para o navegador não seguir mostrando o antigo.

| Fundo   | Arquivo                                                                                                               |
| ------- | --------------------------------------------------------------------------------------------------------------------- |
| Escuro  | [`ordely-logo-on-dark.svg`](brand/ordely-logo-on-dark.svg)                                                            |
| Claro   | [`ordely-logo-on-light.svg`](brand/ordely-logo-on-light.svg)                                                          |
| Violeta | [`ordely-logo-on-violet.svg`](brand/ordely-logo-on-violet.svg), com o [símbolo branco](brand/ordely-symbol-white.svg) |

O degradê da fita é só do símbolo: não se estende a botões nem a gráficos.

**[ABERTO] Arquivos originais.** O desenho vetorial é uma reprodução fiel da folha, não o arquivo do autor. Se ele existir, substituir.

**[ABERTO] Logotipo em curvas.** Os SVGs usam texto vivo e dependem de a fonte Inter estar instalada. **Recomendação:** exportar o logotipo com o texto convertido em curvas.

**[ABERTO] Marca registrada.** A folha usa ™; a disponibilidade do nome ainda não foi verificada (PRODUCT §1).

---

**Telas de conta.** (19/12/2026) Todas as telas fora da área autenticada ficam sempre no tema escuro e têm duas partes. _O palco_: o gato operando a máquina que transforma a conversa do celular em pedidos, caixas e recibo (`public/auth-workshop.webp`, trazida do PR #5, de Isaac Almeida), com luzes pulsando, o pedido descendo pelo tubo e a esteira andando (`features/auth/login-workshop.tsx`), sobre luz roxa, sem cenário. _O formulário_, numa folha de vidro no celular: marca no alto, título à esquerda (34 px; 44 px no desktop), campos e botões de 48 px numa coluna de até 420 px, e os links públicos no pé. A partir de 1024 px não há folha: o gato fica à esquerda e o formulário à direita, direto sobre o fundo escuro, com luz roxa só atrás do gato, num conjunto centralizado de até 1200 px; no celular o gato aparece inteiro no alto e a folha vem logo abaixo, sem cobri-lo. A folha não tem borda nem fio de luz. Entre as telas de conta, o fundo e o gato ficam parados (`app/(auth)/layout.tsx`) e só o formulário troca (`use-sheet-swap.ts`): o antigo sai para a esquerda em 180 ms, o novo entra pela direita, bloco a bloco, em 420 ms, e a altura acompanha; na volta para Entrar, o sentido se inverte. Com movimento reduzido, só esmaece. A senha tem um botão que a mostra (`PasswordField`), e "Esqueci a senha" fica na linha do rótulo dela. Ao entrar com a senha, uma caixa violeta atravessa a tela até a porta em 740 ms e a navegação começa 320 ms depois; enquanto isso, o formulário fica inerte. Quem ligou a verificação em duas etapas vai direto para o código, sem a entrega. Com movimento reduzido, nada se move e a navegação é imediata. As cores vivas da ilustração não se aplicam ao restante da interface.

**E-mails.** Um modelo só, em [`email-template.ts`](../apps/api/src/infrastructure/email-template.ts): no topo, a arte de apresentação da marca (a mesma imagem de compartilhamento, `ordely-open-graph.png`, que traz o logotipo e a frase; sem imagens, aparece o nome), título grande, uma frase, um painel com os dados da mensagem (loja, perfil, conta), um botão violeta de largura total com texto branco, o prazo do link e o endereço por extenso. O rodapé lembra que a Ordely nunca pede a senha por e-mail. Tem versão em modo escuro para os leitores que a aceitam e sempre acompanha a versão em texto. Os dados do painel nunca levam endereços: o primeiro endereço do texto é o da ação.

---

## 1. Direção

### Vidro líquido, uma cor só (19/12/2026)

Quem usa a Ordely está conduzindo pedidos: vender, comprar, entregar, receber. A interface é uma mesa de painéis de vidro líquido sobre um fundo neutro, e **o roxo é a única cor**. **Esta seção prevalece sobre o que, mais abaixo, disser o contrário.**

- **Uma cor só.** Nada de azul, ciano, rosa, verde ou âmbar. Séries, partes e situações se separam pelo tom de roxo, pelo traço e pela palavra. A exceção é o vermelho de erro e do que não tem volta. A arte das telas de conta e o botão do Google mantêm as cores próprias.
- **Fundo neutro com roxo fraco.** Quase preto no escuro, cinza no claro, com luzes roxas largas e fracas em dois cantos e no meio (`body::before`, `--glow-*`), que dão ao vidro o que deixar passar. É o único degradê de cor do app: painéis e botões são de cor lisa.
- **Vidro líquido, como o da Apple** (`.glass`, com o respiro `.pane`): a única superfície do app. Véu translúcido, cantos de 22 px e um fio de luz de 1 px na borda (`--edge`), forte nos cantos de onde a luz vem e quase nada no resto. **Sem relevo nem brilho por dentro.** As peças da navegação (`float`) levam a lente (`components/ui/lens.tsx`): o que passa por trás aparece e se curva na borda. A refração depende do Chrome ou do Edge; nos outros navegadores fica o desfoque. Menus, folhas e diálogos são mais cheios e só desfocam. Vidro dentro de vidro, de folha ou de diálogo não se repete: o de dentro vira só uma seção.
- **Painel de destaque** (`.hero`): no escuro, roxo fosco, com o botão principal branco; no claro, o vidro mais claro da tela, com o botão em roxo.
- **Navegação no alto**, numa cápsula; não há menu lateral. No celular, a barra inferior flutua.
- **Sem fileira de cartões de indicadores.** Um número aparece uma vez, no painel a que pertence. Nas listas, a contagem fica nas abas e o total na linha abaixo delas. Nas fichas e no Financeiro, os números dividem um painel de destaque só (`KeyFigures`): o primeiro grande, os outros ao lado.
- **Centavos apagados** nos números em destaque (`Figure`).
- **16 px** entre todos os painéis e blocos, sempre.
- **A ação mais importante fica no alto, à direita.** Em "Exportar movimentos", apontar ou focar mostra o mês que será exportado.
- **Listas**: a lista inteira é um painel, com filetes entre as linhas e a situação em texto, com o andamento em quatro traços (pedido, compra, entrega e pagamento) ao lado, sem etiqueta nem cápsula (20/12/2026). O destaque da linha sob o mouse é um bloco arredondado, solto da borda do painel, e os filetes vizinhos somem enquanto ele aparece: nunca duas linhas encostadas. **Produtos** são cartões com a foto em destaque, quatro por linha no desktop e dois no celular.
- **Barra de uma lista**: abas à esquerda; busca (288 px) e ordem à direita, em cápsula, na mesma linha. A busca não se estica.
- **Painéis vizinhos terminam na mesma altura** no Painel, e os textos equivalentes ficam na mesma linha de base.
- **Linhas divisórias só entre itens de uma lista**; entre assuntos, espaço.
- **Lista de compras**: produtos à esquerda; à direita, o andamento (painel de destaque) e o resultado. Situação sem nenhum produto não vira aba. Sem lista aberta, a tela Compras diz quantos pedidos esperam uma.
- **A troca de tela** (`components/glass-morph.tsx`) é um movimento só, de 260 ms (§8).
- **Dois temas, o mesmo desenho.** O escuro é o padrão; o botão de sol e lua, no alto ao lado das configurações (no celular, em "Mais"), troca para o claro e guarda a escolha por um ano naquele navegador (`lib/theme.ts`). O tema novo se abre em círculo a partir do botão. No escuro, os painéis são de vidro roxo, suave; no claro, tudo puxa para o cinza e o roxo fica em botões, abas, etiquetas e gráficos. Os avisos rápidos e as telas de conta são escuros nos dois.

O que continua valendo das direções anteriores:

- **O próximo passo em palavras** ("Entregar 2 un.", "Receber") e a situação sempre escrita, nunca só por cor.
- **Caminho do pedido** em quatro trechos preenchidos na medida do que andou (§6).
- **Foto do produto** nas listas; sem foto, a inicial. Iniciais em círculo colorido para pessoas.
- **O registro escolhido ao lado da lista** a partir de 1280 px, agora num painel.
- **Uma ação principal por tela**, em violeta.
- **Uma barra por unidade** pedida, preenchida quando atendida.
- **Tudo o que é clicável mostra a mãozinha**; desabilitado mostra o cursor de bloqueado.
- **Telas de conta** mantêm a arte da oficina (§0).

### Proibido

Superfície opaca no lugar do vidro · relevo ou brilho interno no vidro · vidro dentro de vidro · qualquer cor que não seja o roxo (fora o vermelho de erro) · degradê em painel ou botão · fileira de cartões de indicadores · número repetido na mesma tela · emojis ou caracteres Unicode no lugar de ícones · ilustrações em estados vazios · rótulo pequeno acima de um título · listra colorida na lateral de itens · ícone dentro de botão com texto · controles nativos de lista suspensa e janelas de confirmação do navegador.

---

## 2. Cor

Definidos em `apps/web/src/app/globals.css`.

| Token                                       | Escuro                                            | Claro                                             | Uso                                     |
| ------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- | --------------------------------------- |
| `--canvas`                                  | `#0F0F11`                                         | `#D6D6D8`                                         | Fundo                                   |
| `--glow-near` / `--glow-mid` / `--glow-far` | roxo `#7048E6` a 34% / 12% / 26%                  | roxo `#7048E6` a 36% / 20% / 30%                  | As luzes do fundo                       |
| `--panel`                                   | lilás `#B4A5F5` a 7%                              | branco a 19%                                      | Painel                                  |
| `--panel-lead`                              | roxo `#8060EB` a 20%                              | branco a 28%                                      | Painel de destaque                      |
| `--raised`                                  | roxo `#3E365A` a 50%                              | branco a 34%                                      | Navegação, com a lente                  |
| `--raised-dense`                            | `#241F34` a 72%                                   | `#F0EFF4` a 70%                                   | Menus, folhas e diálogos, com desfoque  |
| `--surface`                                 | lilás `#C8BCFF` a 5%                              | branco a 26%                                      | Campos, botões e quadros                |
| `--surface-subtle`                          | lilás `#C8BCFF` a 11%                             | `#18181B` a 8%                                    | Hover e trilhos                         |
| `--border`                                  | lilás `#BEAFFF` a 12%                             | `#18181B` a 10%                                   | Divisórias                              |
| `--border-strong`                           | lilás `#C8BCFF` a 24%                             | `#18181B` a 24%                                   | Contorno de campo                       |
| `--text`                                    | `#F4F4F5`                                         | `#19191C`                                         | Texto                                   |
| `--text-muted`                              | `#B8B4C6`                                         | `#45454E`                                         | Rótulos (no destaque escuro, `#D6CFF0`) |
| `--text-faint`                              | `#7C7C86`                                         | `#7A7A84`                                         | **Só elementos não textuais**           |
| `--accent`                                  | `#6A3FE0`                                         | `#6A3FE0`                                         | Ação primária, com texto branco (6,2:1) |
| `--accent-text`                             | `#C4B2FF`                                         | `#4519B0`                                         | Texto, link, ícone e foco               |
| `--success`                                 | `#B9A2FF`                                         | `#4F26C2`                                         | Concluído                               |
| `--warning`                                 | `#E4DCFF`                                         | `#4A2A9C`                                         | Parado ou aguardando                    |
| `--danger`                                  | `#FF9A8F`                                         | `#A51D16`                                         | Erro, atraso e ação destrutiva          |
| `--chart-1` a `--chart-5`                   | `#8B63F5` `#C4B2FF` `#6A3FE0` `#EBE3FF` `#A184FF` | `#6A3FE0` `#9A7CF5` `#3D1F99` `#C9B8FB` `#7F63C9` | Partes de um todo                       |
| `--chart-rest`                              | `#6B6B75`                                         | `#A3A3AD`                                         | "Outras"                                |

O tema claro troca só o valor das variáveis, em `:root[data-theme='light']`.

**Contraste.** Rótulos e texto ficam acima de 4,5:1 no fundo, nos painéis e no destaque. Os véus são translúcidos: ao mexer neles, medir de novo com o axe nos dois temas.

**Planilhas e papel** (19/12/2026). Tudo o que sai do app tem o mesmo desenho: o roxo sobre branco, sem vidro nem degradê.

- **Planilha (.xlsx, `lib/xlsx.ts`).** Faixa roxa escura com o título, a loja e o dia em que foi gerada, e a marca da loja na ponta direita (a logo ou, sem ela, as iniciais); cabeçalho `#6A3FE0` com filtro, fixo ao rolar e repetido em cada página; linhas alternadas; total sobre lilás `#EFEAFD`. O resumo abre com três números em cartões. Entrada de dinheiro em roxo; vermelho só para resultado negativo. Não há exportação em CSV: ele não guarda formato.
- **Papel (`components/paper.tsx`).** Recibo e lista de compras usam a mesma folha A4: loja à esquerda, documento à direita, tabela com cabeçalho roxo e o número principal sobre lilás. A margem e o cabeçalho da tabela se repetem em cada página, e as cores saem mesmo com "gráficos de segundo plano" desligado.

---

## 3. Tipografia

- (03/12/2026) **Instrument Sans** em tudo: texto, títulos, números e campos. Substituiu Inter, Archivo e JetBrains Mono, que o dono do projeto reprovou por serem as fontes de todo site feito por IA. A marca continua em Inter (§0).
- (19/12/2026) O título da tela é reto e de peso médio, em 24 px no celular e 34 px no desktop, com a linha de contexto acima dele.
- As classes `font-display` e `font-mono` continuam, na mesma família: a primeira aperta o espaçamento dos títulos e números grandes; a segunda liga os algarismos tabulares, só em colunas e tabelas. Número em destaque fora de tabela usa algarismos proporcionais.

Servidas pelo próprio app (`next/font`).

| Uso                    | Tamanho                                                           | Peso |
| ---------------------- | ----------------------------------------------------------------- | ---- |
| Número do cabeçalho    | 34 px no celular, 40 px no desktop; 20 a 26 px nos que acompanham | 500  |
| Título da tela         | 22 / 26 px                                                        | 600  |
| Título de seção        | 14 px                                                             | 600  |
| Nome em linha de lista | 15 px no celular, 13 px no desktop                                | 600  |
| Metadados              | 12 px                                                             | 400  |
| Título de grupo        | 12 px                                                             | 700  |
| Campos                 | 16 px no celular (evita zoom do iOS)                              | 400  |

---

## 4. Espaço, forma e elevação

- Base de 4 px.
- Linha de lista com no mínimo 56 px; alvo de toque mínimo de 44 px no celular.
- Raios: botões em cápsula, 8 px em campos, 10 px em quadros e itens do menu, 16 px nos menus, 22 px nos painéis, folhas e diálogos.
- O vidro tem o fio de luz na borda (`--edge`) e uma sombra curta por baixo.
- Conteúdo com no máximo 1240 px.
- Na lista de compras em 390 × 844, o primeiro produto começa antes da metade da tela, mesmo com nome longo, categorias e aviso de pedido fora da lista (conferido nos testes de navegador). Para isso, no celular, o nome da lista ocupa uma linha, cortado no fim, e "Sem estimativa" só aparece quando há algum produto sem ela. O cartão do andamento tem duas linhas (20/12/2026): o que falta comprar ao lado do que falta gastar e, abaixo, a barra com a contagem; o gasto fica em "Resultado da lista".

---

## 5. Iconografia

Lucide, 18 px no alto e 20 px na navegação móvel. Cartão de número não leva ícone (19/12/2026). Fora da navegação, ícone só nos controles universais sem texto (buscar, fechar, abrir e recolher, remover), sempre com nome acessível (03/12/2026). Cada quadro e barra com significado tem rótulo acessível.

---

## 6. Códigos visuais

### Quadro da linha

| Quadro                        | Significado                 |
| ----------------------------- | --------------------------- |
| Violeta claro com número      | Unidades que faltam comprar |
| Neutro com ✓ roxo (ícone)     | Tudo comprado               |
| Neutro com ✕ vermelho (ícone) | Indisponível                |
| Tracejado                     | Rascunho                    |

### Status

Ponto de 6 px + rótulo.

| Operacional           | Ponto          | Financeiro        | Ponto          |
| --------------------- | -------------- | ----------------- | -------------- |
| Rascunho              | contorno cinza | Pendente          | cinza          |
| Aguardando compra     | meio cheio     | Parcialmente pago | meio cheio     |
| Parcialmente atendido | meio cheio     | Pago              | cheio          |
| Pronto para entrega   | cheio, claro   | Estornado         | contorno cinza |
| Entregue              | cheio          |                   |                |
| Cancelado             | cinza          |                   |                |

**Estimado × realizado:** o estimado aparece em `--text-muted` com o prefixo "≈".

**Unidades:** acima de 12, as barras viram fração ("7/20").

---

## 7. Componentes fundamentais

Seguem os tokens acima, em `apps/web/src/components/`. Componentes novos só quando um padrão se repete três vezes.

| Componente                        | Notas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Button**                        | `primary` (violeta), `secondary` (borda), `ghost`, `destructive` (vermelho cheio, para confirmar) e `danger` (texto vermelho, que ainda pede confirmação). Tamanhos `md` (44 px no celular, 40 no desktop), `sm` (44 / 32) e `icon`. `buttonClass` dá a mesma aparência a links. Um único `primary` por tela ou contexto.                                                                                                                                                                                                                                                                                                                                                                                  |
| **Actions**                       | As ações de uma tela. **Até duas ficam à vista; com mais, só a principal, e o resto entra no botão "Ações"** (decidido pelo dono do projeto em 30/11/2026). Sem principal, tudo entra no menu. O que é destrutivo vai ao fim, em vermelho; o que o perfil ou o momento não permitem não aparece.                                                                                                                                                                                                                                                                                                                                                                                                           |
| **BackButton**                    | O único botão de voltar, lido como "Voltar para …": a seta num círculo, à esquerda do título, em todos os tamanhos de tela (19/12/2026). Leva à tela de cima, não ao histórico do navegador. Nas folhas, uma cápsula com o nome do destino. Exceção (07/12/2026): nas telas de conta, voltar é um link de texto "Voltar para …" abaixo do formulário.                                                                                                                                                                                                                                                                                                                                                      |
| **PageHeader / Summary**          | Voltar, título, uma linha de contexto e ações. `Summary` acrescenta os painéis de números, nas telas de um registro.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Panel**                         | Seção com título num painel de vidro; dentro de outro vidro, só a seção.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Pagination**                    | A única navegação entre páginas: o trecho mostrado ("1–30 de 41") à esquerda; "Anterior", "Página X de Y" e "Próxima" à direita. No celular, os botões ficam só com a seta. Some quando tudo cabe numa página.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **StageTabs** e **TabTotal**      | As abas do app (19/12/2026): uma cápsula, com o fundo roxo que desliza até a escolhida (`SlidingPill`, o mesmo da navegação) e a contagem quando ajuda a escolher. `soft` é o segundo nível, abaixo de outras abas: sem cápsula e com fundo discreto. O conteúdo fica num `TabPanel`, que entra do lado da aba escolhida. O total vem na linha de baixo. `FilterTabs` é o mesmo componente, para filtros.                                                                                                                                                                                                                                                                                                  |
| **ProductPhoto** e **PhotoStack** | A foto do produto, ou a inicial. A pilha sobrepõe só quem tem foto.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Field, Input / Textarea**       | Rótulo acima, ajuda abaixo, erro substitui a ajuda. Campo sem o qual não dá para salvar leva a prop `required`: asterisco roxo ao lado do nome e `aria-required` no controle; sem asterisco, é opcional. Não há legenda explicando o asterisco em nenhuma tela. O que só às vezes é obrigatório, como o motivo de uma baixa, ganha o asterisco na hora (19/12/2026). O erro vem pela prop `error` do `Field`, que marca o campo (`aria-invalid`) e o liga à mensagem (`aria-describedby`). Foco com contorno violeta; erro com contorno vermelho. Sem placeholder no lugar de rótulo. Num formulário longo, o erro aparece junto do campo e é repetido acima do botão de envio. |
| **Select**                        | Toda lista suspensa (Radix Select). Nunca o `<select>` do navegador.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **ChoiceGroup**                   | Até cinco opções à vista, com um toque (forma de pagamento, o que fazer com o valor pago).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **DateField**                     | Calendário em português (`react-day-picker`), sempre com seis semanas: a altura não muda de um mês para outro e o calendário não troca de lado.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **CheckRow**                      | Linha inteira marcável.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Disclosure**                    | Conteúdo opcional recolhido, com seta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Combobox com criação**          | Cliente, produto e categoria: um botão abre a lista com busca; a última opção é "Criar '{texto}'", que abre a folha de cadastro completa, com o nome já preenchido (05/12/2026). Sobre Radix Popover e `cmdk`. Peça central da criação rápida de pedidos. Quando uma escolha obrigatória falha na validação, o botão e a busca recebem `aria-invalid` e `aria-describedby` apontando para o erro junto do campo.                                                                                                                                                                                                                                                                                           |
| **MoneyInput**                    | Prefixo da moeda e entrada estilo caixa registradora (os dígitos entram pela direita: 1 → 0,01). Teclado numérico no mobile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **QuantityStepper**               | − / campo / +, alvos de 44 px, aceita digitação direta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **RecordList**                    | Tabela no desktop, lista no celular.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **KeyFigures**                    | Os números de um registro numa faixa baixa de destaque: o principal à esquerda e os outros à direita, com os rótulos na mesma linha. `FigureTiles` põe um número por painel, dois a dois, no Painel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Tile**                          | Quadro à esquerda da linha (§6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Units**                         | Uma barra por unidade (§6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **StatusIndicator**               | Ponto e rótulo, sem fundo (§6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Sheet**                         | Painel inferior no celular e lateral no desktop, para ações rápidas. Cabeçalho com **um controle só**: fechar (X) ou, numa etapa interna, voltar. Rodapé só com ações, nunca com outro "fechar". Entra e sai esmaecendo (180 ms na entrada, 140 ms na saída), com 12 a 16 px de deslocamento vindo da borda onde fica; com movimento reduzido, só a opacidade.                                                                                                                                                                                                                                                                                                                                             |
| **ConfirmDialog**                 | `useConfirm()`: pergunta antes do que não se desfaz e antes de descartar alterações. Dois botões, o da ação repete o verbo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Toast**                         | Confirmação de ação com "Desfazer" quando a reversão é segura. Canto inferior; acima da barra de navegação no mobile. Até três empilhados; some em 8 s, e espera enquanto o ponteiro ou o foco estão nele (WCAG 2.2.1). **Erro** (`notify(mensagem, 'error')`) fica até ser fechado e é anunciado na hora.                                                                                                                                                                                                                                                                                                                                                                                                 |
| **EmptyState**                    | Uma frase sobre o que aparece ali e uma ação primária. Sem ilustração.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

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

| Estado               | Tratamento                                                               |
| -------------------- | ------------------------------------------------------------------------ |
| Carregando           | Skeleton no formato real do conteúdo, só depois de 300 ms (evita piscar) |
| Vazio (primeiro uso) | Explicação de uma frase e a ação para começar                            |
| Vazio (filtro)       | "Nenhum pedido com esses filtros", com ação para limpar os filtros       |
| Erro                 | Mensagem clara, botão "Tentar novamente" e detalhe técnico recolhido     |
| Sem conexão          | Faixa discreta no topo; ações de escrita desabilitadas com explicação    |
| Sucesso              | Toast curto; a lista reflete a mudança imediatamente                     |
| Erro de ação         | Aviso que fica até ser fechado, com a mensagem do servidor               |

### Movimento

(19/12/2026) **Resposta ao mouse**, só onde há mouse e em até 260 ms, com deslocamento, escala e cor:

- Linha de lista: fundo arredondado, e a foto ou as iniciais crescem um pouco.
- Cartões de produto, de número e de plano: sobem 3 px e a borda clareia.
- Ícones de botão dizem a ação: o "+" e o "x" giram, a seta de voltar recua, a engrenagem roda.
- Gráficos de semana e de categoria: a parte apontada fica e as outras recuam.
- Abas: o fundo desliza e o conteúdo entra do lado escolhido.

Com movimento reduzido, só as cores respondem.

- **Troca de tela** (20/12/2026): num movimento só, de 260 ms, os painéis da tela anterior deslizam até o lugar dos novos enquanto o conteúdo novo aparece por cima. A aba acende no clique. A tela anterior fica até a nova estar pronta, nunca um vazio: há um `Suspense` só, no layout. Se ela ainda carrega, os painéis vão para o lugar do esqueleto e seguem dali quando os dados chegam. Depois da abertura, o app busca aos poucos o que cada aba mostra primeiro (`features/session/warm-up.ts`), para a primeira visita já achar os dados. Números contando e gráficos se desenhando são da abertura do app, não de cada troca.
- **Dados que chegam** (19/12/2026): os números contam até o valor em 600 ms, as linhas se desenham da esquerda para a direita, as barras crescem da base e a rosca se abre. Uma vez, na abertura do app; depois, só o número que mudou volta a contar.
- Com movimento reduzido, nada disso acontece: tudo aparece no lugar, com o valor final.
- 120 a 180 ms, `ease-out`. Só em mudanças de estado: abrir sheet, expandir linha, toast.
- Botões afundam levemente ao toque (escala 0,975) e links, botões e linhas trocam de cor em 120 a 140 ms (08/12/2026).
- As barras de progresso (caminho do pedido e listas de compras) crescem em 520 ms: mostram o quanto andou.
- "Há alterações por salvar" e "Salvo" sobem 4 px em 180 ms ao aparecer.
- Linhas de lista não têm animação de entrada própria.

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

- **Desktop** (19/12/2026): no alto e sempre à vista. A marca à esquerda; Painel, Pedidos, Compras, Estoque, Financeiro, Clientes e Produtos numa cápsula no centro, só com o nome; à direita, Configurações e a conta, que abre a troca de loja e a saída. Não há menu lateral. A administração da plataforma mantém o seu.
- **Celular**: barra inferior flutuante com Painel, Pedidos, pedido novo, Compras e "Mais".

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
- As ações da lista (comprar outro produto, planilha, imprimir, compartilhar, despesa, fechar) ficam no botão "Ações" do cabeçalho, que não empurra o primeiro produto.
- (30/11/2026) As categorias são sub-abas (**Todas** e uma por categoria, quando há mais de uma), com o quanto falta gastar na linha de baixo; cada produto traz a foto. No celular, o aviso de pedido fora da lista ocupa uma linha.
- (30/11/2026) No desktop, o cabeçalho alterna **Produtos · Pedidos · Compras feitas**, com "Corrigir" em cada compra de lista aberta; no celular, as duas últimas abrem em folhas, pelo menu "Ações". O cabeçalho ganha o total dos pedidos e as despesas em telas largas.
- Imprimir: a folha do §2, agrupada por categoria, com caixas de marcação, a quantidade e para quem é. Fechada, mostra o que foi comprado e o gasto. Na lista aberta, "Exportar planilha" leva os mesmos produtos, com custos e totais; na fechada, o relatório já os traz.
- (07/12/2026) "Resultado da lista" ganha o bloco **Câmbio** (trocas, taxa média e sobra em dólar), com "Registrar troca" também no menu "Ações". Com troca registrada, o campo de taxa do dólar fica só de leitura. Loja que vende em dólar não vê o bloco.
- (07/12/2026) Fechar a lista baixa o relatório da viagem (.xlsx, PRODUCT §6.5); na lista fechada, "Ações" traz "Baixar relatório". Se a planilha falhar, o aviso diz que a lista fechou e onde baixar. O desenho da planilha está no §2. O Resumo separa Resultado, Compras e Clientes.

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
- **Cliente:** no desktop, a carteira ocupa uma coluna lateral com total a receber e abas Devendo, Todos e Arquivados; busca e registros ocupam a área principal. No celular, as mesmas situações aparecem em abas acima da lista. Cada registro reúne nome, contato, pedidos, produto mais comprado, valor comprado e saldo, sem cabeçalho de tabela.
- **Cliente:** Novo pedido, Receber (abre a folha que reparte o valor entre os pedidos com saldo, do mais antigo ao mais novo, com cada parte ajustável, PRODUCT §6.8), Enviar saldo, WhatsApp, Editar e Arquivar; pedidos e pagamentos; contato e o que mais compra. O clique na lista abre a ficha, e o cadastro se edita numa folha dentro dela.
- **Produto:** Novo pedido com ele, Compra avulsa, Editar, Duplicar e Inativar; pedidos; compras recentes e cadastro. O clique na lista abre a ficha.

### Estoque

- Lista, e não cartões (decidido pelo dono do projeto em 30/11/2026).
- Cabeçalho: **unidades em mãos** como número principal, com sobras, para entregar e o custo parado em sobras; "Compra avulsa".
- Busca por produto ou SKU e abas Todos · Disponíveis · Para entregar.
- Uma linha por produto, 20 por página: em mãos, sobra, para entregar, custo parado, quem aguarda entrega, "Alocar" e "Dar baixa". A sobra que um pedido ainda precisa comprar diz "faltam N em pedidos". A linha se abre nas compras que sobraram (custo e origem) e nos pedidos que aguardam entrega. Nas telas estreitas ficam o nome, o número em mãos e o botão de abrir.
- Primeiro as sobras que um pedido está esperando.
- Com estoque vazio, a tela explica quais movimentações aparecem ali e oferece diretamente Registrar compra avulsa ou Ver listas de compras, sem exibir três métricas zeradas.

### Financeiro

- No topo: **a receber** como número principal, entradas, saídas e entradas menos saídas do mês; o mês se escolhe no cabeçalho.
- A receber por cliente vem logo depois dos números principais no celular. No desktop largo, fica à direita dos movimentos; a composição do mês aparece abaixo dos movimentos. Movimentos do mês traz o filtro Todos · Entradas · Saídas e o link para o pedido ou a lista.
- Movimentos de 15 em 15 e quem deve de 8 em 8, com `Pagination`; a planilha leva todos.

### Pedidos, Clientes e Produtos (listas)

- Pedidos (30/11/2026): abas Todos, Para entregar, Para comprar, A receber, Rascunhos, Concluídos e Cancelados, nesta ordem (decidida pelo dono do projeto); Rascunhos e Cancelados só aparecem quando há algum. Abre na primeira etapa com algo a fazer; uma busca procura em todas. Cada aba traz a contagem. No desktop, uma tabela (03/12/2026): Pedido · Cliente e itens (com a foto) · Próximo passo · Falta receber (some quando o trilho está aberto e a tabela fica estreita) · Total; no celular, uma lista de duas linhas. A partir de 1280 px, o pedido escolhido abre no trilho: número e datas, o cliente como título, ações, "Próximo passo" e "Falta receber" em texto, itens, pagamentos com o lucro e histórico.
- (02/12/2026) O saldo da linha fica na cor do texto; mais claro só quando o pedido já foi entregue e não foi pago, a mesma regra do próximo passo "Receber".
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
  - **Planos**: os três em cartões lado a lado, com nome, preço, botão e itens nas mesmas linhas, e Mensal ou "Anual, 2 meses grátis" nas abas. Cada coluna tem nome, para quem é, o preço por mês em 32 px (no anual, o equivalente mensal e o total do ano), o botão e a lista do que inclui. Aqui o visto verde e o traço cinza são permitidos (exceção à regra de não usar ícone decorativo), com o texto "Inclui"/"Não inclui" para leitor de tela. O plano atual leva um filete violeta no alto e "Seu plano"; o Profissional, "Teste grátis de 14 dias" e o botão violeta. Quem não é Proprietário não vê botões e lê que só ele assina.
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

(19/12/2026) De cima para baixo:

- **Dois painéis de destaque.** _Vendido no mês_: o valor, a variação, a escolha do mês e o gráfico dos seis meses, com o vendido em área riscada, o recebido em linha cheia e o lucro em linha pontilhada; a etiqueta diz valor, variação e mês. As riscas são a textura da área, não vendas por dia. _A receber_: o total, as ações, o saldo por idade e quem mais deve, em linhas simples.
- **Para fazer** (PRODUCT §8) e **Pedidos recentes**, com foto, situação e valor. Ao lado, recebido, lucro realizado, ticket médio e pedidos, cada um no seu espaço, e os produtos mais vendidos.
- **Melhores clientes, vendas por categoria e por semana.**
- Quem não vê o financeiro recebe as contagens do mês e o "Para fazer", sem dinheiro.
- A tabela dos seis meses fica a um clique, no painel do vendido.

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

Disponível em `/prototipo`, com dados fictícios em memória e as regras de `packages/domain`: painel, pedidos, novo pedido, detalhe do pedido e lista de compras.

**Tempo de pedido:** 39 s estimados para cliente novo e dois produtos novos (ROADMAP, E1), acima da meta de 30 s. Falta confirmar com uma pessoa num celular.

**Diferenças em relação à §9**

- no desktop, o registro de compra abre o painel lateral; não há edição inline na tabela;
- impressão e planilha da lista não estão no protótipo;
- **[DECIDIDO]** (28/11/2026) `Sheet` e `Combobox` passaram para Radix e `cmdk` (base do shadcn/ui), também no protótipo.

---

## 11. Uso de skills de design

Várias skills de design já estão instaladas no ambiente (por exemplo `impeccable`, `taste-skill`, `design-system`). Usar muitas ao mesmo tempo produz direções conflitantes.

**Regra:** **este documento é a fonte de verdade.** Uma skill de crítica e auditoria (recomendação: `impeccable`, nos modos de crítica e auditoria) pode ser usada para revisar telas _contra_ este documento, nunca para escolher uma direção nova. Skills de domínio ERP não são usadas, para não puxar o produto nessa direção.

- (09/12/2026) "Novo pedido" saiu do menu lateral: no desktop é o botão principal no topo da tela Pedidos; no celular continua no "+" da barra inferior.
