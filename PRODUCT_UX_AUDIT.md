# Ordely: auditoria de produto, UX e UI

> Data: 01/12/2026 · Base: `main` em `29ecb7e` (E12) · Nada foi implementado nesta etapa.
> Este relatório é uma proposta. Não substitui [docs/PRODUCT.md](docs/PRODUCT.md) nem [docs/DESIGN.md](docs/DESIGN.md): o que for aprovado entra neles, no mesmo commit da implementação.

> **Atualização de 06/12/2026 — revisão pontual da interface:** concluída no código local, ainda sem commit. Configurações da loja separadas por assunto e sem cartão decorativo; Clientes e Produtos com ação de cadastro única e listas legíveis no celular; falhas de contagem ou atualização não ocultam os registros; busca por `/` respeita campos editáveis; erros do pedido ligados aos controles; rodapé fixo não encobre o foco; contraste do plano ajustado. A verificação incluiu lint, tipos, 104 testes web, 132 de domínio, 3 de contratos e navegação real nas 12 rotas principais em 320, 390, 768, 1024 e 1440 px, nos temas claro e escuro, sem overflow nem violações detectadas pelo axe WCAG 2.2 AA. Fluxos de busca, cadastro, configurações e estados de erro também foram exercitados no navegador. Os novos testes Playwright ficaram versionados e passaram no typecheck; seus cenários foram reproduzidos na instância local, pois a configuração E2E isolada exige o log de e-mail da API própria. VoiceOver/NVDA e o teste com vendedor real continuam como verificações humanas separadas. A reformulação visual ampla é a fase seguinte.

> **Atualização da fase visual:** a revisão deixou de tratar apenas detalhes de linha. Produtos ganha navegação lateral por categoria quando a loja tem categorias; Compras separa listas em andamento do histórico concluído; os dois layouts foram conferidos em desktop e celular. As demais telas continuam na revisão visual.

---

## 0. Método e limites

**O que foi feito**

- Leitura de PRODUCT, DESIGN, ROADMAP e de todo o front-end (`apps/web/src`, cerca de 20 mil linhas), com atenção aos contratos da API (`packages/contracts`) quando a interface dependia deles.
- App rodando localmente com banco embutido e uma loja de teste criada pela API: 12 clientes, 12 produtos, 16 pedidos (um rascunho), uma lista de compras com compras em BRL e USD, entregas, adiantamentos e uma despesa.
- 26 capturas reais: 13 telas em 1440 × 900 e em 390 × 844.
- axe-core com as regras **WCAG 2.2 AA** em 9 telas, nos temas claro e escuro, no celular e no desktop.
- Detector do Impeccable sobre `features/` e `components/`.

**Limites, para pesar as conclusões**

- Nenhum vendedor real foi observado. O ROADMAP diz o mesmo da E8 em diante ("Falta a observação de vendedores"). Toda funcionalidade nova abaixo está marcada como hipótese a confirmar no piloto, como manda PRODUCT §3 ("Uma funcionalidade só entra se resolver um problema observado").
- As referências (Shopify, Zoho, Pipedrive, Attio, Cin7, Odoo, Stripe, Linear, Polaris, Atlassian, Carbon) foram comparadas pelo que se sabe publicamente dos padrões delas, não por uma inspeção feita hoje em cada produto.
- Configurações, administração e telas de conta foram lidas no código e vistas de relance, sem a mesma profundidade de Pedidos, Compras, Clientes, Financeiro e Painel.
- Revisão feita num contexto só, sem revisores independentes.

---

## 1. Diagnóstico atual

### Resumo

A Ordely não está "simples demais" no que costuma afundar produtos desse porte. As regras de domínio são rigorosas (invariantes de alocação no banco, idempotência, dinheiro em inteiros, câmbio por compra), a linguagem é a do vendedor ("Entregar 2 un.", "falta R$ 89,90") e a acessibilidade automática está limpa: **zero violações de WCAG 2.2 AA** no axe e **zero achados** no detector. O design system está documentado e é quase todo seguido.

O que falta é outra coisa, e é isso que separa a Ordely de um SaaS profissional:

1. **As telas mostram o estado, mas quase nunca deixam agir em volume.** Não há ordenação, filtro por período, busca por produto, seleção múltipla nem ação em lote em nenhuma lista. Cada pedido, cada cobrança e cada entrega se resolve um de cada vez, abrindo a ficha.
2. **O dinheiro a receber não tem um fluxo de cobrança.** O cliente que paga um Pix único por três pedidos obriga três registros de pagamento. "Quem deve" aparece no Painel, no Financeiro e em Clientes, mas em nenhum dos três dá para cobrar dali.
3. **A promessa central de velocidade não foi medida.** O pedido em menos de 30 s (PRODUCT §3, princípio 1) foi estimado em 39 s no protótipo e nunca conferido com uma pessoa. O formulário atual tem atritos que somam segundos (seção 3, P-05).
4. **O design system começou a se dividir.** Quatro componentes fazem "a fileira de números", com duas fontes diferentes; três estilos de abas; ações ora no cabeçalho, ora numa linha própria; e o trilho do pedido usa três padrões que o DESIGN proíbe.
5. **Falta navegação de ferramenta de trabalho.** Só existe o atalho `/` nas listas. O CommandMenu (⌘K) está previsto no DESIGN §7 e não foi feito; não há busca global.

### Notas

**Heurísticas de Nielsen (0 a 4)**

| #   | Heurística                       | Nota      | Principal motivo                                                                                                                                  |
| --- | -------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Visibilidade do estado           | 3         | Faixa de etapas e "próximo passo" são excelentes. Erros somem num aviso de 8 s.                                                                   |
| 2   | Correspondência com o mundo real | 4         | Vocabulário do revendedor, moeda e câmbio como ele pensa.                                                                                         |
| 3   | Controle e liberdade             | 3         | "Desfazer" em entregas, itens e compras; exclusão de pagamento em 10 min. Falta desfazer em lote e o aviso de desfazer não espera o usuário.      |
| 4   | Consistência e padrões           | 2         | Fontes dos números, abas, posição das ações, cor de alerta e o trilho divergem entre telas (P-07 a P-10).                                         |
| 5   | Prevenção de erros               | 3         | Invariantes, idempotência e confirmações. A validação é só no envio, sem marcar o campo.                                                          |
| 6   | Reconhecer em vez de lembrar     | 3         | Fotos e iniciais ajudam. O seletor de cliente abre em ordem alfabética, não pelos recentes; o de produto não mostra foto nem o que há em mãos.    |
| 7   | Flexibilidade e eficiência       | 1         | Sem ordenação, filtros avançados, lote, atalhos ou busca global.                                                                                  |
| 8   | Estética e minimalismo           | 3         | Contida e com identidade. Ruído pontual: cinco meses de "R$ 0,00" no painel de uma loja nova; colunas de valor sem cabeçalho na lista de compras. |
| 9   | Recuperação de erros             | 2         | Mensagem única no rodapé do formulário, sem ligação com o campo; erros de ação em aviso temporário.                                               |
| 10  | Ajuda e documentação             | 2         | Regras explicadas em frases curtas em alguns pontos. Nenhum primeiro uso guiado, nenhuma ajuda contextual sobre lista, alocação ou sobra.         |
|     | **Total**                        | **26/40** | **Aceitável**, perto de Bom                                                                                                                       |

**Qualidade técnica (0 a 4)**

| Dimensão               | Nota      | Principal achado                                                                                                                                                 |
| ---------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acessibilidade         | 3         | 0 violações automáticas em 2.2 AA. Faltam: erro ligado ao campo, aviso de desfazer com tempo ajustável, foco possivelmente encoberto pelo rodapé fixo do pedido. |
| Desempenho             | 3         | React Query bem usado, esqueleto após 300 ms. Clientes dispara três requisições a cada busca; a ficha do cliente carrega até 100 pedidos de uma vez.             |
| Temas                  | 3         | Tokens em todo lugar, claro e escuro verificados. Uma cor fixa (`bg-[#171a21]` em [auth-shell.tsx](apps/web/src/features/auth/auth-shell.tsx)).                  |
| Responsivo             | 3         | Funciona em 390 px, alvos de 44 px, sem rolagem horizontal. A ficha do pedido no celular gasta muita altura antes dos itens.                                     |
| Integridade do sistema | 2         | Deriva do design system em vários componentes (P-07).                                                                                                            |
| **Total**              | **14/20** | **Bom**                                                                                                                                                          |

### O que está funcionando e deve ser preservado

- **A faixa de etapas** (Pedido → Compra → Entrega → Recebimento) no Painel e na ficha. É a assinatura visual do produto e explica o modelo "demanda primeiro" sem texto.
- **O "próximo passo em palavras"** na lista de pedidos ([next-step.ts](apps/web/src/features/orders/next-step.ts)): melhor que qualquer selo de status. Shopify e Zoho mostram estado; a Ordely mostra o que fazer.
- **A lista de compras**: quadro violeta com o que falta, barra por unidade, quem espera e quanto vai custar. Nenhuma das referências tem uma visão tão direta da demanda consolidada.
- **Rastreabilidade**: na ficha do pedido, cada item leva à lista de compras e mostra o custo na moeda de origem (`US$ 720,00 × 5,85`).
- **Rateio de despesas pelo custo de aquisição**: é o "landed cost" do Cin7 Core, feito sem cadastro de fornecedor nem ordem de compra.
- **A base de acessibilidade**: testes com axe nos dois temas em toda entrega, `Sheet` e `Combobox` sobre Radix e `cmdk`, rótulos falados que incluem o texto visível (WCAG 2.5.3).

---

## 2. Comparação por módulo

A coluna "Adotar" diz o que faz sentido trazer; "Não adotar" registra o que as referências têm e a Ordely deve continuar sem.

### Pedidos: Shopify Admin, Linear

|                | Shopify Admin / Linear                                                                                  | Ordely hoje                                             | Lacuna                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------- |
| Lista          | Abas salvas com contagem, filtros como chips, ordenação por coluna, seleção múltipla com barra de ações | Abas de etapa sem contagem, busca por cliente ou número | Ordenar, filtrar por período e produto, selecionar vários |
| Linha          | Data, cliente, total, estado de pagamento e de envio                                                    | Cliente, número, produtos, próximo passo, total e saldo | **Data do pedido e previsão não aparecem**                |
| Detalhe        | Linha do tempo com comentários, ações principais à vista                                                | Igual, e com etapas, custo e lucro                      | Nenhuma relevante; está à frente                          |
| Painel lateral | Linear abre o item num painel sem sair da lista                                                         | Trilho a partir de 1280 px                              | Trilho fora do padrão visual (P-08)                       |
| Lote           | Marcar como pago, imprimir, arquivar vários                                                             | Nenhum                                                  | Confirmar rascunhos, confirmar entregas, enviar resumos   |

- **Adotar:** contagem nas abas, ordenação, chips de filtro (período, produto, cliente, com saldo, atrasado), coluna de data, seleção com barra de ações em lote.
- **Não adotar:** etiquetas, campos personalizados e visões salvas por usuário. Para dezenas a centenas de pedidos por ciclo, abas fixas e boa ordenação bastam.

### Lista de compras e demanda: Odoo MTO, Zoho Inventory

|                        | Odoo (sob encomenda) / Zoho                                                               | Ordely hoje                                                                                               | Lacuna                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Da venda à compra      | O pedido gera uma necessidade de compra, que vira cotação e ordem de compra ao fornecedor | O pedido gera demanda; a lista consolida por produto; a compra aloca sozinha, do mais antigo ao mais novo | **A Ordely resolve isso melhor para o público dela.** Nada a copiar do fluxo. |
| Relatório de reposição | Odoo mostra o que falta com sugestão de quantidade                                        | "Falta comprar", "Parcial", "Comprado" e unidades que faltam                                              | Nenhuma                                                                       |
| Pedido em espera       | Zoho marca o item em "backorder" e liga a venda à compra                                  | "Aguardando compra" e o vínculo item ↔ lista                                                              | Nenhuma                                                                       |

- **Adotar:** nada do fluxo. Adotar só a ergonomia de quem compra no balcão: registrar a compra pelo total pago (Cin7 e Zoho aceitam valor total por linha) e conferir a lista sem internet.
- **Não adotar:** ordem de compra, cotação, cadastro de fornecedor, rotas, armazéns. Todos estão fora do escopo em PRODUCT §5.

### Compras e custos: Cin7 Core

|                             | Cin7 Core                                            | Ordely hoje                                                                                     | Lacuna                                              |
| --------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Moeda                       | Compra em moeda estrangeira com taxa                 | Igual, com taxa guardada por compra                                                             | Nenhuma                                             |
| Custo total ("landed cost") | Frete e taxas rateados por valor, quantidade ou peso | Despesas da lista rateadas pelo custo de aquisição                                              | Nenhuma; a regra única é melhor para o público      |
| Entrada                     | Quantidade e custo unitário **ou** total da linha    | Só custo unitário ([purchase-fields.tsx](apps/web/src/features/purchasing/purchase-fields.tsx)) | **Quem paga "US$ 270 por 3" faz a conta de cabeça** |

### Clientes: Pipedrive, Attio

|               | Pipedrive / Attio                                   | Ordely hoje                              | Lacuna                                                                                  |
| ------------- | --------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------- |
| Ficha         | Linha do tempo de tudo que aconteceu com a pessoa   | Pedidos e pagamentos em listas separadas | Uma linha do tempo única (pedidos, pagamentos, entregas, mensagens enviadas, anotações) |
| Próximo passo | "Próxima atividade" com data, e o que está atrasado | "Receber" abre o pedido mais antigo      | **Cobrança sem registro de quando foi cobrado**                                         |
| Lista         | Ordenar por valor, última atividade                 | Abas Com saldo, Todos, Arquivados        | Ordenar por saldo, por dias em aberto, pelo último pedido                               |

- **Adotar:** linha do tempo única na ficha; "cobrado em" como evento (quando o vendedor envia o saldo pelo WhatsApp); ordenação.
- **Não adotar:** funil de vendas, negócios, atividades agendadas, campos personalizados. O cliente da Ordely já comprou; o vendedor não prospecta dentro dela.

### Financeiro: Stripe Dashboard

|                | Stripe                                                      | Ordely hoje                                        | Lacuna                                                        |
| -------------- | ----------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------- |
| Visão          | Saldo, entradas e saídas, comparação com o período anterior | A receber, entradas, saídas, entradas menos saídas | Comparação com o mês anterior só existe no Painel             |
| Movimentos     | Lista com filtros, detalhe de cada movimento, exportação    | Lista com Todos, Entradas e Saídas; CSV            | Nenhuma relevante                                             |
| A receber      | (Stripe Invoicing) idade da fatura, lembrete                | Lista por cliente, sem idade nem ação              | **Idade do saldo e "Enviar saldo" ficam no Painel, não aqui** |
| Valor negativo | Sinal e cor consistentes, com explicação                    | "−R$ 9.632,95" sem cor nem frase                   | Explicar quando o mês fecha no negativo por causa de compras  |

### Painel: Stripe Home, Shopify Home

- **Ordely à frente:** a faixa de etapas e a lista de atenção respondem "o que fazer agora", o que as duas referências fazem pior.
- **Lacunas:** a lista de atenção não inclui rascunhos para confirmar (os que chegam do site são rascunhos, PRODUCT §6.14), pedidos sem lista nem sobras que um pedido espera; e as ações dela só levam à ficha ("Entregar" é um link com cara de botão em [attention.tsx](apps/web/src/features/dashboard/attention.tsx)).
- **Ruído:** numa loja nova, a tabela de seis meses mostra cinco colunas de "R$ 0,00".

### Navegação e produtividade: Linear

|                          | Linear                                   | Ordely hoje                                              |
| ------------------------ | ---------------------------------------- | -------------------------------------------------------- |
| Menu de comandos (⌘K)    | Busca e ação em qualquer tela            | Previsto (DESIGN §7), não feito                          |
| Atalhos                  | Teclas para criar, ir para, mudar estado | Só `/` para focar a busca                                |
| Espiar sem sair da lista | Painel lateral                           | Trilho do pedido a partir de 1280 px                     |
| Atualização otimista     | Imediata                                 | Espera a resposta; aceitável para operações com dinheiro |

### Design system: Polaris, Atlassian, Carbon

| Padrão                | Referências                                                           | Ordely                                                                            |
| --------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Toast                 | Polaris e Carbon: só para confirmação curta; **nunca para erro**      | Erros de ação vão para o toast de 8 s (`notify(error.message)` em 15 lugares)     |
| Erro de campo         | Ligado ao campo por `aria-describedby`, com contorno                  | `Field` não tem prop de erro; mensagem única no rodapé                            |
| Aviso persistente     | Polaris Banner, Atlassian Section Message, Carbon Inline Notification | Faixas montadas à mão em cada tela (sobra, pedidos fora da lista, pedido do site) |
| Tabela de dados       | IndexTable / DataTable com ordenação, seleção e barra de lote         | `RecordList` sem nada disso                                                       |
| Abas                  | Um componente, variações por tamanho                                  | Três componentes com aparências diferentes                                        |
| Tipografia de números | Uma escala, um papel por fonte                                        | Archivo e JetBrains Mono disputam os mesmos números grandes                       |

---

## 3. Problemas encontrados

Severidade: **P0** impede a tarefa · **P1** dificulta muito ou viola WCAG AA · **P2** incomoda, há contorno · **P3** acabamento.
Nenhum P0 encontrado.

### P1

**P-01. Listas sem ordenação, período nem busca por produto.**
[orders-screen.tsx](apps/web/src/features/orders/orders-screen.tsx), [order-rows.tsx](apps/web/src/features/orders/order-rows.tsx), `orderQuerySchema` em [orders.ts](packages/contracts/src/orders.ts) (só aceita etapa, busca por cliente ou número e cliente).
A linha do pedido não mostra a data nem a previsão. Perguntas comuns ficam sem resposta direta: "quem pediu AirPods?", "o que entrou esta semana?", "qual o pedido mais antigo sem entrega?". Com 200 pedidos, isso vira rolagem.

**P-02. Um pagamento só não quita vários pedidos.**
[customer-screen.tsx](apps/web/src/features/customers/customer-screen.tsx): "Receber" abre o pedido mais antigo com saldo. O cliente que manda um Pix de R$ 900 por três pedidos exige três registros e a conta de quanto vai em cada um. A regra de domínio não impede distribuir (sem crédito, pagamento por pedido).

**P-03. Erros aparecem em aviso temporário ou longe do campo.**
Erros de ação vão para o toast (`onError: (error) => notify(error.message)`), que some em 8 s ([toast.tsx](apps/web/src/components/ui/toast.tsx)). Nos formulários, uma única mensagem no rodapé ([order-form.tsx](apps/web/src/features/orders/order-form.tsx)); `Field` não tem estado de erro e nenhum campo usa `aria-describedby` ([field.tsx](apps/web/src/components/ui/field.tsx)). WCAG 3.3.1 e 3.3.3 ficam no limite: o erro é dito, mas não ligado ao campo.

**P-04. Cobrança sem fluxo.**
"Quem deve" existe em três telas: [debtors.tsx](apps/web/src/features/dashboard/debtors.tsx), a lista "A receber por cliente" em [finance-screen.tsx](apps/web/src/features/finance/finance-screen.tsx) e a aba "Com saldo" de Clientes. Em nenhuma dá para enviar o saldo dali, e nada registra quando o cliente foi cobrado. O Financeiro não mostra a idade do saldo, que só aparece no Painel.

**P-05. O pedido rápido tem atritos que somam segundos.**
[order-form.tsx](apps/web/src/features/orders/order-form.tsx), [pickers.tsx](apps/web/src/features/orders/pickers.tsx), [combobox.tsx](apps/web/src/components/ui/combobox.tsx):

- o seletor de cliente abre em ordem alfabética, não pelos clientes recentes;
- o de produto fecha a cada escolha: quatro produtos são quatro ciclos de abrir, digitar e escolher;
- o seletor de produto não mostra foto, o que há em mãos nem a sobra;
- a oferta de sobra prometida no DESIGN §9 ("2 unidades disponíveis em sobra — usar?") não existe no formulário: só aparece na ficha, depois de salvar;
- o cliente criado ali leva só o nome. Sem telefone, o "Enviar resumo" seguinte não abre a conversa;
- forma de pagamento do adiantamento e tipo de desconto usam `Select`, quando o DESIGN §7 pede `ChoiceGroup` (um toque) para até cinco opções.

### P2

**P-06. Nenhuma ação em lote.** Confirmar vários rascunhos (inclusive os do site), confirmar a entrega de vários pedidos prontos depois de uma viagem, enviar o saldo a vários clientes. Hoje, cada um passa pela ficha e pelo menu "Ações".

**P-07. A fileira de números existe em quatro versões, com duas fontes.**

| Componente        | Onde                               | Fonte do número grande   |
| ----------------- | ---------------------------------- | ------------------------ |
| `Summary` (stats) | Lista de compras                   | Archivo                  |
| `KeyFigures`      | Fichas de pedido, cliente, produto | Archivo                  |
| `Figures`         | Financeiro, Estoque                | **JetBrains Mono** 28 px |
| `Flow`            | Faixa do Painel                    | **JetBrains Mono** 30 px |

O total do novo pedido e os números da lista de atenção também usam Mono. O DESIGN §3 diz: Archivo para "valores em destaque", Mono para tabelas. Nas capturas, o Financeiro e a ficha do cliente parecem de produtos diferentes.

**P-08. O trilho do pedido contraria o DESIGN.**
[order-rail.tsx](apps/web/src/features/orders/order-rail.tsx): é um cartão com borda e raio, tem "Pedido #16" como rótulo pequeno acima do título (proibido em DESIGN §1), títulos de seção em caixa alta com espaçamento largo e filetes tracejados. Num rascunho, mostra **"R$ 0,00" em violeta com "a receber de R$ 899,00"**, enquanto a ficha do mesmo pedido mostra "No rascunho: R$ 899,00". O princípio 3 do PRODUCT ("números nunca divergem entre telas") quebra aqui.

**P-09. Três estilos de abas.**
`StageTabs` (traço de 3 px e fatia da fita), `FilterTabs` (traço de 2 px e contagem em Mono) e o seletor "Produtos · Pedidos · Compras feitas" da lista de compras (fundo cinza, botão branco com sombra) em [cycle-screen.tsx](apps/web/src/features/purchasing/cycle-screen.tsx). Produtos ainda filtra a categoria por `Select`, enquanto a lista de compras usa sub-abas para o mesmo conceito, e põe Ativos e Inativos à direita.

**P-10. A cor de alerta perdeu o sentido na lista de pedidos.**
[order-rows.tsx](apps/web/src/features/orders/order-rows.tsx): todo saldo maior que zero sai em âmbar ("falta R$ 1.797,00"), inclusive o de pedidos que nem foram comprados. Em [next-step.ts](apps/web/src/features/orders/next-step.ts), o âmbar só vale para "entregue e não pago". Na captura, 15 de 16 linhas estão em âmbar; o pedido que realmente pede cobrança não se destaca.

**P-11. Colunas de valor sem cabeçalho na lista de compras.**
No desktop, a linha do produto mostra "≈ R$ 1.600,00" e "R$ 125,00" lado a lado, sem rótulo ([cycle-screen.tsx](apps/web/src/features/purchasing/cycle-screen.tsx), `ProductLine`). O "≈" ajuda, mas o leitor precisa deduzir que um é "falta gastar" e o outro "gasto". Leitores de tela ouvem os dois números sem contexto.

**P-12. Sem busca global nem menu de comandos.** Para achar um pedido estando no Estoque, é preciso ir a Pedidos e buscar. Pedido por produto não se acha em lugar nenhum.

**P-13. O aviso de "Desfazer" não espera o usuário.**
Um aviso por vez (o novo apaga o anterior), 8 s, sem pausa com o mouse ou o foco. Quem usa leitor de tela ou demora a ler perde o "Desfazer". WCAG 2.2.1 (tempo ajustável).

**P-14. Lista de atenção incompleta e sem ação direta.**
[attention.tsx](apps/web/src/features/dashboard/attention.tsx) agrupa atrasados, prontos, entregues com saldo e indisponíveis. Faltam rascunhos para confirmar e sobras que um pedido espera. "Entregar" e "Receber" levam à ficha; dali, mais dois toques até a folha.

**P-15. Foco possivelmente encoberto no formulário do pedido (WCAG 2.4.11).**
No celular, o rodapé fixo com total e botões tem cerca de 150 px; o `scroll-padding-block` global reserva 5rem (80 px) embaixo ([globals.css](apps/web/src/app/globals.css)). Ao avançar com Tab até "Observações", o campo pode ficar atrás do rodapé. Precisa de teste manual com teclado.

**P-16. Ações em lugares diferentes.** Em Pedidos, Estoque e na lista de compras, as ações ficam no cabeçalho. Nas fichas de pedido e de cliente, ocupam uma linha própria, abaixo do título, o que gasta uma faixa inteira no desktop (ver capturas da ficha do cliente).

### P3

- **P-17.** Painel de loja nova mostra cinco meses de "R$ 0,00" e um gráfico com uma barra só ([statement.tsx](apps/web/src/features/dashboard/statement.tsx)).
- **P-18.** Ficha do cliente: pedidos sem os produtos ("#13 · 01/12") e corte silencioso em 100 pedidos ([customer-screen.tsx](apps/web/src/features/customers/customer-screen.tsx)).
- **P-19.** Clientes faz três requisições a cada busca, só para as contagens das abas ([customers-screen.tsx](apps/web/src/features/customers/customers-screen.tsx)).
- **P-20.** A lista de produtos não mostra o que faz a Ordely ser a Ordely: quantos pedidos esperam aquele produto e quanto há em mãos ([products-screen.tsx](apps/web/src/features/catalog/products-screen.tsx)).
- **P-21.** No celular, a ficha do pedido gasta cerca de 140 px com as etapas em grade 2 × 2 antes dos itens.
- **P-22.** `prefers-reduced-motion` desliga tudo, e o DESIGN §8 pede manter as mudanças de opacidade. O link "Ir para o conteúdo" é em pílula, que o DESIGN proíbe.
- **P-23.** `/prototipo` continua publicado, com o visual e os dados de antes da E8. Confunde quem recebe o link e é mais uma tela a manter.
- **P-24.** PRODUCT §9 e os testes de navegador ainda pedem WCAG 2.1 AA. Como o app já passa nas regras automáticas de 2.2, a mudança é barata.

---

## 4. Funcionalidades recomendadas

Critério: resolve um problema do revendedor sob encomenda, cabe no "demanda primeiro, compra depois" e não puxa para ERP. Todas são **hipóteses a confirmar no piloto** (PRODUCT §3).

| #   | Funcionalidade                                                                                                                                                                                                                 | Problema que resolve               | Referência                                                  | Regra de negócio afetada                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | **Receber do cliente**: um valor distribuído entre os pedidos com saldo, do mais antigo ao mais novo, com ajuste manual antes de confirmar                                                                                     | P-02                               | Aplicar pagamento a várias faturas (Zoho, Stripe Invoicing) | Nova operação em PRODUCT §6.8. Continua sem crédito: o valor não passa da soma dos saldos. Gera um pagamento por pedido, então nada muda no modelo.                       |
| F2  | **Cobrança**: "Enviar saldo" na lista de quem deve (Financeiro e Painel), idade do saldo no Financeiro, e o evento "saldo enviado em …" no histórico do cliente                                                                | P-04                               | Próxima atividade (Pipedrive)                               | Novo evento de auditoria, sem envio automático                                                                                                                            |
| F3  | **Lista de pedidos completa**: contagem nas abas, ordenação (mais antigo, maior saldo, previsão), filtros por período, produto e "atrasado", coluna de data                                                                    | P-01                               | IndexTable e IndexFilters (Polaris)                         | Ampliar `orderQuerySchema`                                                                                                                                                |
| F4  | **Ações em lote** em pedidos: confirmar rascunhos, confirmar entrega (tudo que já foi comprado), enviar resumo                                                                                                                 | P-06                               | Barra de lote (Shopify, Carbon)                             | Cada ação continua por pedido, em transação própria; o lote só repete                                                                                                     |
| F5  | **Pedido mais rápido**: clientes recentes primeiro, adicionar vários produtos sem fechar a busca, foto e "em mãos" no seletor, oferta de sobra no formulário, telefone opcional ao criar cliente, último preço daquele cliente | P-05                               | —                                                           | Nenhuma; é interface                                                                                                                                                      |
| F6  | **Compra pelo total pago**: digitar o total da linha e a Ordely calcula o unitário                                                                                                                                             | Conta de cabeça no balcão          | Cin7, Zoho                                                  | Definir o arredondamento: o unitário guardado é o total ÷ quantidade, meio para cima, e a diferença de centavos vai para a última unidade ou é aceita como está (decidir) |
| F7  | **Menu de comandos (⌘K) e atalhos**: ir para pedido, cliente ou produto pelo nome; novo pedido; registrar pagamento no pedido aberto                                                                                           | P-12                               | Linear                                                      | Nenhuma                                                                                                                                                                   |
| F8  | **Lista de atenção completa e com ação**: rascunhos a confirmar, sobras que um pedido espera, e as ações abrindo a folha ali mesmo                                                                                             | P-14                               | —                                                           | Entra na tabela de PRODUCT §8                                                                                                                                             |
| F9  | **Linha do tempo do cliente**: pedidos, pagamentos, entregas, saldos enviados e anotações numa lista só                                                                                                                        | Contexto antes de cobrar ou vender | Attio                                                       | Anotação no cliente, nos moldes da do pedido (PRODUCT §6.4)                                                                                                               |
| F10 | **Lista de compras legível sem internet**: a última versão aberta fica no aparelho e mostra quando foi atualizada; registrar compra continua exigindo conexão                                                                  | Viagem com sinal ruim              | —                                                           | Coerente com "PWA com cache" (mais tarde) e com "edição offline de dados financeiros" (fora)                                                                              |
| F11 | **Primeiro uso guiado**: três passos visíveis no Painel vazio (primeiro pedido, primeira lista, primeira compra)                                                                                                               | Loja nova não entende o ciclo      | Polaris, Linear                                             | Nenhuma                                                                                                                                                                   |

**Deliberadamente fora**

- Quadro em colunas (reprovado em DESIGN §1), gráficos novos sem pergunta definida (PRODUCT §8), etiquetas e campos personalizados, visões salvas por usuário.
- Fornecedor como entidade, ordem de compra, cotação, contagem de estoque, estoque mínimo, depósitos, contabilidade, fiscal, transportadoras (PRODUCT §5).
- Automação de WhatsApp e IA no produto (PRODUCT §5).

---

## 5. Melhorias de UX/UI por tela

### Navegação

- ⌘K e busca global (F7). No celular, a busca entra no topo da tela "Mais".
- Contagem discreta no menu para o que pede ação: Pedidos (prontos para entregar), Compras (unidades que faltam nas listas abertas). Sem bolinha colorida: o número em `--text-muted` ao lado do nome.
- Atalhos documentados numa folha aberta por `?`.

### Painel

- Lista de atenção primeiro também no desktop quando houver algo atrasado.
- Ações abrem a folha direto (entregar, receber, confirmar) sem passar pela ficha.
- Esconder os meses anteriores ao primeiro pedido; com um mês só, mostrar só a coluna dele.
- Faixa de etapas em Archivo, como as fichas.

### Pedidos (lista)

- Barra de filtros: busca (cliente, número **ou produto**), chips de período e "atrasados", ordenação.
- Contagem em cada aba ("Entregar 3"), como o DESIGN §8 já previa.
- Data do pedido e previsão na segunda linha ("01/12 · previsão 10/12").
- Saldo em `--text` por padrão; âmbar só quando o pedido foi entregue e não pago ou passou da previsão.
- Seleção: caixa à esquerda no desktop; no celular, toque longo inicia a seleção. A barra de ações em lote substitui a barra inferior enquanto houver seleção.

### Pedido (ficha e trilho)

- Trilho redesenhado com as regras das fichas: sem cartão, sem caixa alta, sem rótulo acima do título; o número principal com a mesma regra da ficha ("No rascunho" para rascunhos).
- Ações no cabeçalho, como nas listas.
- No celular, etapas numa linha só, compacta (quatro segmentos com o nome da etapa atual), e os itens sobem.
- Pagamentos: "Estornar" e "Excluir" num menu "⋯" por pagamento, como o DESIGN §8 já pede para ações secundárias de linha.

### Novo pedido

- Ver F5. E: `⌘Enter` confirma; `ChoiceGroup` para forma de pagamento e tipo de desconto; erros no campo.
- Total em Archivo.
- Medir: tempo do primeiro toque até o pedido confirmado, guardado no próprio aparelho durante o piloto, sem serviço pago.

### Lista de compras

- Cabeçalhos "Falta gastar" e "Gasto" sobre as colunas no desktop.
- O seletor "Produtos · Pedidos · Compras feitas" passa a usar as mesmas abas do resto do app.
- Compra pelo total (F6).
- Indicador de "atualizada às 14:32" e leitura sem internet (F10).

### Clientes

- Ordenar por saldo, por dias em aberto e pelo último pedido.
- Ficha: "Receber" abre F1; "Enviar saldo" registra o envio (F2); linha do tempo (F9); pedidos com os produtos.

### Financeiro

- Números em Archivo (mesma `Figures` das fichas).
- "A receber por cliente" com a idade do saldo mais antigo e "Enviar saldo".
- Quando "Entradas menos saídas" for negativo por causa de compras, uma frase: "As compras da lista entraram este mês; as vendas dela entram quando os clientes pagarem."
- Variação para o mês anterior em Entradas e Saídas, com a regra de PRODUCT §8.

### Estoque e Produtos

- Produtos: colunas "Esperando" (unidades em pedidos sem compra) e "Em mãos"; categoria como sub-abas, igual à lista de compras.
- Estoque: os pedidos em "Aguardam entrega" viram links.

### Estados de interface

- Erros: mensagem no campo; erro de ação num aviso persistente no topo da folha ou da seção, com "Tentar novamente". Toast só para sucesso.
- Sem conexão: a faixa prevista no DESIGN §8 ainda não existe.

---

## 6. Requisitos de acessibilidade (WCAG 2.2 AA)

Estado medido: **0 violações automáticas** (axe, 2.2 AA) em Painel, Pedidos, ficha do pedido, Novo pedido, lista de compras, Estoque, Financeiro, ficha do cliente e Configurações, nos dois temas, em 390 e 1440 px. Os requisitos abaixo são os que o axe não verifica.

| Critério            | Requisito para a Ordely                                                                                         | Hoje                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1.3.1, 3.3.1, 3.3.3 | Todo erro de validação marca o campo (`aria-invalid`), fica ligado a ele (`aria-describedby`) e diz o que fazer | Mensagem única no rodapé, sem ligação                                     |
| 4.1.3               | Erros de ação anunciados de forma persistente (`role="alert"` numa área que não some)                           | Toast `polite` que some em 8 s                                            |
| 2.2.1               | O aviso com "Desfazer" pausa com mouse ou foco, e não é substituído por outro enquanto tem ação                 | Some em 8 s, um apaga o outro                                             |
| 2.4.11              | Nenhum campo com foco fica atrás do rodapé fixo ou da barra inferior                                            | A verificar no Novo pedido e nas folhas (P-15)                            |
| 2.5.7               | Toda ação de arrastar tem alternativa de toque ou clique                                                        | Não há arrastar hoje; manter se a seleção em lote ou a reordenação vierem |
| 2.5.8               | Alvos de no mínimo 24 × 24 px (o DESIGN já pede 44 no celular)                                                  | Atende                                                                    |
| 3.2.6               | Ajuda (quando existir, F11) no mesmo lugar em todas as telas                                                    | Não há ajuda                                                              |
| 3.3.7               | Não pedir de novo o que já foi informado no mesmo fluxo                                                         | Atende; manter no F1 (o valor recebido não se digita duas vezes)          |
| 3.3.8               | Login sem teste cognitivo; colar senha e gerenciador de senhas funcionam                                        | Atende (e-mail e senha, Google)                                           |
| 1.4.1               | Estado nunca só por cor                                                                                         | Atende (ponto + texto, ícone no quadro)                                   |
| 1.4.11              | Contraste de 3:1 nas barras de unidade e no progresso                                                           | Verificar `--border-strong` contra `--bg` no tema claro                   |
| Teclado             | ⌘K, atalhos e seleção em lote operáveis só pelo teclado, com foco visível                                       | —                                                                         |
| Leitor de tela      | Colunas de valor da lista de compras com rótulo (P-11)                                                          | Sem rótulo                                                                |

**Processo:** trocar `wcag21aa` por `wcag22aa` em [e2e/support/app.ts](e2e/support/app.ts) e "WCAG 2.1 AA" por "WCAG 2.2 AA" em PRODUCT §9. Acrescentar ao roteiro manual de cada entrega: navegar o Novo pedido só com teclado no celular e o "Desfazer" com VoiceOver.

---

## 7. Priorização por impacto e esforço

Impacto: efeito no uso diário do público inicial. Esforço: P (até 2 dias), M (até 1 semana), G (mais de 1 semana), com front-end e API.

| Item                                               | Impacto | Esforço | Quadrante                 |
| -------------------------------------------------- | ------- | ------- | ------------------------- |
| Erros no campo e erro persistente (P-03)           | Alto    | P       | **Fazer já**              |
| Consistência dos números e do trilho (P-07, P-08)  | Médio   | P       | **Fazer já**              |
| Saldo neutro, âmbar só quando pede cobrança (P-10) | Médio   | P       | **Fazer já**              |
| Cabeçalhos na lista de compras (P-11)              | Médio   | P       | **Fazer já**              |
| Toast com pausa e fila (P-13)                      | Médio   | P       | **Fazer já**              |
| WCAG 2.2 no processo (P-24)                        | Baixo   | P       | **Fazer já**              |
| Pedido mais rápido (F5)                            | Alto    | M       | **Prioridade**            |
| Receber do cliente (F1)                            | Alto    | M       | **Prioridade**            |
| Cobrança e idade do saldo (F2)                     | Alto    | M       | **Prioridade**            |
| Lista de pedidos completa (F3)                     | Alto    | M       | **Prioridade**            |
| Atenção completa e com ação (F8)                   | Médio   | P       | **Prioridade**            |
| Compra pelo total (F6)                             | Médio   | P       | **Prioridade**            |
| Abas unificadas (P-09)                             | Médio   | M       | Planejar                  |
| Ações em lote (F4)                                 | Alto    | G       | Planejar                  |
| ⌘K e atalhos (F7)                                  | Médio   | M       | Planejar                  |
| Linha do tempo do cliente (F9)                     | Médio   | M       | Planejar                  |
| Lista sem internet (F10)                           | Médio   | G       | Esperar o piloto          |
| Primeiro uso guiado (F11)                          | Médio   | P       | Antes do lançamento (E14) |
| Retirar `/prototipo` (P-23)                        | Baixo   | P       | Quando quiser             |

---

## 8. Roadmap de evolução

Sugestão de encaixe no [ROADMAP](docs/ROADMAP.md): as fases abaixo correm ao lado da E11 (link de pagamento) e terminam antes da E14 (lançamento público). Cada uma tem um critério de aceite medível.

### Fase A: base consistente (1 a 2 semanas)

Design system da Parte 2: números, abas, trilho, mensagens de erro e toast; saldo neutro; cabeçalhos da lista de compras; WCAG 2.2 no processo.
**Aceite:** nenhuma tela com número em destaque fora de Archivo; um componente de abas; todo erro de formulário ligado ao campo; axe 2.2 AA limpo.

**Estado (02/12/2026): feita.**

- Números em destaque em Archivo (faixa do Painel, Financeiro, total do pedido novo, contagens da atenção). O `Figures` saiu; o Financeiro usa o `KeyFigures` das fichas.
- Um desenho de abas (`StageTabs`, com contagem opcional e variante `inline`), também em quatro lugares que tinham o seu: `FilterTabs`, o seletor "Produtos · Pedidos · Compras feitas" da lista e "Produtos · Categorias · Clientes" do Painel (este último não tinha entrado na contagem da P-09).
- Trilho do pedido sem cartão, sem rótulo acima do título e sem caixa alta; rascunho mostra o total "no rascunho".
- `Field` com `error`: marca o campo e liga a mensagem a ele. A ajuda e o erro saíram de dentro do `<label>`, onde entravam no nome do campo (o leitor de tela dizia o erro duas vezes). O formulário do pedido mostra o erro junto do cliente, dos produtos, do preço, do desconto ou do adiantamento, e repete no rodapé.
- Toast: até três, pausa com ponteiro ou foco, e o erro fica até ser fechado (22 chamadas passaram a usar o erro).
  **Desvio da proposta:** o componente `Notice` (aviso dentro da seção) não foi criado. Os erros de ação continuam no canto, mas persistentes e anunciados na hora, o que atende WCAG 2.2.1 e 4.1.3 sem mexer em cada tela. Fica o `Notice` para quando as faixas de sobra, de pedidos fora da lista e do pedido do site forem revistas.
- Saldo neutro nas listas de pedidos e na ficha do cliente; âmbar só para entregue e não pago.
- Cabeçalhos "Falta gastar" e "Gasto" na lista de compras, com o rótulo também para o leitor de tela.
- Ações das fichas de pedido, cliente e produto no cabeçalho.
- Movimento reduzido mantém a opacidade; link "Ir para o conteúdo" sem pílula.
- WCAG 2.2 AA nos testes de navegador e em PRODUCT §9; DESIGN atualizado.
- Ficou para a fase B: foco possivelmente encoberto pelo rodapé do pedido (P-15), que pede teste com teclado num aparelho.

### Fase B: velocidade e dinheiro (2 a 3 semanas)

F5 (pedido mais rápido), F1 (receber do cliente), F2 (cobrança), F8 (atenção completa), F6 (compra pelo total).
**Aceite:** pedido com cliente novo e dois produtos novos em menos de 30 s, medido com um vendedor do piloto num celular; Pix único quitando três pedidos em uma operação.

**Estado (02/12/2026): feita, menos o F2 e duas partes do F5 e do F8.**

- **F1, receber do cliente.** `POST /customers/:id/receipts`: um valor repartido do pedido mais antigo ao mais novo, um pagamento por pedido, tudo ou nada, idempotente, com ajuste manual validado no servidor. A regra de repartição está em `packages/domain` (`distributeReceipt`, 7 testes) e é a mesma que a tela usa na prévia. Na ficha do cliente, "Receber" abre a folha com a divisão editável. 10 testes de API e 1 fluxo de navegador, nos dois tamanhos de tela. Registrado em PRODUCT §6.8.
- **F6, compra pelo total.** "Por unidade · Pelo total" no formulário de compra; o custo unitário é o total ÷ quantidade, meio para cima, e a tela mostra a diferença de centavos antes de confirmar. A compra em lote não ganhou a opção. Registrado em PRODUCT §6.5.
- **F5, pedido mais rápido.** Clientes recentes primeiro (`sort=recent` na API), lista de produtos que continua aberta (foto, "N no pedido" e sobra em cada opção), WhatsApp opcional ao criar o cliente, `ChoiceGroup` para forma de pagamento e tipo de desconto, ⌘ ou Ctrl com Enter confirma.
  **Não feito:** o último preço daquele cliente. **Desvio:** a sobra aparece como dica ("dá para usar depois de salvar"), e só para quem cuida de compras, porque a lista de sobras exige essa permissão e a sobra só se aloca a um pedido que já existe (PRODUCT §6.6). Um produto sem preço leva o cursor ao preço, e a lista fecha.
- **F8, atenção.** "Rascunhos para confirmar", com o botão Confirmar na própria linha. **Não feito:** as sobras que um pedido espera, e entregar ou receber direto da linha (hoje abrem a ficha).
- **F2, cobrança.** Fica para depois da decisão pendente (o "saldo enviado" entra sozinho no histórico do cliente?).
- **Medição.** Os 30 s do critério de aceite continuam sem medir com uma pessoa num celular. Nada aqui afirma que a meta foi atingida.

### Fase C: produtividade (2 a 3 semanas)

F3 (lista de pedidos completa), F4 (lote), F7 (⌘K), F9 (linha do tempo).
**Aceite:** responder sem rolar "quem pediu o produto X", "pedidos desta semana" e "o mais antigo sem entrega"; confirmar a entrega de dez pedidos prontos em menos de um minuto.

### Fase D: depois do piloto

F10 (lista sem internet), F11 (primeiro uso), e o que o piloto mostrar. Reavaliar com dados: variações de produto, devolução após entrega (PRODUCT D6), fornecedor como texto livre na compra.

---

# Parte 2: proposta de evolução

Nada aqui muda a identidade aprovada: violeta só para agir, menu escuro e estreito, filetes no lugar de caixas, cantos quase retos, faixa de etapas, barra por unidade, foto ou inicial nas listas, Inter, Archivo e JetBrains Mono. A proposta consolida o que já existe e acrescenta só o que as funcionalidades acima pedem.

## 9. Design system

### 9.1 Tipografia: um papel por fonte

| Papel                          | Fonte                                | Tamanho (celular / desktop) | Onde                                                 |
| ------------------------------ | ------------------------------------ | --------------------------- | ---------------------------------------------------- |
| Número principal               | Archivo 700                          | 30 / 48                     | O número da tela (`Summary`)                         |
| Número de apoio                | Archivo 600                          | 18 / 22                     | Fileira de números, faixa de etapas, total do pedido |
| Título de tela                 | Archivo 700                          | 22 / 28                     | Igual a hoje                                         |
| Título de seção                | Archivo 700                          | 16                          | Igual a hoje                                         |
| Texto                          | Inter 400 / 600                      | 15 / 14                     | Igual a hoje                                         |
| Metadados                      | Inter 400                            | 12                          | Igual a hoje                                         |
| Valor em tabela, SKU, contagem | JetBrains Mono, algarismos tabulares | 13                          | **Só** dentro de tabelas e linhas de lista           |

Regra nova no DESIGN §3: "JetBrains Mono nunca passa de 15 px."

Tokens novos em `globals.css`, para o tamanho deixar de ser escrito à mão em cada tela: `--text-figure-xl`, `--text-figure`, `--text-title`, `--text-section`, `--text-body`, `--text-meta`.

### 9.2 Cor: regras de uso, sem tons novos

- **Âmbar** (`--warning`) só para dinheiro parado ou prazo vencido: entregue e não pago, previsão passada, saldo com mais de 30 dias. Saldo comum fica em `--text`.
- **Vermelho** (`--danger`) só para erro, indisponível e ação destrutiva. O valor negativo do Financeiro fica em `--text`, com o sinal e uma frase.
- **Violeta** continua só para a ação e para "falta comprar". O número principal das telas segue em `--accent-text`.

### 9.3 Componentes

| Componente      | Mudança                                                                                                                                                            | Substitui                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| **Figures**     | Um componente com três tamanhos: `page` (o número principal e os apoios), `record` (fichas), `strip` (faixa de etapas)                                             | `Summary` stats, `KeyFigures`, `Figures`, os números de `Flow`                                    |
| **Tabs**        | Um componente com contagem opcional, traço violeta de 3 px e a fatia da fita na aba ativa. Usado para etapas, categorias, situação e as visões da lista de compras | `StageTabs`, `FilterTabs`, o seletor da lista de compras, o `Select` de categoria em Produtos     |
| **FilterBar**   | Busca, chips de filtro removíveis, ordenação; tudo na URL (DESIGN §8 já pede)                                                                                      | Barras montadas em cada tela                                                                      |
| **DataList**    | `RecordList` com cabeçalhos ordenáveis, seleção e barra de lote. No celular, continua lista de duas linhas                                                         | `RecordList`, as listas feitas à mão em Pedidos e na lista de compras                             |
| **BulkBar**     | Barra fixa com "N selecionados", até duas ações e "Ações". No celular, ocupa o lugar da barra inferior                                                             | —                                                                                                 |
| **Field**       | Prop `error`: contorno vermelho, `aria-invalid`, `aria-describedby`; a mensagem substitui a ajuda (como DESIGN §7 já descreve)                                     | Mensagem única no rodapé                                                                          |
| **Notice**      | Aviso persistente dentro de uma seção ou folha: informação (`--accent-subtle`), atenção e erro. Sem listra lateral, sem ícone decorativo. Com ação opcional        | As faixas de sobra, de pedidos fora da lista, do pedido do site, e os erros que hoje vão ao toast |
| **Toast**       | Só sucesso. Fila de até três, pausa com mouse ou foco, 8 s depois de sair o foco                                                                                   | Toast atual                                                                                       |
| **CommandMenu** | Sobre `cmdk`, que o app já usa: busca em pedidos, clientes e produtos, ações da tela atual, ir para                                                                | — (previsto no DESIGN §7)                                                                         |
| **Rail**        | Mesmas regras das fichas: superfície sem borda, títulos de seção iguais aos do `Panel`, número principal pela regra da ficha                                       | O cartão atual do trilho                                                                          |
| **Timeline**    | Lista de eventos com data à esquerda (o histórico do pedido já tem esse desenho) reaproveitada no cliente                                                          | `OrderHistory` vira o caso geral                                                                  |
| **PageHeader**  | As ações sempre no cabeçalho, também nas fichas                                                                                                                    | A linha de ações abaixo do título                                                                 |

Continuam proibidos (DESIGN §1): cartões soltos com número, etiquetas com fundo, pílulas, listra lateral, ilustração em estado vazio, animação de entrada em listas.

## 10. Principais telas

Esboços de estrutura; proporções e textos finais saem na fase de construção, com capturas para aprovação.

### Pedidos (desktop)

```
Pedidos                                                    [+ Novo pedido]
14 em andamento · R$ 25.009,10 a receber
[Cliente, número ou produto…                    ] [Período ▾] [Ordenar: mais antigo ▾]
 Todos 16   Entregar 3   Comprar 9   Receber 2   Rascunhos 1   Concluídos 1
 R$ 33.407,10 vendidos · 16 pedidos
 Chips: [Atrasados ✕] [Produto: AirPods Pro 2 ✕]                    Limpar
─────────────────────────────────────────────────────────────────────────────
 ☐  [foto] Rafael Oliveira #15          Entregar 3 un.        R$ 1.797,00
           AirPods Pro 2, Capa × 2       01/12 · previsão 10/12  falta R$ 1.797,00
 ☐  [foto] Mariana Souza #1             Receber               R$ 5.648,00
           iPhone 16, Capa               entregue há 3 dias    falta R$ 4.648,00  ← âmbar
─────────────────────────────────────────────────────────────────────────────
 Com seleção: [3 selecionados]  [Confirmar entrega]  [Enviar resumo]  [Ações ▾]
```

### Novo pedido (celular)

```
← Novo pedido
Cliente
 [Buscar ou criar cliente            ]
   Recentes: Mariana Souza · João Pedro Lima · Beatriz Santos
   Criar "Ana Paula"  → abre nome + WhatsApp (opcional)
Produtos
 [foto] iPhone 16 128GB   1 em mãos · sobra 1  [Usar sobra]
        [−] 1 [+]   R$ 5.499,00
 [+ Adicionar produto]  (a busca fica aberta até fechar)
Detalhes · Adiantamento
──────────────── rodapé fixo ────────────────
 Total                          R$ 5.499,00
 [Salvar rascunho]     [Confirmar pedido]
```

### Lista de compras (desktop)

```
← Viagem Paraguai 05/12                      [Produtos 12 | Pedidos 14 | Compras 6]  [Ações ▾]
15 unidades faltam        Gasto R$ 17.750,95 · Falta gastar ≈ R$ 5.964,00 · Despesas R$ 280,00
███████████████████░░░░░░░░░░  atualizada às 14:32
[Produto, SKU ou cliente…]   Falta comprar 9  Parcial 3  Comprado 3  Indisponível 0  Todos 12
                                                    Unidades     Falta gastar      Gasto
[2] [foto] Carregador Anker 65W      André 2         ▮▯▯         ≈ R$ 260,00     R$ 125,00
```

A folha "Registrar compra" ganha a alternância **Por unidade · Pelo total**.

### Cliente

```
← Mariana Souza                         [+ Novo pedido] [Receber] [Ações ▾]
(11) 98765-4321
Saldo devedor R$ 4.737,90 · Total comprado · Pedidos · Ticket médio
Linha do tempo                                  │ Contato
 hoje   Saldo enviado pelo WhatsApp (R$ 4.737,90)│ O que mais compra
 01/12  Pagamento Pix R$ 1.000,00 · Pedido #1    │
 01/12  Entrega · Pedido #1                       │
 01/12  Pedido #13 · Creme Cicaplast · R$ 89,90   │
```

"Receber" abre a folha: valor recebido, forma, e a prévia de quanto vai para cada pedido (do mais antigo ao mais novo), editável antes de confirmar.

### Financeiro

```
Financeiro                                       [Despesas gerais] [dezembro de 2026 ▾]
A receber R$ 25.009,10 · Entradas R$ 8.398,00 · Saídas R$ 18.030,95 · Entradas − saídas −R$ 9.632,95
                                     As compras da lista entraram este mês; as vendas entram quando os clientes pagarem.
Movimentos do mês                     │ A receber por cliente
                                      │  André Carvalho   R$ 5.997,00  há 3 dias   [Enviar saldo]
                                      │  Mariana Souza    R$ 4.737,90  há 31 dias  [Enviar saldo]  ← âmbar
```

### Painel

```
Faixa de etapas (Archivo)
O que precisa da sua atenção (primeiro, quando houver atraso)
 2  Rascunhos para confirmar        Beatriz Santos #16 e mais 1     [Confirmar]
 1  Pronto para entrega             Rafael Oliveira #15             [Entregar]
 3  Entregues com saldo             Mariana Souza #1 e mais 2       [Receber]
Resultado: só os meses desde o primeiro pedido
```

---

## 11. Decisões

**Decididas pelo dono do projeto (02/12/2026)**

1. **Ordem das fases:** A (base consistente), depois B (velocidade e dinheiro), depois C.
2. **F1, receber do cliente:** aprovada como proposta. Um valor distribuído entre os pedidos com saldo, do mais antigo ao mais novo, ajustável antes de confirmar, sem passar da soma dos saldos; gera um pagamento por pedido. Entra em PRODUCT §6.8 no commit que a implementar.
3. **F6, compra pelo total:** o custo unitário é o total ÷ quantidade, arredondado meio para cima na menor unidade da moeda; o total gravado pode diferir do digitado em poucos centavos, e a tela mostra a diferença antes de confirmar. Entra em PRODUCT §6.5 no commit que a implementar.

**Ainda em aberto**

4. **F2, cobrança:** "saldo enviado" entra no histórico do cliente como evento automático ao tocar em "Enviar saldo"? (decidir antes da fase B)
5. **Contagem no menu lateral:** aceitável dentro de "sem bolinhas e selos" do DESIGN? (decidir antes da fase C)
