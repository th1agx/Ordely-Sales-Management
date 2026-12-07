-- Taxa cobrada do cliente por cima dos itens, decidida em cada pedido (PRODUCT §6.4).
ALTER TABLE "orders" ADD COLUMN "fee_minor" BIGINT NOT NULL DEFAULT 0;

ALTER TABLE "orders" DROP CONSTRAINT "orders_totals";
ALTER TABLE "orders" ADD CONSTRAINT "orders_totals" CHECK (
  "subtotal_minor" >= 0 AND "discount_minor" >= 0 AND "fee_minor" >= 0 AND "total_minor" >= 0
  AND "total_minor" = "subtotal_minor" - "discount_minor" + "fee_minor");
