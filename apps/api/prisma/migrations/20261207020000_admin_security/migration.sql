-- Segurança da administração da plataforma. Só acrescenta: compatível com a versão anterior do
-- código, que ignora a coluna e a tabela.
ALTER TABLE "sessions" ADD COLUMN "mfa_verified_at" TIMESTAMPTZ;

CREATE TABLE "admin_access_log" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target_organization_id" UUID,
    "data" JSONB,
    "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_access_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "admin_access_log_occurred_at_idx" ON "admin_access_log"("occurred_at");

CREATE FUNCTION admin_access_log_is_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_access_log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER admin_access_log_no_update_or_delete
  BEFORE UPDATE OR DELETE ON "admin_access_log"
  FOR EACH ROW EXECUTE FUNCTION admin_access_log_is_immutable();
