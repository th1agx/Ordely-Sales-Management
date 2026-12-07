/**
 * Atendimento a pedidos de LGPD (docs/OPERATIONS.md): exporta ou apaga tudo de uma
 * organização. Processo manual assistido, executado por quem opera o serviço.
 *
 *   node scripts/organization-data.mjs export <id-da-organização>   > dados.json
 *   node scripts/organization-data.mjs delete <id-da-organização> "<nome exato>"
 *
 * Usa DATABASE_URL_UNPOOLED ou DATABASE_URL.
 */
import { pathToFileURL } from 'node:url';
import pg from 'pg';

/** Toda tabela comercial tem `organization_id`; a lista é conferida por um teste. */
export const ORGANIZATION_TABLES = [
  'allocations',
  'api_keys',
  'audit_events',
  'currency_rates',
  'customers',
  'cycle_exchanges',
  'cycle_products',
  'deliveries',
  'delivery_items',
  'expenses',
  'invitations',
  'memberships',
  'order_items',
  'orders',
  'organization_email_senders',
  'organization_logos',
  'payment_checkouts',
  'payment_connections',
  'payment_links',
  'payments',
  'product_categories',
  'product_photos',
  'products',
  'purchase_cycles',
  'purchase_lines',
  'subscription_events',
  'subscriptions',
  'write_offs',
];

async function findOrganization(client, id) {
  const { rows } = await client.query('SELECT * FROM organizations WHERE id = $1', [id]);
  if (!rows[0]) throw new Error('Organização não encontrada.');
  return rows[0];
}

export async function exportOrganization(client, id) {
  const organization = await findOrganization(client, id);
  const data = { exportedAt: new Date().toISOString(), organization };
  // Das pessoas, só nome e e-mail: nada de senhas ou sessões.
  data.users = (
    await client.query(
      `SELECT u.id, u.name, u.email FROM users u
       JOIN memberships m ON m.user_id = u.id WHERE m.organization_id = $1`,
      [id],
    )
  ).rows;
  for (const table of ORGANIZATION_TABLES) {
    const { rows } = await client.query(`SELECT * FROM ${table} WHERE organization_id = $1`, [id]);
    // Hashes de convite, chave e link, segredos cifrados e o código do link não são dados do titular.
    data[table] = rows.map(({ token_hash: _hash, key_hash: _key, secret: _secret, token: _token, ...row }) =>
      // A imagem sai em base64, que cabe no arquivo de texto.
      row.data instanceof Buffer ? { ...row, data: row.data.toString('base64') } : row,
    );
  }
  return data;
}

/** Apaga a organização e tudo dela. As contas das pessoas continuam existindo. */
export async function deleteOrganization(client, id, confirmedName) {
  await client.query('BEGIN');
  try {
    const organization = await findOrganization(client, id);
    if (organization.name !== confirmedName) {
      throw new Error('O nome informado não é o da organização. Nada foi apagado.');
    }
    // A auditoria é somente de inserção; a exclusão a pedido do titular é a exceção, e o
    // gatilho volta antes de a transação terminar.
    await client.query('ALTER TABLE audit_events DISABLE TRIGGER audit_events_no_update_or_delete');
    await client.query('DELETE FROM audit_events WHERE organization_id = $1', [id]);
    await client.query('ALTER TABLE audit_events ENABLE TRIGGER audit_events_no_update_or_delete');
    await client.query(
      'UPDATE sessions SET active_organization_id = NULL WHERE active_organization_id = $1',
      [id],
    );
    await client.query('DELETE FROM organizations WHERE id = $1', [id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main([command, id, name]) {
  if (!['export', 'delete'].includes(command) || !id) {
    throw new Error('Uso: export <id> | delete <id> "<nome exato>"');
  }
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  });
  await client.connect();
  try {
    if (command === 'export') {
      process.stdout.write(`${JSON.stringify(await exportOrganization(client, id), null, 2)}\n`);
    } else {
      await deleteOrganization(client, id, name);
      process.stderr.write('Organização apagada.\n');
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
