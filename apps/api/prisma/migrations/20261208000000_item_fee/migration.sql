-- Taxa por produto: o valor por unidade. O total fica em orders.fee_minor, como antes.
ALTER TABLE "order_items" ADD COLUMN "unit_fee_minor" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_unit_fee_minor_check" CHECK ("unit_fee_minor" >= 0);
