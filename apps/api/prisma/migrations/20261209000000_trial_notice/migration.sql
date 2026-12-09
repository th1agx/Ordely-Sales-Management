-- O fim do teste para o qual o aviso de primeira cobrança já foi enviado (PRODUCT 6.12).
ALTER TABLE "subscriptions" ADD COLUMN "trial_notice_for" TIMESTAMPTZ;
