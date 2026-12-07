-- Planos e prazos ajustados no console. Uma linha só; sem ela, valem os valores do código.
CREATE TABLE "plan_settings" (
  "id" INTEGER NOT NULL DEFAULT 1 CHECK ("id" = 1),
  "catalog" JSONB NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by_user_id" UUID,
  CONSTRAINT "plan_settings_pkey" PRIMARY KEY ("id")
);
