-- Ton: sem API pública, a loja cola o link criado no app do Ton e dá a baixa à mão.
ALTER TABLE "payment_links" ADD COLUMN "external_url" TEXT;

ALTER TABLE "organizations" DROP CONSTRAINT "organizations_active_payment_provider_check";
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_active_payment_provider_check"
  CHECK ("active_payment_provider" IN ('mercadopago', 'infinitepay', 'ton'));
ALTER TABLE "payment_connections" DROP CONSTRAINT "payment_connections_provider_check";
ALTER TABLE "payment_connections" ADD CONSTRAINT "payment_connections_provider_check"
  CHECK ("provider" IN ('mercadopago', 'infinitepay', 'ton'));
ALTER TABLE "payment_links" DROP CONSTRAINT "payment_links_provider_check";
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_provider_check"
  CHECK ("provider" IN ('mercadopago', 'infinitepay', 'ton'));

-- O endereço colado existe só no Ton, e o valor dele é fixo.
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_external_url_check"
  CHECK (("provider" = 'ton') = ("external_url" IS NOT NULL));
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_ton_amount_check"
  CHECK ("provider" <> 'ton' OR "amount_minor" IS NOT NULL);
