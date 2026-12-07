-- Dados do console da plataforma. Só acrescenta: a versão anterior do código ignora tudo isto.
ALTER TABLE "users" ADD COLUMN "last_seen_at" TIMESTAMPTZ;

-- Um registro por pessoa por dia de uso (dia de São Paulo). Some junto com a conta.
CREATE TABLE "user_activity_days" (
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "user_activity_days_pkey" PRIMARY KEY ("user_id", "day"),
    CONSTRAINT "user_activity_days_user_id_fkey" FOREIGN KEY ("user_id")
      REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "user_activity_days_day_idx" ON "user_activity_days"("day");

CREATE TABLE "subscription_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "from_plan" TEXT,
    "from_status" TEXT,
    "to_plan" TEXT NOT NULL,
    "to_status" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_events_organization_id_fkey" FOREIGN KEY ("organization_id")
      REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "subscription_events_organization_id_occurred_at_idx"
  ON "subscription_events"("organization_id", "occurred_at");

-- No banco, para nenhum caminho que mude a assinatura ficar sem histórico.
CREATE FUNCTION record_subscription_event() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO subscription_events (organization_id, to_plan, to_status)
    VALUES (NEW.organization_id, NEW.plan, NEW.status);
  ELSIF OLD.plan IS DISTINCT FROM NEW.plan OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO subscription_events (organization_id, from_plan, from_status, to_plan, to_status)
    VALUES (NEW.organization_id, OLD.plan, OLD.status, NEW.plan, NEW.status);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER subscriptions_record_event
  AFTER INSERT OR UPDATE ON "subscriptions"
  FOR EACH ROW EXECUTE FUNCTION record_subscription_event();

-- Requisições somadas por hora e rota. Sem pessoa, loja, IP, corpo ou endereço com identificador.
CREATE TABLE "api_metrics" (
    "hour" TIMESTAMPTZ NOT NULL,
    "method" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "status_class" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,
    "total_ms" BIGINT NOT NULL,
    "under_100" INTEGER NOT NULL,
    "under_300" INTEGER NOT NULL,
    "under_1000" INTEGER NOT NULL,
    "under_3000" INTEGER NOT NULL,

    CONSTRAINT "api_metrics_pkey" PRIMARY KEY ("hour", "method", "route", "status_class")
);

-- Livro-caixa da própria Ordely: o que entrou e o que saiu, lançado por quem administra.
CREATE TABLE "platform_entries" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "occurred_on" DATE NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "platform_entries_kind_check" CHECK ("kind" IN ('income', 'cost')),
    CONSTRAINT "platform_entries_amount_check" CHECK ("amount_minor" > 0)
);
CREATE INDEX "platform_entries_occurred_on_idx" ON "platform_entries"("occurred_on");
