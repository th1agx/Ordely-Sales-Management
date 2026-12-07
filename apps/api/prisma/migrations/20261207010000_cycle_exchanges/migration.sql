-- Troca de câmbio registrada na lista de compras (PRODUCT §6.9).
CREATE TABLE "cycle_exchanges" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "purchase_cycle_id" UUID NOT NULL,
    "paid_minor" BIGINT NOT NULL,
    "usd_minor" BIGINT NOT NULL,
    "exchanged_on" DATE NOT NULL,
    "recorded_by_id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cycle_exchanges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cycle_exchanges_amounts" CHECK ("paid_minor" > 0 AND "usd_minor" > 0)
);

CREATE UNIQUE INDEX "cycle_exchanges_organization_id_id_key" ON "cycle_exchanges"("organization_id", "id");
CREATE UNIQUE INDEX "cycle_exchanges_organization_id_idempotency_key_key" ON "cycle_exchanges"("organization_id", "idempotency_key");
CREATE INDEX "cycle_exchanges_organization_id_purchase_cycle_id_idx" ON "cycle_exchanges"("organization_id", "purchase_cycle_id");

ALTER TABLE "cycle_exchanges" ADD CONSTRAINT "cycle_exchanges_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cycle_exchanges" ADD CONSTRAINT "cycle_exchanges_organization_id_purchase_cycle_id_fkey" FOREIGN KEY ("organization_id", "purchase_cycle_id") REFERENCES "purchase_cycles"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "purchase_lines" ADD COLUMN "informed_rate" DECIMAL(20,10);
ALTER TABLE "expenses" ADD COLUMN "informed_rate" DECIMAL(20,10);
