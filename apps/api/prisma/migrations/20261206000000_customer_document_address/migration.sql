-- Documento (CPF ou CNPJ) e endereço em partes no cadastro do cliente. Só acrescenta: a versão
-- anterior do código ignora as colunas, e clientes antigos ficam com a linha de endereço que já
-- tinham. O documento é único na loja; os vazios não entram na regra.
ALTER TABLE "customers"
  ADD COLUMN "document" TEXT,
  ADD COLUMN "postal_code" TEXT,
  ADD COLUMN "street" TEXT,
  ADD COLUMN "street_number" TEXT,
  ADD COLUMN "complement" TEXT,
  ADD COLUMN "district" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "state" TEXT;

CREATE UNIQUE INDEX "customers_organization_id_document_key" ON "customers"("organization_id", "document");
