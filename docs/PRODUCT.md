# Ordely — Produto

> Fonte de verdade para visão, escopo, requisitos e regras de negócio.
> Modelo de dados em [DOMAIN_MODEL.md](DOMAIN_MODEL.md), decisões técnicas em [ARCHITECTURE.md](ARCHITECTURE.md), entregas em [ROADMAP.md](ROADMAP.md).
>
> Marcadores usados neste documento:
> - **[DECIDIDO]**: regra fechada; implementar assim.
> - **[ABERTO · recomendação]**: decisão pendente, com a abordagem recomendada. Implementar a recomendação só depois de confirmada.

---

## 1. Visão

A Ordely é uma plataforma de gestão comercial **orientada à demanda**: o usuário **vende primeiro e compra depois**.

Ele registra os pedidos dos clientes à medida que chegam. A Ordely junta o que precisa ser comprado, devolve o que foi comprado a cada pedido, acompanha a entrega e controla quanto cada cliente ainda deve.

O objetivo é substituir WhatsApp, planilhas e anotações por um fluxo único e rastreável:

```
Pedido → Lista de compras → Compra → Alocação → Entrega → Recebimento
```

### O que a Ordely não é

- **Não é um ERP**, nem um ERP reduzido.
- Não é sistema de logística, fiscal ou contábil, nem de controle de estoque completo. Tem um **estoque leve**: o que já está em mãos, separado entre o que espera entrega e as sobras (seção 6.6).
- Não é marketplace nem loja virtual. Cobrar um pedido por link e receber pedidos do site do vendedor não mudam isso: a Ordely não tem vitrine nem carrinho.

O diferencial está na lista de compras, que consolida a demanda e a devolve aos pedidos. Clientes, produtos, financeiro e dashboard existem para apoiar esse fluxo, não como módulos com valor próprio.

### Nome

**[DECIDIDO]** (29/11/2026) Nova identidade visual e frase "Da demanda à compra, em um só lugar.", da folha de marca em `docs/brand/` (DESIGN §0).

**[ABERTO · recomendação]** Disponibilidade legal do nome ainda não verificada:
- verificar registro (INPI e, se houver expansão, USPTO e DINAPI no Paraguai) e domínio;
- considerar o risco de grafia: muita gente vai escrever "Orderly", nome já usado por outras empresas.

**Recomendação:** fazer a verificação antes de chamar os primeiros clientes. O nome aparece só em textos e na configuração da marca.

---

## 2. Público

### Público inicial (MVP) — [DECIDIDO]

**Revendedores que trabalham sob encomenda**: pessoas ou pequenos negócios que recebem pedidos, compram para atendê-los, entregam e recebem, muitas vezes de forma parcelada ou com adiantamento.

Exemplos: quem traz produtos do Paraguai, dos EUA, da Europa, da China ou de outra cidade, revendedores de eletrônicos, roupas, cosméticos e acessórios, compras sob demanda em geral.

Características que orientam o produto:
- Trabalha pelo celular, quase sempre no meio de conversas de WhatsApp.
- Tem dezenas a poucas centenas de pedidos por ciclo, não milhares.
- Compra em lotes ("ciclos": uma viagem, um pedido ao fornecedor).
- Muitas vezes compra numa moeda e vende em outra.
- O concorrente real é a planilha, que é gratuita. A Ordely precisa ser **mais rápida** que ela, não só mais organizada.

### Fora do público inicial

- **Operações baseadas em estoque próprio** (compram antes de vender). A Ordely mostra o que está em mãos e as sobras (seção 6.6), mas não faz gestão completa de estoque. Esse público pode ser atendido depois, se a demanda se confirmar.
- Negócios que precisam de emissão fiscal, múltiplos depósitos ou logística.

### Mercado e idioma

**[DECIDIDO]** (28/11/2026) Os vendedores estão **no Brasil**. A mercadoria pode vir de fora (Paraguai, EUA, Europa, China e outros), o que afeta a moeda das compras, não a da venda.

Lançar só em **pt-BR**, com os textos da interface centralizados em arquivos de mensagens desde o início.

---

## 3. Princípios de produto

Em ordem de prioridade quando entram em conflito:

1. **Velocidade de registro.** Criar um pedido pelo celular em menos de 30 segundos, com cliente e produtos novos inclusos.
2. **Clareza sobre o que fazer agora.** Toda tela responde "o que precisa da minha atenção?".
3. **Consistência dos números.** Quantidades e valores nunca divergem entre telas. Na dúvida, o sistema calcula em vez de guardar.
4. **Mobile como uso principal**, não como adaptação.
5. **Rastreabilidade.** De qualquer valor ou unidade chega-se ao pedido, ao cliente e à compra de origem.
6. **Simplicidade antes de flexibilidade.** Uma boa regra padrão vale mais que uma configuração.
7. **Isolamento total entre organizações.**

Uma funcionalidade só entra se resolver um problema observado no público inicial. "Outros sistemas têm" não é justificativa.

---

## 4. Glossário

| Termo | Definição |
|---|---|
| **Organização** | Conta do negócio. Todo dado comercial pertence a uma organização. |
| **Pedido** | Solicitação de um cliente com um ou mais itens. |
| **Item do pedido** | Produto, quantidade e preço negociado dentro de um pedido. |
| **Demanda pendente** | Quantidade de um item ainda sem unidades alocadas. |
| **Ciclo de compra** | Agrupamento de compras feitas num mesmo momento (uma viagem, um pedido ao fornecedor). |
| **Lista de compras** | A visão do ciclo: o que comprar, quanto, para quem, por quanto. |
| **Compra (linha de compra)** | Registro de que N unidades de um produto foram adquiridas a um custo unitário. |
| **Alocação** | Vínculo entre unidades compradas e um item de pedido. É ela que "atende" o pedido. |
| **Sobra** | Unidade comprada e ainda não alocada a nenhum pedido. |
| **Entrega** | Confirmação, dentro do pedido, de que unidades alocadas foram entregues ao cliente. |
| **Pagamento** | Valor recebido do cliente para um pedido. Um adiantamento é um pagamento feito antes da entrega. |
| **Estorno** | Devolução de valor ao cliente, registrada como pagamento negativo vinculado ao original. |
| **Moeda base** | Moeda em que a organização vende e apura resultado. |

---

## 5. Escopo

### MVP

| Área | Inclui |
|---|---|
| **Conta e equipe** | Cadastro, login, organização, convite de pessoas, quatro perfis de acesso (seção 6.1), dados da loja e da conta. |
| **Clientes** | Cadastro enxuto, busca, histórico de pedidos, total comprado, saldo devedor. |
| **Produtos** | Catálogo enxuto, criação rápida durante o pedido, ativo/inativo. |
| **Pedidos** | Criação, itens, preço negociado, desconto, observações, previsão de atendimento, status derivado, edição com regras, cancelamento, histórico. |
| **Pagamentos** | Pagamentos parciais, adiantamentos e estornos dentro do pedido. Saldo por pedido e por cliente. |
| **Lista de compras** | Ciclos, consolidação por produto, vínculo com pedidos e clientes, registro de compras parciais, custo estimado e realizado, indisponibilidade, alocação automática com ajuste manual, impressão, planilha e relatório da viagem. |
| **Sobras e estoque leve** | Saldo de unidades não alocadas por produto, reaproveitado por novos pedidos, ao lado das unidades compradas que esperam entrega. |
| **Financeiro** | A receber por cliente, recebimentos, estornos, compras e despesas do mês, entradas menos saídas, com planilha (E10, seção 6.13). |
| **Entrega** | Confirmação dentro do pedido, total ou parcial, com data e responsável. |
| **Resultado** | Custo e lucro por pedido (estimado e realizado), despesas do ciclo. |
| **Compartilhar** | Resumo do pedido e do saldo em texto pronto para enviar pelo WhatsApp (sem integração por API). |
| **Painel** | Lista de atenção e poucos indicadores com definição clara (seção 8). |

### Próxima fase — [DECIDIDO] (28/11/2026)

Nesta ordem (ROADMAP E8 a E13): novo visual e navegação; equipe, permissões e configurações; financeiro, estoque leve e painel com gráficos; link de pagamento para o cliente final; planos, assinatura e administração da plataforma; pedidos vindos do site do vendedor.

### Mais tarde, sem compromisso

Imagens de produto, histórico de preços, fornecedores como entidade, relatórios avançados, idioma espanhol, PWA com cache offline.

### Fora do escopo — [DECIDIDO]

Estoque com contagem, estoque mínimo, depósitos e inventário · recebimento ou conferência de mercadoria · módulo de entregas ou transportadoras · contabilidade · emissão fiscal · gestão de fornecedores · cadeia de suprimentos · integração com marketplaces · IA no produto · edição offline de dados financeiros.

---

## 6. Regras de negócio

### 6.1 Organização e equipe

- **[DECIDIDO]** Um usuário pode pertencer a várias organizações e escolhe a ativa. Todo dado comercial pertence a exatamente uma organização.
- **[DECIDIDO]** Toda organização tem pelo menos um Proprietário ativo.
- **[DECIDIDO]** (29/11/2026) Só um Proprietário dá ou tira o perfil de Proprietário, ou mexe em quem o tem. Um Gerente cuida das demais pessoas.
- **[DECIDIDO]** (29/11/2026) E-mails saem sem domínio próprio: por um Gmail padrão da Ordely, com o nome da loja nos convites, ou pelo Gmail que o Proprietário conectar. Confirmação de conta e recuperação de senha saem sempre pelo padrão. Todo convite também pode ser copiado ou enviado pelo WhatsApp.
- **[DECIDIDO]** (05/12/2026) Cada pessoa pode ligar a **verificação em duas etapas** em Minha conta: entrar com e-mail e senha passa a pedir o código de um aplicativo autenticador, ou um dos 10 códigos de reserva (cada um vale uma vez). É opcional para todos os perfis; torná-la obrigatória para o Proprietário fica para decisão futura.
- **[DECIDIDO]** (29/11/2026) **Desativar** tira o acesso na hora e mantém o histórico com o nome da pessoa; dá para reativar, ou convidar de novo.
- **[DECIDIDO]** (28/11/2026, E9) Cada pessoa tem um perfil, e **qualquer perfil pode ser dado a várias pessoas**, inclusive o de Proprietário (sócios com acesso total). O limite é o número de pessoas do plano (seção 6.12).
- **[DECIDIDO]** (28/11/2026, E9) Quatro perfis no lugar de "Membro":

| Permissão | Proprietário | Gerente | Vendedor | Comprador |
|---|---|---|---|---|
| Clientes, pedidos e pagamentos | sim | sim | sim | só consulta |
| Entregas | sim | sim | sim | não |
| Lista de compras, compras e despesas | sim | sim | não | sim |
| Custo e lucro | sim | sim | não | só custo |
| Financeiro | sim | sim | não | não |
| Produtos | sim | sim | criar | criar |
| Equipe e configurações da loja | sim | sim | não | não |
| Assinatura e exclusão da organização | sim | não | não | não |

- **[DECIDIDO]** (29/11/2026) O que cada linha quer dizer:
  - quem registra pagamentos também estorna e cancela pedidos com pagamento, sempre com registro na auditoria;
  - o Vendedor libera unidades e usa sobras num pedido, porque fazem parte da entrega; o Comprador faz o mesmo pelas sobras;
  - o Vendedor cadastra produto sem custo; editar, inativar e cuidar das categorias é de Gerente e Proprietário;
  - "Financeiro" são os totais do negócio: vendido, recebido, a receber e quem deve. Quem atende continua vendo o total e o saldo de cada pedido e de cada cliente;
  - o que o perfil não permite **não sai na resposta do servidor**, além de não aparecer na tela.
- **[DECIDIDO]** (29/11/2026) Quem era "Membro" antes desta mudança passou a Vendedor.

### 6.2 Clientes

- **[DECIDIDO]** (05/12/2026) No cadastro pela tela, nome e CPF ou CNPJ são obrigatórios; o documento tem os dígitos conferidos e não se repete na loja. Telefone, WhatsApp, e-mail, endereço e observações são opcionais, mas completos quando preenchidos (telefones com DDD, CEP com 8 algarismos, UF com a sigla). Clientes criados por integração chegam sem documento; ao editá-los na tela, ele passa a ser pedido.
- **[DECIDIDO]** O endereço é em partes: CEP, logradouro, número, complemento, bairro, cidade e UF. O CEP preenche logradouro, bairro, cidade e UF. Cadastros antigos mantêm a linha de texto até alguém preencher as partes.
- **[DECIDIDO]** Pode-se criar um cliente durante a criação do pedido: "Criar" abre a folha do cadastro completo, já com o nome digitado (05/12/2026, no lugar da criação só com o nome e do WhatsApp oferecido abaixo).
- **[DECIDIDO]** Telefone duplicado gera aviso, não bloqueio (familiares podem compartilhar número).
- **[DECIDIDO]** Clientes com pedidos são arquivados, nunca excluídos.
- **[DECIDIDO]** (05/12/2026) Quando o cliente pede a exclusão dos dados (LGPD), Proprietário ou Gerente usa "Apagar dados pessoais" na ficha. Nome, documento, telefone, WhatsApp, e-mail, endereço e observações saem, o nome vira "Cliente removido nº N" e o cadastro fica arquivado; pedidos e pagamentos continuam, para as contas da loja. Não tem volta, o cadastro não pode mais ser editado, e o histórico registra só que aconteceu e quem fez. Anotações livres dos pedidos não são varridas: se citarem o cliente, a loja apaga à mão.
- Valores consolidados (sempre calculados, nunca digitados):
  - **Total comprado**: soma dos totais dos pedidos não cancelados e fora de rascunho.
  - **Saldo devedor**: soma dos saldos desses pedidos.

### 6.3 Produtos

- **[DECIDIDO]** Todo item de pedido referencia um produto do catálogo. É isso que permite consolidar a lista de compras sem depender de texto livre.
- **[DECIDIDO]** Criar um produto durante o pedido exige só o nome. Preço sugerido, custo estimado, categoria e marca são opcionais.
- **[DECIDIDO]** Todo produto novo recebe um **SKU gerado automaticamente**, inclusive na criação rápida durante o pedido e ao duplicar um produto.
  - Formato curto: prefixo da organização + sequência com no mínimo 2 dígitos (`P01`, `P02`, … `P99`, `P100`). O prefixo padrão é `P` e pode ser alterado nas configurações. A mudança vale só para produtos novos.
  - A sequência é por organização, crescente e nunca reutilizada, nem quando o produto é inativado.
  - **O SKU não é editável** (decidido em 28/11/2026): é preenchido automaticamente no produto novo e não muda depois. Continua único na organização, sem diferenciar maiúsculas e minúsculas.
  - O SKU não carrega significado (categoria, marca), para não ficar errado quando o produto mudar.
- **[DECIDIDO]** O item do pedido guarda um **snapshot** do nome e do preço no momento da venda. Mudar o catálogo não altera pedidos existentes.
- **[DECIDIDO]** Produtos com pedidos são inativados, nunca excluídos. Produtos inativos não aparecem na busca de novos pedidos.
- **[DECIDIDO]** (28/11/2026) Variações (tamanho, cor): no MVP, cada variação é um produto ("Camiseta Básica P preta"), com criação rápida por duplicação. Avaliar variações de verdade quando o uso pedir, porque elas mexem em catálogo, consolidação e busca.
- **[DECIDIDO]** (28/11/2026) Produtos duplicados ("iPhone 15" e "iphone15"): sugerir os parecidos ao digitar o nome, sem bloquear a criação. Mesclar duplicados fica para depois.

- **[DECIDIDO]** (30/11/2026) Cada produto pode ter **uma foto** (PNG, JPEG ou WebP até 256 KB, reduzida no navegador antes do envio). Quem edita produtos troca e remove; quem vende vê. A foto de um produto novo é enviada junto do cadastro. Ela não faz parte do snapshot do pedido: trocar a foto muda o que os pedidos antigos mostram.

### 6.4 Pedidos

**Estrutura**

- **[DECIDIDO]** Um pedido tem cliente, itens, desconto opcional, observações e previsão de atendimento opcional.
- **[DECIDIDO]** Número sequencial por organização (#1, #2…), único e nunca reutilizado.
- **[DECIDIDO]** Valores:
  - `subtotal do item = quantidade × preço unitário negociado`
  - `subtotal do pedido = Σ subtotais dos itens`
  - `total = subtotal − desconto do pedido`
  - O desconto pode ser em valor ou em percentual. Percentual é convertido em valor com arredondamento meio para cima, na menor unidade da moeda, e o valor é o que fica guardado.
  - O total nunca é negativo.
- **[ABERTO · recomendação]** Desconto por item além do desconto do pedido. **Recomendação:** não. O preço negociado do item já resolve o desconto por item.
- **[DECIDIDO]** Quantidades são inteiras e positivas no MVP. Venda fracionada (kg, metro) fica fora do público inicial.

**Ciclo de vida**

O status operacional é **derivado** das quantidades. Só `Rascunho` e `Cancelado` são definidos explicitamente.

| Status | Condição |
|---|---|
| **Rascunho** | Definido pelo usuário. Não gera demanda nem conta em indicadores. |
| **Aguardando compra** | Confirmado, sem nenhuma unidade alocada. |
| **Parcialmente atendido** | Algumas unidades alocadas, não todas. |
| **Pronto para entrega** | Todas as unidades alocadas e alguma ainda não entregue. |
| **Entregue** | Todas as unidades entregues. |
| **Cancelado** | Definido pelo usuário. |

- **[DECIDIDO]** Pedidos são criados como confirmados por padrão, para que o fluxo rápido não exija um passo extra. "Salvar como rascunho" é uma opção explícita.
- **[DECIDIDO]** Entrega parcial é exibida como progresso ("3 de 5 entregues") e não cria um status próprio.

**Edição**

- **[DECIDIDO]** Pedidos em rascunho podem ser editados livremente.
- **[DECIDIDO]** Em pedidos confirmados:
  - aumentar a quantidade cria demanda pendente;
  - diminuir só é permitido até a quantidade já alocada. Para ir abaixo disso, desfaz-se a alocação e as unidades viram sobras;
  - não se pode reduzir abaixo da quantidade já entregue;
  - um item com alocação não pode ser removido sem antes desfazê-la;
  - mudar o preço é permitido enquanto o item não foi entregue. Se alterar o total, o saldo é recalculado e a alteração vai para o histórico;
  - nenhuma alteração pode deixar o total abaixo do valor já pago. Nesse caso, registra-se antes um estorno.
- **[DECIDIDO]** Toda alteração em pedido confirmado é registrada no histórico (quem, quando, o quê).
- **[DECIDIDO]** (30/11/2026) Quem registra pedidos pode **anotar** no histórico (até 500 caracteres). A anotação leva autor e data, não altera o pedido e não se edita nem se apaga.
- **[DECIDIDO]** (30/11/2026) **Duplicar** um pedido abre um novo com o mesmo cliente, itens, preços, desconto e observações, sem pagamentos, compras ou entregas.

**Taxa**

- **[DECIDIDO]** (08/12/2026) A taxa é cobrada **no pedido** (um valor ou um percentual sobre o subtotal já com o desconto) ou **por produto**: cada item tem a sua, um valor por unidade ou um percentual sobre o preço da unidade, sem contar o desconto do pedido. As duas formas não se somam. Por produto, a taxa do pedido é a soma das taxas dos itens e acompanha as quantidades, inclusive na devolução parcial. O percentual vira valor por unidade ao salvar, e é o valor que fica guardado.

**Cancelamento**

- **[DECIDIDO]** Pedido com unidades entregues só se cancela como **devolução do cliente** (06/12/2026): as entregas são desfeitas, o valor pago é estornado ou retido, e as unidades seguem o destino escolhido (sobra ou baixa com motivo). **Devolução parcial** (06/12/2026): o vendedor escolhe quantas unidades de cada item entregue voltaram; elas saem do pedido (que fica menor, e o item some se voltou inteiro), as entregas perdem essas unidades, o valor devolvido em dinheiro é escolhido (no mínimo o que o pedido novo exige) e as unidades seguem o destino escolhido (sobra ou baixa com motivo). Devolver tudo é a devolução do pedido inteiro.
- **[DECIDIDO]** Ao cancelar, as alocações são desfeitas e as unidades viram sobras.
- **[DECIDIDO]** Se o pedido cancelado tem saldo pago, o sistema exige uma decisão: estornar (registrar estorno) ou manter o valor como pago e anotar o motivo. Não existe crédito de cliente no MVP.
- **[DECIDIDO]** (06/12/2026) Ao cancelar, o vendedor também escolhe o destino das unidades já compradas para o pedido: voltam como sobra (padrão) ou dão baixa com motivo (§6.15).
- **[ABERTO · recomendação]** Devolução depois da entrega. **Recomendação:** fora do MVP. Se o uso mostrar que é comum, criar "devolução" como operação do pedido que desfaz a entrega e a alocação.

### 6.5 Lista de compras (ciclos)

**Ciclo**

- **[DECIDIDO]** Um ciclo tem nome (ex.: "Viagem 12/12"), data e estado: **Aberto** ou **Fechado**.
- **[DECIDIDO]** Pode haver mais de um ciclo aberto. A demanda pendente de um item pertence a **no máximo um ciclo aberto** de cada vez, o que impede comprar duas vezes para a mesma necessidade.
- **[DECIDIDO]** Ao criar o ciclo, o sistema propõe toda a demanda pendente que não está em outro ciclo aberto. O usuário pode tirar pedidos ou produtos antes de começar.
- **[DECIDIDO]** Pedidos confirmados depois da criação podem ser adicionados a um ciclo aberto.
- **[DECIDIDO]** Ao fechar o ciclo, a demanda que não foi atendida volta a ficar pendente e livre para o próximo. Um ciclo fechado é só leitura.

**Lista**

Para cada produto do ciclo, a lista mostra:
- quantidade necessária (soma da demanda vinculada);
- quantidade comprada e quantidade que falta;
- custo unitário estimado e custo total estimado;
- custo efetivo (soma das compras);
- clientes e pedidos vinculados, com quantidade por pedido;
- estado de aquisição.

| Estado de aquisição | Condição |
|---|---|
| **Não comprado** | Nenhuma compra registrada. |
| **Parcialmente comprado** | Comprado menos que o necessário. |
| **Comprado** | Comprado o necessário ou mais. |
| **Indisponível** | Marcado pelo usuário. Pode ser desmarcado. |

- **[DECIDIDO]** O estado é derivado das quantidades, exceto **Indisponível**, que é uma marcação.
- **[DECIDIDO]** Custo estimado: usa o valor digitado na lista. Se não houver, usa o custo estimado do produto. Se também não houver, fica sem estimativa, e o total estimado mostra quantos produtos estão sem estimativa.
- **[DECIDIDO]** Agrupamento por categoria. Agrupamento por fornecedor fica para depois do MVP (fornecedor não é entidade).
- **[DECIDIDO]** Impressão da lista e exportação em planilha (.xlsx; era CSV até 19/12/2026). Fechada a lista, a impressão mostra o que foi comprado, e a planilha é o relatório da viagem.
- **[DECIDIDO]** (07/12/2026) **Relatório da viagem.** Ao fechar a lista, o sistema baixa uma planilha (.xlsx) com as abas Resumo, Produtos, Compras (custo unitário, moeda, taxa de câmbio e custo na moeda da loja), Despesas, Câmbio, Pedidos (total, pago e saldo) e Sobras (com as baixas). Numa lista fechada, "Baixar relatório" gera de novo. A planilha não é guardada: sai com os dados do momento, então um pagamento recebido ou uma sobra usada depois aparece na nova. Receita e margem só entram para quem vê lucro. Depois de fechada a lista, entram em Pedidos os que receberam unidades dela.

**Registro de compras**

- **[DECIDIDO]** Uma compra registra produto, quantidade, custo unitário e moeda. Um mesmo produto pode ter várias compras no ciclo, em lojas e preços diferentes.
- **[DECIDIDO]** Pode-se comprar mais do que o necessário. O excedente vira sobra.
- **[DECIDIDO]** Pode-se comprar um produto que não estava na lista. Ele entra no ciclo e, sem demanda, vira sobra.
- **[DECIDIDO]** (01/12/2026) **Registrar várias compras** de uma vez: todos os produtos que faltam na lista (sem os indisponíveis), cada um com a quantidade vazia e o custo estimado preenchido, para conferir. Vale uma moeda com a sua taxa para a tela, e cada produto pode ter outra. Produto sem quantidade é ignorado. O envio grava todas as compras ou nenhuma, e a alocação é a automática (seção 6.6). O que foi digitado fica guardado no aparelho até ser enviado ou limpo. Importar planilha não entrou.
- **[DECIDIDO]** Para corrigir uma compra errada, ela é editada ou excluída enquanto o ciclo está aberto, desde que as unidades não tenham sido entregues. As alocações afetadas são refeitas.
- **[DECIDIDO]** (02/12/2026) **Custo pelo total pago.** Ao registrar uma compra, o custo pode ser informado de cada unidade ou como o total pago. Pelo total, o custo unitário gravado é o total ÷ quantidade, arredondado meio para cima na menor unidade da moeda. Como a compra guarda o custo unitário, o total gravado (unitário × quantidade) pode diferir do digitado em poucos centavos; a tela mostra a diferença antes de confirmar. A compra em lote (acima) segue com o custo de cada unidade.

### 6.6 Alocação e sobras

A alocação é o ponto em que inconsistências quantitativas surgiriam. Por isso as regras são estritas.

**Invariantes** — [DECIDIDO], garantidos no banco e no serviço:

1. As unidades alocadas de uma compra nunca passam da quantidade comprada.
2. As unidades alocadas a um item nunca passam da quantidade pedida.
3. As unidades entregues de um item nunca passam das unidades alocadas a ele.
4. **Sobra de um produto = unidades compradas − unidades alocadas**, sempre calculada e nunca guardada como número solto.

**Regra de alocação automática** — [DECIDIDO]

- Ao registrar uma compra, as unidades são alocadas automaticamente aos itens com demanda pendente daquele produto no ciclo, **por ordem de confirmação do pedido (o mais antigo primeiro)**. Em caso de empate, vale o menor número de pedido.
- **Exemplo:** necessidade de 6 (João 2, Maria 1, Pedro 3, nessa ordem) e compra de 5. João recebe 2, Maria 1, Pedro 2. Pedro fica com 1 pendente.
- A regra é fixa e explicada na tela. Não há motor de regras configurável.

**Ajuste manual** — [DECIDIDO]

- O usuário pode mover unidades entre itens do mesmo produto (ex.: priorizar Pedro, que já pagou). O sistema valida os invariantes.
- Toda alocação, desalocação e ajuste vai para a auditoria com usuário e data.

**Sobras** — [DECIDIDO]

- Unidades sem alocação (excedente de compra, cancelamento, redução de pedido) ficam disponíveis por produto e mantêm o custo da compra de origem.
- Ao confirmar um pedido de um produto que tem sobra, o sistema **oferece** usar a sobra (não aloca sozinho). Se o usuário aceitar, aloca da compra mais antiga primeiro.
- A tela de sobras destaca os produtos que têm sobra **e** demanda pendente, com a ação "Alocar", que segue a mesma ordem de prioridade da alocação automática.
- Sobras não têm localização, contagem física nem ajuste de inventário. Se uma unidade se perder, o usuário registra a **baixa** com motivo, o que reduz a sobra.
- **[DECIDIDO]** (28/11/2026) Unidades que o usuário já tinha antes de usar a Ordely entram como **compra avulsa** (sem ciclo), com custo informado. Ficam como sobra até alguém alocar.
- **[DECIDIDO]** (E5) Incluir um pedido numa lista não consome sobra: a oferta aparece no pedido e na tela de estoque. Excluir ou reduzir uma compra redistribui as outras compras da mesma lista.

**Estoque leve**

- **[DECIDIDO]** (30/11/2026, E10) O estoque responde a duas perguntas: **o que já tenho** e **o que está sobrando**. Não há contagem, estoque mínimo, depósitos, inventário nem uma tela de movimentações.
- **[DECIDIDO]** (30/11/2026, E10) Por produto, sempre calculado a partir das compras:
  - **Em mãos** = unidades compradas − entregues − baixadas;
  - **Para entregar** = unidades alocadas a pedidos e ainda não entregues;
  - **Sobra** = unidades compradas − alocadas − baixadas;
  - Em mãos = Para entregar + Sobra.
  - **Parado em sobras** = custo de compra das unidades sem dono, cada compra convertida pela própria taxa.
- Toda unidade registrada como comprada conta como em mãos, inclusive a de uma lista ainda aberta.
- A tela de estoque substitui a antiga tela de sobras e guarda as mesmas ações: alocar, dar baixa, compra avulsa e excluir compra avulsa. Quem a vê é quem cuida de compras (seção 6.1).

### 6.7 Entrega

- **[DECIDIDO]** A entrega acontece dentro do pedido. Não existe módulo de entregas.
- **[DECIDIDO]** A ação "Confirmar entrega" entrega por padrão todas as unidades alocadas e ainda não entregues. O usuário pode reduzir quantidades para uma entrega parcial.
- **[DECIDIDO]** Cada confirmação registra data, usuário e itens com quantidades.
- **[DECIDIDO]** Desfazer uma entrega é permitido (corrige cliques errados) e fica na auditoria.
- **[DECIDIDO]** A entrega independe do pagamento: um pedido pode estar entregue e ainda ter saldo.

### 6.8 Pagamentos

- **[DECIDIDO]** Um pagamento tem valor, data, forma (Pix, dinheiro, cartão, transferência, outro) e observação.
- **[DECIDIDO]** (04/12/2026) Para rastrear, um pagamento pode ter o **código da transação**: opcional ao registrar à mão (o ID do Pix, que começa com E, ou o NSU do comprovante) e automático no link de pagamento (o ID do pagamento no Mercado Pago ou o NSU da InfinitePay, que acham a transação no painel do provedor). O código aparece na ficha do pedido, no financeiro e na planilha dele, e na página do link para o cliente. O ID do Pix (E2E) não vem pelo link: a InfinitePay não o devolve, e o retorno do Mercado Pago ainda não foi confirmado.
- **[DECIDIDO]** Um adiantamento não é uma entidade separada. É um pagamento registrado antes da entrega, e a interface o identifica assim.
- **[DECIDIDO]** `saldo = total − Σ pagamentos` (estornos entram com sinal negativo).
- **[DECIDIDO]** Status financeiro derivado:

| Status | Condição |
|---|---|
| **Pendente** | Nenhum valor pago. |
| **Parcialmente pago** | 0 < pago < total. |
| **Pago** | pago = total. |
| **Estornado** | Pedido cancelado com tudo estornado. |

- **[DECIDIDO]** Não é permitido pagar mais que o saldo no MVP (sem crédito de cliente).
- **[DECIDIDO]** (29/11/2026, E9) A loja escolhe as formas de pagamento que aceita, ao menos uma. As outras deixam de ser oferecidas e são recusadas; o que já foi registrado não muda.
- **[DECIDIDO]** (E4) Só pedidos confirmados recebem pagamento: um rascunho precisa ser confirmado antes. Um pedido cancelado aceita estorno, não pagamento.
- **[DECIDIDO]** Um pagamento registrado não é editado. Para corrigir, registra-se um estorno, o que preserva a trilha financeira. Excluir um pagamento só é permitido nos primeiros 10 minutos depois do registro (erro de digitação), e a exclusão vai para a auditoria.
- **[DECIDIDO]** A criação de pagamento é idempotente: um duplo clique ou uma rede instável não registram dois pagamentos.
- **[DECIDIDO]** (02/12/2026) **Receber de um cliente em vários pedidos.** Um valor recebido é repartido entre os pedidos confirmados do cliente que têm saldo, **do mais antigo ao mais novo** (o desempate da alocação, §6.6), e cada parte vira **um pagamento do próprio pedido**, com a mesma forma, data e observação. Quem registra pode ajustar quanto vai a cada pedido antes de confirmar, desde que a soma seja o valor recebido. O valor não passa da soma dos saldos (sem crédito de cliente), nenhuma parte passa do saldo do pedido, e rascunhos e pedidos cancelados ficam de fora. Ou todos os pagamentos são gravados ou nenhum, e repetir a mesma requisição não duplica. Quem registra pagamentos pode receber (§6.1); a ação fica na ficha do cliente.
- **[ABERTO · recomendação]** Vencimento ou data prevista de recebimento. **Recomendação:** fora do MVP. O saldo devedor por cliente cobre a necessidade inicial.

### 6.9 Moeda e câmbio

- **[DECIDIDO]** Valores monetários são guardados como inteiros na menor unidade da moeda (centavos de BRL, guaranis sem casas decimais) junto com o código ISO 4217. Nunca como ponto flutuante.
- **[DECIDIDO]** Cada organização tem uma **moeda base**, em que vende e apura resultado.
- **[DECIDIDO]** No MVP, **pedidos e pagamentos são sempre na moeda base**.
- **[DECIDIDO]** Compras e despesas podem ser em qualquer moeda. Cada uma guarda a **taxa de conversão para a moeda base informada no momento do registro**. Essa taxa não muda depois (não há reavaliação cambial).
- **[DECIDIDO]** A organização pode guardar uma taxa padrão por moeda para agilizar o registro. Ela é só sugestão: cada compra guarda a sua.
- **[DECIDIDO]** (03/12/2026) Para cada moeda, a loja escolhe de onde vem essa taxa: **digitada**, **cotação comercial** ou **cotação de turismo**, com uma **margem** opcional em % (spread, IOF). **O padrão é a cotação comercial** (03/12/2026, pedido do dono do projeto): toda moeda que a loja não configurou segue a comercial, sem margem; apagar a taxa digitada volta para ela. As cotações vêm da AwesomeAPI (gratuita), pelo preço de venda, e se atualizam sozinhas: a primeira leitura depois de 30 minutos busca de novo. Turismo existe só para dólar e euro; ARS, CNY e PYG têm só comercial. Só há cotação para loja que vende em reais. Se a fonte falhar, ou mandar uma cotação que dobra ou cai à metade da anterior em menos de 3 dias, vale a última cotação guardada; sem nenhuma, vale a taxa da compra mais recente. A tela mostra a cotação, a hora dela e a taxa já com a margem.
- **[DECIDIDO]** (03/12/2026) A taxa atual entra sozinha nas sugestões de compras e despesas e nas **estimativas**: custo estimado das unidades ainda não compradas de cada pedido (e o lucro estimado), da lista e das sobras. Compras, despesas e pedidos já registrados não mudam.
- **[DECIDIDO]** (07/12/2026, pedido do dono do projeto) **Valor em dólar nos pedidos.** A lista, a ficha, o formulário, os pagamentos, o recibo, as mensagens ao cliente e a página do link de pagamento mostram, junto do valor em reais, o valor aproximado em dólar ("≈ US$") e a taxa usada ("US$ 1,00 = R$ 5,43"), para o cliente saber quanto é em dólar, a que taxa e quanto vai pagar em reais. Usa a mesma taxa de USD das sugestões (a escolhida pela loja, com a margem), **no momento em que a tela é aberta**: nada é gravado no pedido e o valor muda com a cotação. A cobrança continua em reais. Sem taxa de USD, o valor em dólar não aparece. O histórico do pedido fica só em reais.
- **[DECIDIDO]** (07/12/2026, pedido do dono do projeto) **Preço do item em dólar.** No formulário do pedido, cada item aceita o preço em US$, convertido para reais pela cotação do momento; o pedido grava em reais.
- **[DECIDIDO]** (07/12/2026, pedido do dono do projeto) **Troca de câmbio na lista.** Numa lista aberta, a pessoa registra quanto pagou na moeda da loja e quantos dólares recebeu. **Não é despesa:** não entra no gasto, nas despesas nem no Financeiro. A taxa média das trocas da lista (total pago ÷ total de dólares) passa a valer para as compras e despesas **em dólar** dela, as já registradas e as próximas, inclusive as de unidades já entregues; custo, lucro e margem usam essa taxa. Excluir uma troca refaz a média; sem nenhuma, cada compra e despesa volta à taxa registrada nela. A lista fechada não muda. O resultado mostra os dólares trocados, o gasto e a sobra; a sobra não entra no custo.
- **[DECIDIDO]** (07/12/2026, pedido do dono do projeto) **Taxa do pedido.** Cada pedido pode ter uma taxa cobrada do cliente, decidida na criação (e alterável na edição), em valor ou em % do subtotal já com o desconto. Total = subtotal − desconto + taxa. Ela aparece em linha própria na ficha, no recibo, na proposta e no link de pagamento, entra no lucro do pedido e é repartida entre os itens como o desconto. Pedidos do site entram sem taxa.
- **[ABERTO · recomendação]** Vender em mais de uma moeda (ex.: receber em dólar). **Recomendação:** não no MVP. A moeda do pedido existe no modelo, então suportar isso depois não exige migração destrutiva.

### 6.10 Custos, despesas e lucro

- **[DECIDIDO]** **Custo realizado de um item** = Σ (unidades alocadas × custo unitário da compra de origem convertido para a moeda base).
- **[DECIDIDO]** **Custo estimado de um item**: para unidades alocadas, o custo realizado. Para as pendentes, o custo estimado do ciclo ou do produto. Sem estimativa, o item é marcado como "custo incompleto" e não entra como zero.
- **[DECIDIDO]** Despesas (frete, taxas, passagem, hospedagem) são registradas com valor, moeda, taxa, data e descrição. Podem estar vinculadas a um ciclo ou ser gerais.
- **[DECIDIDO]** (28/11/2026) Rateio das despesas do ciclo entre os pedidos: **proporcionalmente ao custo de aquisição** das unidades alocadas no ciclo, calculado na consulta e nunca guardado (mudanças no ciclo recalculam sozinhas). Despesas gerais não são rateadas: aparecem no resultado do período.
  - **Resultado da lista:** receita = a parte do total de cada pedido (já com desconto) que corresponde às unidades compradas nela; margem = receita − custo dessas unidades − despesas. Sobras e baixas aparecem à parte.
  - (E6) Despesa de uma lista fechada não é registrada nem excluída, porque a lista é só leitura.
- **[DECIDIDO]** **Lucro do pedido** = total − custo − despesas rateadas.
  - **Estimado**: usa o custo estimado.
  - **Realizado**: só para pedidos totalmente alocados, usando o custo realizado.
- **[DECIDIDO]** A interface mostra sempre se um valor é **estimado** ou **realizado**.

### 6.11 Compartilhar com o cliente

- **[DECIDIDO]** No pedido, "Enviar proposta" (chamado "Enviar resumo" até 03/12/2026) gera um texto com os itens, o total em negrito (em reais, o que o cliente paga), os valores pagos e o saldo (só quando já há pagamento) e, com taxa de USD, o valor em dólar de cada linha e a taxa (07/12/2026), e abre o WhatsApp com o texto pronto (link `wa.me`) ou copia para a área de transferência.
- **[DECIDIDO]** No cliente, "Enviar saldo" faz o mesmo com os pedidos em aberto.
- **[DECIDIDO]** (29/11/2026, E9) A loja pode trocar a saudação das mensagens (`{nome}` é o primeiro nome do cliente) e acrescentar um rodapé, por exemplo a chave Pix.
- Não há integração com a API do WhatsApp nem envio automático. "WhatsApp", nas fichas, só abre a conversa.
- **[DECIDIDO]** (30/11/2026) **Imprimir recibo** gera um comprovante com a loja, o cliente, os itens, os pagamentos e o saldo, com o aviso "sem valor fiscal". (03/12/2026) Em A4, sem a data e o endereço do navegador: no alto a logo, o nome e o contato da loja e, à direita, "Recibo do pedido #n" com as datas do pedido e da emissão; depois o cliente, os itens em tabela, os pagamentos ao lado do total, do pago e do valor a pagar, e o rodapé das mensagens da loja. Nota fiscal continua fora do escopo.

**Dados da loja** (E9): nome, telefone, e-mail, endereço, logo (PNG, JPEG ou WebP até 256 KB), prazo de entrega sugerido, que preenche a previsão de um pedido novo. A logo aparece no menu e, com o telefone e o endereço, na lista de compras impressa.

**Fichas** — **[DECIDIDO]** (30/11/2026) Cada registro tem uma tela com o que há sobre ele e o próximo passo. O que o perfil não vê não sai do servidor (seção 6.1).

- **Cliente:** saldo e desde quando, total comprado, pedidos confirmados, **ticket médio** (total comprado ÷ pedidos), os pedidos, os 30 últimos pagamentos e os cinco produtos que mais compra, pelo valor já com o desconto repartido.
- **Produto:** **margem pelo último custo** (preço sugerido − custo unitário da compra mais recente; só para quem vê lucro), último custo, em mãos, unidades vendidas (o valor, só para quem vê o Financeiro), os 30 últimos pedidos e, para quem vê custo, as 20 últimas compras.
- **Pedido:** as etapas (pedido, compra, entrega, recebimento), o custo, as compras e a lista de cada item, o lucro, e o cliente com o que mais ele deve.
- **Lista de compras:** além dos produtos, os pedidos atendidos (unidades compradas, total e saldo), as compras feitas, as despesas e o texto do que falta, para compartilhar.

### 6.12 Planos e assinatura

**[DECIDIDO]** Há assinatura, com recursos e limites por plano (E12). Vencer a assinatura **nunca apaga dados**.

**[DECIDIDO]** (28/11/2026; preços e limites revistos em 05/12/2026) Planos abaixo. Os preços são uma hipótese a validar com os primeiros clientes. Na revisão, o Profissional ganhou limite de pedidos: com tudo ilimitado por R$ 59, nenhuma loja tinha motivo para subir ao Equipe.

**[DECIDIDO]** (07/12/2026) Preço, pessoas, pedidos por mês, os quatro recursos (financeiro, link de pagamento, perfis de acesso, pedidos pelo site), dias de teste, dias de tolerância e mensalidades do anual são ajustados no console da plataforma ([ADMIN_CONSOLE.md](ADMIN_CONSOLE.md)). A tabela abaixo é o ponto de partida. Limites e recursos mudam na hora para quem está no plano; o plano gratuito continua com tudo.

| | Essencial | Profissional | Equipe |
|---|---|---|---|
| Preço por mês, por loja | R$ 39 | R$ 89 | R$ 179 |
| Pessoas | 1 | 3 | 10 |
| Pedidos por mês | 150 | 1.000 | sem limite |
| Pedidos, compras, entregas, clientes, produtos | sim | sim | sim |
| Estoque leve e painel básico | sim | sim | sim |
| Financeiro, lucro e gráficos | não | sim | sim |
| Link de pagamento | não | sim | sim |
| Perfis de acesso | não | sim | sim |
| Pedidos do site | não | não | sim |

- 14 dias de teste do Profissional, **com cartão cadastrado no início**. A primeira cobrança acontece ao fim do teste, se não houver cancelamento. Antes de cadastrar o cartão, a tela mostra o valor e a data da cobrança; um aviso por e-mail chega antes dela; cancelar é feito na própria tela.
- O cartão é digitado e guardado no provedor de cobrança. A Ordely não recebe nem armazena os dados dele.
- No plano anual, dois meses grátis.
- Limite de pedidos: aviso ao chegar a 80%. Ao passar, o sistema pede a troca de plano; depois de 7 dias, deixa de criar pedidos novos.
- Pagamento atrasado: 7 dias de tolerância; depois, somente leitura, com exportação disponível.
- Troca para um plano menor com pessoas demais: o proprietário escolhe quem continua.
- A Ordely não cobra percentual sobre as vendas do vendedor; as tarifas do provedor de pagamento são dele.

**Como está implementado (E12, 01/12/2026).** A situação da assinatura é `gratuita` (no código, `pilot`), `em teste`, `ativa`, `atrasada` ou `cancelada`. Loja sem assinatura registrada é gratuita: tudo liberado, sem cobrança. Atrasada há mais de 7 dias, teste ou período pago vencidos viram **somente leitura**: consultas e a exportação dos dados continuam; criar e alterar respondem `402`. Recurso fora do plano também responde `402`, e a interface esconde ou explica o que falta. O limite de pessoas vale ao convidar e ao reativar; o de pedidos, ao confirmar (rascunho não conta): aviso a partir de 80%, `402` depois de 7 dias acima do limite. Só o Proprietário exporta os dados, e a exportação não leva senhas, chaves nem as imagens. Até haver provedor, quem cuida da plataforma muda plano e situação em `/admin`, e a mudança fica no histórico da loja.
- Enquanto a cobrança não existe, nenhuma loja paga.
- (05/12/2026) A tela Configurações, Plano mostra a situação, os três planos com preço mensal e anual (o anual custa dez mensalidades), assinar, trocar e cancelar. Assinar e trocar levam ao Mercado Pago depois de mostrar o valor e a data da primeira cobrança; cancelar pergunta o motivo, opcional. Quem assina pela primeira vez tem 14 dias de teste; a troca vale na hora e o valor novo entra na próxima cobrança. Só o Proprietário assina, troca e cancela.

- **[DECIDIDO]** (09/12/2026) **Aviso da primeira cobrança.** Três dias antes do fim do teste, cada Proprietário ativo da loja, com o e-mail verificado, recebe uma mensagem com a loja, o plano, a data da primeira cobrança e o caminho para ver o plano ou cancelar. Sai uma vez por teste (um teste novo, com outro fim, recebe outro aviso) e **só com a cobrança ativa**: antes dela não há cobrança a avisar, e o teste criado no console da plataforma não tem cartão. A mensagem não diz o valor, porque a loja ainda não guarda se a assinatura é mensal ou anual; o valor está na tela do plano. Os três dias são uma escolha do desenvolvimento: o dono do projeto pode mudar (`TRIAL_NOTICE_DAYS`).

### 6.13 Financeiro

**[DECIDIDO]** (30/11/2026, E10) A tela mostra o dinheiro do negócio sem lançamento próprio: tudo vem de pagamentos, compras e despesas já registrados. Só quem vê o Financeiro a acessa (seção 6.1). Valores na moeda base; o mês segue o horário de Brasília.

| Número | Definição |
|---|---|
| **A receber** | O mesmo indicador da seção 8, aberto por cliente: soma dos saldos dos pedidos confirmados de cada um. Independe do mês. |
| **Recebido de pedidos** | O indicador **Recebido** da seção 8. |
| **Retido de cancelados** | Pagamentos líquidos de estornos, no mês, de pedidos cancelados (o valor mantido, ou o que entrou e saiu em meses diferentes). |
| **Entradas** | Recebido de pedidos + Retido de cancelados. |
| **Compras** | Σ custo das compras com data no mês, de lista ou avulsas, cada uma convertida pela própria taxa. |
| **Despesas** | Σ despesas com data no mês, gerais e de listas, cada uma convertida pela própria taxa. |
| **Saídas** | Compras + Despesas. |
| **Entradas menos saídas** | Entradas − Saídas. É movimento de dinheiro, e não lucro: uma compra pesa no mês em que foi feita, vendida ou não. |

- **Movimentos do mês:** cada pagamento, estorno, compra e despesa que compõe os totais, do mais recente ao mais antigo. A soma dos movimentos é igual a Entradas menos saídas.
- **Exportação** (19/12/2026): uma planilha (.xlsx) do mês, com as abas Resumo, Movimentos e A receber, e outra só do que há a receber por cliente, com a parte de cada um no total.
- **[ABERTO · recomendação]** A compra avulsa registra unidades que a pessoa já tinha, mas hoje entra nas saídas pela data informada. **Recomendação:** observar no uso real; se distorcer o primeiro mês, perguntar no registro se o dinheiro sai agora.

### 6.14 Pedidos do site

**[DECIDIDO]** (01/12/2026, E13) A loja pode receber na Ordely os pedidos feitos no site dela, sem digitar. Isso não faz da Ordely uma loja virtual (seção 2): é só uma entrada de pedidos.

- **Chave por loja.** Quem cuida da loja (seção 6.1) cria chaves de API em Configurações, cada uma com um nome. A chave aparece **uma única vez**, na criação; a Ordely guarda só uma marca irreversível dela. Cada loja tem até 10 chaves ativas, e revogar vale na hora. A chave só vale enquanto quem a criou continua na loja.
- **O pedido chega como rascunho**, nunca confirmado: o vendedor confere e confirma (seção 6.4). Ele traz o cliente, os itens e o que o site mandou: a origem e o número do pedido no site.
- **Cliente.** Quem tem o mesmo telefone ou e-mail de um cliente da loja é esse cliente; senão, nasce um cliente novo.
- **Itens casados pelo SKU** que a Ordely mostra em cada produto, sem diferenciar maiúsculas de minúsculas. O item de SKU desconhecido ou de produto inativo **não entra no pedido**: fica guardado nele e aparece ao vendedor, com nome, quantidade e preço, enquanto o pedido é rascunho. Se nenhum item for reconhecido, o rascunho chega vazio, para o vendedor saber que o pedido veio.
- **Preços e desconto** vêm do site, em centavos, na moeda da loja (D5). Um desconto maior que o total dos itens reconhecidos **não é aplicado**, e o rascunho avisa.
- **[DECIDIDO] Pedido que já chega pago.** A Ordely **não registra o pagamento sozinha**: um rascunho não recebe pagamento (seção 6.8), e o dinheiro do site não passa por ela. O rascunho mostra o que o site disse ter recebido, o valor e a forma de pagamento, e o vendedor o registra depois de confirmar o pedido, em "Registrar pagamento". O aviso continua à vista até haver um pagamento no pedido.
- **Reenviar não duplica.** O pedido é identificado pela origem e pelo número no site: enviar de novo o mesmo devolve o pedido que já existe, sem criar outro e sem desfazer o que o vendedor editou.
- **Limite** de 60 requisições por minuto, por chave.
- **Documentação** em OpenAPI, gerada dos mesmos esquemas que validam o pedido.
- **Plano.** "Pedidos do site" é recurso do plano Equipe (seção 6.12). O limite por plano entra com a E12; até lá, vale para todas as lojas.
- Os conectores prontos por plataforma (Shopify, WooCommerce, Nuvemshop) ficam para depois, na ordem em que os clientes pedirem.

### 6.15 Link de pagamento

**[DECIDIDO]** (04/12/2026, E11) O vendedor manda um link, o cliente paga com Pix ou cartão e o pedido recebe a baixa sozinho.

- **A conta é da loja.** Só o Proprietário (seção 6.1) conecta onde o dinheiro cai: o **Mercado Pago**, autorizando a Ordely na conta dele, a **InfinitePay**, informando a InfiniteTag (com o checkout integrado ativo no app dela), ou o **Ton** (ver abaixo). O dinheiro vai direto para a loja: a Ordely não guarda, não repassa e não vê dados de cartão. Com mais de uma conectada, o Proprietário escolhe qual vale para os links novos; desconectar uma faz os links dela pararem de aceitar pagamento.
- **Um link por pedido.** Quem registra pagamentos cria o link na ficha do pedido, copia ou envia pelo WhatsApp. Gerar outro troca o anterior, que para de funcionar; desativar vale na hora. O endereço é curto (`/p/` e 12 letras e números sorteados); a Ordely guarda só uma marca irreversível dele para achar o pedido.
- **Quando vale.** Só para pedido **confirmado**, em **reais**, com saldo de pelo menos **R$ 1,00** (o mínimo dos provedores). O link cobra o saldo ou um valor menor escolhido na criação (o sinal), nunca mais que o saldo do momento. Pedido quitado, cancelado ou de volta a rascunho mostra o motivo no lugar do botão.
- **O que o cliente vê.** O nome e o logo da loja, o número do pedido, o primeiro nome do cliente, os itens com o total de cada um, desconto, total, já pago e saldo, com a referência em dólar (seção 6.9). Nunca custo, lucro, observações ou outros pedidos.
- **Ton: link colado, baixa à mão.** (07/12/2026) O Ton não publica API para criar cobrança nem aviso de pagamento. Quem registra pagamentos cria o link no app do Ton, com o valor que a Ordely mostra (saldo ou sinal), e cola no pedido; só endereços `https` do Ton ou do grupo Stone são aceitos. O cliente vê a mesma página `/p/<código>` e o botão leva ao link do Ton. O pedido **não** recebe baixa sozinho: a loja registra o pagamento quando o dinheiro cair. Como o valor foi digitado no Ton, o link para de valer se o saldo ficar menor que ele.
- **A baixa.** O aviso do provedor só vale depois de a Ordely conferir o pagamento no próprio provedor (no Mercado Pago, a consulta com a conta da loja; na InfinitePay, a verificação do pagamento). O pagamento entra com a forma informada (Pix, cartão), a observação "Pago pelo link" e quem criou o link como autor; o aviso repetido não duplica. Um estorno feito no Mercado Pago entra como estorno no pedido. Se o pedido foi cancelado ou o valor não cabe mais no saldo, o pagamento não é aplicado: fica no histórico, num aviso no topo do pedido (valor, provedor e código do pagamento) e num e-mail aos Proprietários, uma vez por pagamento, mesmo que o provedor repita o aviso. Depois de devolver ou acertar com o cliente, quem registra pagamentos marca o aviso como resolvido, e isso também entra no histórico (05/12/2026).
- **Devolver ao cliente.** (06/12/2026) Num pagamento recebido pelo link do Mercado Pago, o botão do pagamento é **Devolver ao cliente**: a Ordely pede o estorno ao Mercado Pago com a conta da loja, o dinheiro volta ao cliente no mesmo meio em que ele pagou e o estorno entra no pedido. Se o Mercado Pago recusar, nada é registrado e a tela mostra o motivo. A mesma folha pergunta se o pedido **continua ou é cancelado** (só pedido confirmado e sem unidade entregue) e, ao cancelar, o que acontece com as unidades já compradas para ele: **voltam ao estoque** como sobra para outros pedidos ou **dão baixa** (perda), com motivo obrigatório. Cancelar um pedido com pagamento pelo link e escolher estornar devolve esses pagamentos pelo Mercado Pago; pagamentos de outras formas continuam só registrados, e o dinheiro o vendedor devolve por conta própria. Pagamento da InfinitePay segue só registrado, porque ela não oferece estorno por API.
- **Plano.** Recurso dos planos pagos (seção 6.12).

---

## 7. Casos de uso principais

| # | Ator | Caso de uso | Resultado esperado |
|---|---|---|---|
| UC1 | Vendedor | Registrar pedido pelo celular, com cliente e produto novos | Pedido confirmado em menos de 30 segundos, demanda pendente criada |
| UC2 | Vendedor | Registrar adiantamento | Saldo do pedido atualizado, status financeiro derivado |
| UC3 | Vendedor | Abrir ciclo de compra | Lista consolidada por produto, com vínculo a pedidos e clientes |
| UC4 | Vendedor | Registrar compras durante a viagem, inclusive parciais | Unidades alocadas automaticamente, pendências visíveis |
| UC5 | Vendedor | Reprioritizar alocação | Unidades movidas entre pedidos, invariantes preservados, auditoria registrada |
| UC6 | Vendedor | Marcar produto indisponível | Lista e pedidos sinalizam a pendência |
| UC7 | Vendedor | Fechar ciclo | Pendências liberadas para o próximo ciclo, custos realizados fixados |
| UC8 | Vendedor | Confirmar entrega, total ou parcial | Unidades entregues, status derivado, histórico com data e usuário |
| UC9 | Vendedor | Receber pagamento final | Pedido "Pago" |
| UC10 | Vendedor | Cancelar pedido com adiantamento | Alocações viram sobras, estorno ou valor mantido com motivo |
| UC11 | Vendedor | Ver o que cada cliente deve e enviar o saldo | Saldo consolidado, texto pronto para o WhatsApp |
| UC12 | Proprietário ou Gerente | Convidar uma pessoa com um perfil | Ela acessa só a organização convidada, e só o que o perfil permite |

---

## 8. Painel — indicadores e definições

O painel serve para responder "o que precisa da minha atenção?". Ele não é uma vitrine de gráficos: cada gráfico responde a uma pergunta definida aqui.

**Lista de atenção** (topo, ordenada por urgência):
- pedidos com previsão de atendimento vencida e ainda não entregues;
- pedidos prontos para entrega;
- pedidos entregues com saldo pendente;
- (02/12/2026) rascunhos aguardando confirmação, entre eles os que chegaram do site (§6.14); quem registra pedidos confirma na própria linha;
- produtos marcados como indisponíveis em ciclos abertos.

**Indicadores**, com o período selecionável (padrão: mês atual). Valores na moeda base; pedidos em rascunho e cancelados nunca entram.

| Indicador | Definição |
|---|---|
| **Vendas** | Σ total dos pedidos confirmados no período (pela data de confirmação). |
| **Recebido** | Σ pagamentos líquidos de estornos registrados no período (pela data do pagamento). |
| **A receber** | Σ saldos de todos os pedidos não cancelados, independentemente de período. |
| **Sem ciclo de compra** | Contagem de pedidos confirmados com demanda pendente que não está em nenhum ciclo aberto. É diferente do status "Aguardando compra", que conta pedidos sem nenhuma unidade alocada. |
| **Prontos para entrega** | Contagem de pedidos com esse status. |
| **Lucro realizado** | Σ lucro realizado dos pedidos entregues no período, menos despesas gerais do período. |
| **Pedidos do mês** | Contagem de pedidos confirmados no período. |
| **Falta comprar** | Unidades de pedidos confirmados ainda sem unidade alocada, independentemente de período. |
| **Vendido e recebido por semana** (gráfico) | Vendas e Recebido do período repartidos em dias 1 a 7, 8 a 14, 15 a 21 e 22 ao fim do mês. As partes somam os totais. |
| **Quem mais deve** | Os cinco clientes com maior soma de saldos em pedidos confirmados pendentes ou parcialmente pagos, independentemente de período, com a data de confirmação do pedido mais antigo em aberto. |
| **Lucro realizado por mês** (gráfico, E10) | Responde "estou ganhando mais ou menos que antes?". O indicador **Lucro realizado** de cada um dos seis meses que terminam no mês selecionado. Pode ser negativo. Só para quem vê lucro. |

**Análise do painel** — **[DECIDIDO]** (30/11/2026, E10) A pedido do dono do projeto, o painel ganha uma visão de negócio, com o desenho de DESIGN §9. O gráfico por semana saiu da tela, no lugar do mensal, e voltou em 05/12/2026, num quadro próprio, quando o painel virou a mesa de análise (DESIGN §9). Só para quem vê o Financeiro; as mesmas regras de moeda, período e exclusão de rascunhos e cancelados.

| Indicador | Pergunta | Definição |
|---|---|---|
| **Ticket médio** | Quanto vale cada venda? | Vendas ÷ Pedidos do mês, descartando a fração de centavo. Zero sem pedidos. |
| **Variação** | Melhorou ou piorou? | Diferença percentual de um indicador para o mês anterior, sobre o valor absoluto do anterior. Não aparece se o anterior é zero. |
| **Vendido e recebido por mês** | Como está a evolução? | Vendas e Recebido de cada um dos seis meses que terminam no selecionado. |
| **Produtos mais vendidos** | O que mais vende? | Os cinco produtos com maior valor vendido no mês, com as unidades. O desconto de cada pedido é repartido entre os itens na proporção dos subtotais, para as partes somarem Vendas. |
| **Vendas por categoria** | De onde vêm as vendas? | O mesmo valor por categoria atual do produto: as cinco maiores, "Sem categoria" quando houver, e "Outras" com o restante. Somam Vendas. |
| **Melhores clientes** | Quem mais compra? | Os cinco clientes com maior Vendas no mês, com o número de pedidos. |
| **A receber por idade** | Há quanto tempo me devem? | A receber repartido pela idade do pedido desde a confirmação: até 7 dias, de 8 a 30 e mais de 30. Independe do mês. As partes somam A receber. |

**[DECIDIDO]** Nenhum outro indicador entra no MVP sem uma definição nestas tabelas ou, no Financeiro, na seção 6.13.

---

## 9. Requisitos não funcionais

| Área | Requisito |
|---|---|
| **Isolamento** | Nenhuma operação acessa dados de outra organização. Coberto por testes automatizados em todas as rotas. |
| **Consistência** | Operações que mexem em quantidades ou valores rodam em transação. Invariantes protegidos por constraints e locks. |
| **Desempenho** | Telas principais com p95 < 300 ms no servidor para organizações com até 10 mil pedidos. Lista de compras de 200 produtos renderiza sem paginação perceptível. |
| **Mobile** | Todas as telas do MVP funcionam em 360 px de largura. Criar pedido e registrar compra são desenhados primeiro para o celular. |
| **Acessibilidade** | WCAG 2.2 AA: contraste, navegação por teclado, foco visível e não encoberto, rótulos, erros ligados ao campo, avisos com tempo ajustável. |
| **Segurança** | Senhas com hash forte, sessões httpOnly, rate limiting em autenticação, validação de toda entrada no servidor. |
| **Auditoria** | Pagamentos, estornos, cancelamentos, alocações, entregas e mudanças de pessoas e da loja são registrados de forma imutável. |
| **Dados** | Backup diário com retenção de 7 dias no mínimo e restauração testada antes do lançamento. |
| **Privacidade** | Dados de clientes finais tratados conforme a LGPD: exportação e exclusão da organização sob solicitação. |
| **Idioma** | pt-BR, com textos centralizados. |

---

## 10. Decisões em aberto — resumo

| # | Decisão | Recomendação | Bloqueia |
|---|---|---|---|
| D1 | Registro do nome e domínio | Verificar INPI e domínio antes do lançamento | Lançamento |
| D2 | Mercado e idioma | **Decidido:** vendedores no Brasil; pt-BR com textos centralizados | — |
| D3 | Rateio de despesas | **Decidido:** proporcional ao custo de aquisição, calculado na consulta | — |
| D4 | Variações de produto | **Decidido:** cada variação é um produto no MVP | — |
| D5 | Venda em várias moedas | Não no MVP | — |
| D6 | Devolução após entrega | Fora do MVP | — |
| D7 | Quem estorna e cancela pedido com pagamento | **Decidido:** quem registra pagamentos, com auditoria (seção 6.1) | — |
| D8 | Estoque inicial | **Decidido:** compra avulsa sem ciclo | — |
| D9 | Detecção de produtos duplicados | **Decidido:** sugestão ao digitar | — |
| D10 | Composição do time e meta comercial | Informar; define ritmo e escopo do lançamento | Roadmap |
| D11 | Planos, preços e limites | **Decidido** (seção 6.12); preços a validar com os primeiros clientes | — |
| D12 | Perfis de acesso | **Decidido** (seção 6.1) | — |

Decisões técnicas em aberto estão em [ARCHITECTURE.md §11](ARCHITECTURE.md#11-decisões-técnicas-em-aberto).
