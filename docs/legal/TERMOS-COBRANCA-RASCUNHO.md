# Termos de uso: rascunho da cláusula de assinatura e cobrança

> **Rascunho para revisão jurídica. Não está publicado.** Não entra em [TERMOS.md](TERMOS.md) nem na página `/termos` até que (1) a cobrança do E12 exista de verdade e (2) quem for responsável legal revise o texto. Quando entrar, ele **substitui o item 8 ("Preço")** dos termos atuais, e os dois lugares mudam juntos.
>
> Cada regra abaixo vem de [PRODUCT.md §6.12](../PRODUCT.md). Se uma regra do produto mudar, este texto muda com ela. Pontos marcados com **[ABERTO]** não têm decisão do dono do projeto e **não devem ser inventados pela revisão**: precisam de resposta antes da publicação.

## Texto proposto

**8. Planos, assinatura e cobrança**

8.1. **Planos.** A Ordely é oferecida em planos pagos, com preço mensal por loja, limite de pessoas, limite de pedidos por mês e recursos que variam de um plano para outro. Os valores, os limites e os recursos de cada plano aparecem na tela Configurações, Plano, antes de você contratar. O valor que vale para você é o mostrado no momento da contratação.

8.2. **Teste de 14 dias.** Quem assina pela primeira vez tem 14 dias de teste do plano Profissional. Para começar o teste é preciso cadastrar um cartão. Antes de cadastrá-lo, a tela mostra o valor e a data da primeira cobrança. Se você não cancelar até o fim do teste, a primeira cobrança acontece nessa data. Se cancelar antes, nada é cobrado. Um aviso por e-mail chega antes da cobrança.

8.3. **Cobrança automática.** A assinatura é renovada e cobrada automaticamente no cartão cadastrado, todo mês ou, no plano anual, uma vez por ano. O plano anual custa dez mensalidades, ou seja, dois meses grátis. A cobrança é feita pelo Mercado Pago. O cartão é digitado e guardado no Mercado Pago: a Ordely não recebe nem armazena os dados dele.

8.4. **Troca de plano.** Você pode trocar de plano na tela Configurações, Plano. A troca vale na hora, e o valor do plano novo entra a partir da próxima cobrança. **[ABERTO]** Não há decisão sobre cobrança proporcional (ou crédito) na troca durante o período já pago. Enquanto não houver, o texto acima é o que o produto faz.

8.5. **Cancelamento.** Você pode cancelar quando quiser, na própria tela Configurações, Plano, sem multa e sem fidelidade. Ao cancelar, a loja continua completa até o fim do período já pago. Cancelar durante o teste não gera cobrança.

8.6. **Reembolso.** **[ABERTO]** O dono do projeto ainda não decidiu a política de reembolso (cobrança indevida, cobrança logo após o cancelamento, arrependimento). Este item deve ser escrito pelo responsável legal depois dessa decisão. Deve dizer, no mínimo: em que casos há devolução, em que prazo, e como pedir.

8.7. **Pagamento não efetuado.** Se uma cobrança falhar, você tem 7 dias de tolerância, com a loja funcionando normalmente. Passado esse prazo sem pagamento, a loja passa a **somente leitura**: você continua vendo e exportando todos os seus dados, mas não cria nem altera registros até regularizar o pagamento. **A Ordely não apaga seus dados por falta de pagamento.**

8.8. **Limites do plano.** Ao chegar a 80% do limite de pedidos do mês, a Ordely avisa. Ao ultrapassá-lo, pede a troca de plano; depois de 7 dias acima do limite, deixa de criar pedidos novos até o mês virar ou o plano mudar. Se você trocar para um plano com menos pessoas do que a loja tem, o Proprietário escolhe quem continua.

8.9. **Reajuste de preço.** Qualquer aumento de preço é avisado por e-mail com pelo menos 30 dias de antecedência, e você pode cancelar antes de ele valer.

8.10. **Sem percentual sobre vendas.** A Ordely não cobra percentual sobre o que você vende. As tarifas do provedor de pagamento que você usar nos links de pagamento (Mercado Pago, InfinitePay, Ton) são cobradas por eles, de você, e não pela Ordely.

8.11. **Lojas já em uso antes da cobrança.** Lojas criadas antes do início da cobrança seguem gratuitas até receberem o aviso de pelo menos 30 dias previsto no item 8.9. **[ABERTO]** Falta decidir se essas lojas ganham desconto, período gratuito maior ou nenhuma condição especial.

## Perguntas para o responsável legal

1. **Direito de arrependimento.** A assinatura é contratada pela internet. O prazo de 7 dias do Código de Defesa do Consumidor (art. 49) se aplica ao vendedor, que usa a Ordely para o negócio dele? Se sim, o item 8.6 precisa tratá-lo e o texto do teste de 14 dias deve ser conferido contra ele.
2. **Cobrança automática.** A forma de pedir o consentimento (cartão cadastrado no início do teste, com valor e data à vista) basta? O aviso por e-mail antes da primeira cobrança deve ter antecedência mínima definida no texto?
3. **Quem fatura.** Hoje a cobrança sairia na conta do CPF do dono do projeto (ROADMAP, E12). O texto precisa identificar quem presta o serviço (nome, CPF ou CNPJ, endereço). Muda se houver empresa aberta?
4. **Limite de responsabilidade (item 10 atual).** "Valor pago nos 12 meses anteriores" continua adequado agora que há valor pago? Fica válido perante consumidor?
5. **Foro (item 11 atual).** Está coerente com a resposta da pergunta 1?
6. **Notas fiscais.** O item 1 diz que a Ordely não emite notas dos clientes dela. A Ordely emitirá nota da própria mensalidade? Quando, e de que tipo?
7. **Privacidade.** A política em [PRIVACIDADE.md](PRIVACIDADE.md) precisa citar o Mercado Pago como operador do pagamento da assinatura e os dados que ele recebe.

## O que o texto promete e o que o produto precisa cumprir antes de publicar

Cada frase acima é uma promessa. Antes de publicar, conferir que o produto a cumpre:

| Promessa | Onde é cumprida | Estado |
|---|---|---|
| Valor e data da primeira cobrança na tela antes do cartão | `/configuracoes/plano` | Pronto na interface (E12, 05/12/2026) |
| Aviso por e-mail antes da primeira cobrança | `TrialNoticeService` e `trial-notices.yml` | Construído e testado (09/12/2026), **desligado** até a cobrança existir; depende do domínio remetente do e-mail (T5) para chegar aos clientes |
| Cobrança automática, mensal e anual | Provedor de cobrança (T4) | **Falta construir** |
| Cancelar durante o teste não cobra | `POST /subscription/cancel` e o provedor | **Falta construir** |
| Troca vale na hora e cobra o valor novo na próxima | `POST /subscription/checkout` | **Falta construir** |
| Atrasada: 7 dias de tolerância e depois somente leitura | `packages/domain` e `SubscriptionGuard` | Pronto e testado |
| Exportação continua com a assinatura vencida | `GET /organizations/current/export` | Pronto e testado |
| Dados nunca apagados por falta de pagamento | Nenhuma rotina de exclusão por vencimento | Pronto (não existe rotina) |
| Aviso a 80% do limite de pedidos e bloqueio após 7 dias | `PlansService.assertCanConfirmOrder` | Pronto e testado |
| Aviso de aumento com 30 dias | Não existe | **Falta construir** (processo, não código) |
