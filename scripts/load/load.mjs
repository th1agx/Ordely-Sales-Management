#!/usr/bin/env node
/**
 * Teste de carga da Ordely (ROADMAP E14; docs/OPERATIONS.md, "Teste de carga").
 *
 *   node scripts/load/load.mjs seed --yes [--customers 200] [--products 200] [--orders 2000]
 *   node scripts/load/load.mjs run  --yes [--vus 20] [--duration 60] [--ramp 10] [--writes]
 *
 * Sem dependências: usa o `fetch` do Node 22 ou mais novo. Configuração por variáveis de ambiente:
 *
 *   LOAD_BASE_URL          endereço do site, sem barra no fim (obrigatório)
 *   LOAD_EMAIL             e-mail de uma conta de teste, já confirmada e sem segundo fator
 *   LOAD_PASSWORD          senha dessa conta
 *   LOAD_ORGANIZATION_ID   loja de teste (obrigatório se a conta tem mais de uma)
 *   LOAD_PAYMENT_LINK_TOKEN  opcional: token de um link de pagamento, para medir a página pública
 *
 * ATENÇÃO: `seed` e `run --writes` GRAVAM dados na loja. Use uma loja só para isso, nunca a de um
 * cliente. Não há como apagar pedidos pela API: a loja de teste é descartada inteira depois.
 * Sem `--yes`, o roteiro só mostra o alvo e para.
 */
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const USAGE = 'Uso: node scripts/load/load.mjs <seed|run> --yes [opções]. Veja o topo do arquivo.';
const { positionals, values: options } = parseArgs({
  allowPositionals: true,
  options: {
    yes: { type: 'boolean', default: false },
    writes: { type: 'boolean', default: false },
    vus: { type: 'string', default: '20' },
    duration: { type: 'string', default: '60' },
    ramp: { type: 'string', default: '10' },
    'p95-ms': { type: 'string', default: '800' },
    'max-error-percent': { type: 'string', default: '1' },
    customers: { type: 'string', default: '200' },
    products: { type: 'string', default: '200' },
    orders: { type: 'string', default: '2000' },
    concurrency: { type: 'string', default: '10' },
  },
});

const fail = (message) => {
  console.error(`Erro: ${message}`);
  process.exit(2);
};
const integer = (name) => {
  const value = Number(options[name]);
  if (!Number.isInteger(value) || value < 1) fail(`--${name} precisa ser um inteiro positivo.`);
  return value;
};

const command = positionals[0];
if (command !== 'seed' && command !== 'run') fail(USAGE);

const rawBase = process.env.LOAD_BASE_URL;
if (!rawBase) fail('Defina LOAD_BASE_URL (por exemplo https://ordely-app.vercel.app).');
const base = new URL(rawBase).origin;
const email = process.env.LOAD_EMAIL;
const password = process.env.LOAD_PASSWORD;
if (!email || !password) fail('Defina LOAD_EMAIL e LOAD_PASSWORD (uma conta só para o teste).');

const writes = command === 'seed' || options.writes;
console.log(`Alvo: ${base}`);
console.log(`Conta: ${email}`);
console.log(
  writes
    ? 'Este comando GRAVA pedidos, clientes e produtos na loja de teste.'
    : 'Este comando só lê.',
);
if (!options.yes) {
  console.log('Nada foi feito. Confirme o alvo acima e repita o comando com --yes.');
  process.exit(0);
}

/* ---------------------------------- HTTP ---------------------------------- */

let cookie = '';

async function call(method, path, { body, auth = true } = {}) {
  const headers = { origin: base };
  if (auth) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET') headers['idempotency-key'] = randomUUID();
  const started = performance.now();
  try {
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    return {
      status: response.status,
      ms: performance.now() - started,
      cookies: response.headers.getSetCookie(),
      json: () => {
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      },
    };
  } catch (error) {
    // Rede ou tempo esgotado: conta como erro, com status 0.
    return { status: 0, ms: performance.now() - started, cookies: [], json: () => null, error };
  }
}

async function signIn() {
  const response = await call('POST', '/api/v1/auth/sign-in/email', {
    auth: false,
    body: { email, password },
  });
  if (response.status === 429) {
    fail(
      'O limite de tentativas de login barrou (429). Espere alguns minutos: o script entra uma vez por execução.',
    );
  }
  if (response.status !== 200) {
    fail(
      `Login recusado (${response.status}). A conta precisa estar confirmada e sem segundo fator.`,
    );
  }
  cookie = response.cookies.map((entry) => entry.split(';')[0]).join('; ');
  if (!cookie) fail('O login não devolveu cookie de sessão.');

  const organizationId = process.env.LOAD_ORGANIZATION_ID;
  if (organizationId) {
    const switched = await call('POST', '/api/v1/session/organization', {
      body: { organizationId },
    });
    if (switched.status !== 204) fail(`Não consegui entrar na loja (${switched.status}).`);
  }
  const probe = await call('GET', '/api/v1/subscription');
  if (probe.status !== 200) {
    fail(
      `A sessão não tem loja ativa (${probe.status}). Defina LOAD_ORGANIZATION_ID com a loja de teste.`,
    );
  }
}

/* ---------------------------------- dados ---------------------------------- */

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

async function ids(path) {
  const response = await call('GET', path);
  const body = response.json();
  const rows = Array.isArray(body) ? body : (body?.items ?? body?.data ?? []);
  return rows.map((row) => row.id).filter(Boolean);
}

function orderBody(customerId, productIds) {
  return {
    customerId,
    items: Array.from({ length: between(1, 4) }, () => ({
      productId: pick(productIds),
      quantity: between(1, 3),
      unitPriceMinor: String(between(1_000, 20_000)),
    })),
    notes: '[carga]',
    draft: false,
  };
}

/** Cria algo e, se a API recusar, mostra o motivo uma vez por etapa. */
const reported = new Set();
async function create(label, path, body) {
  const response = await call('POST', path, { body });
  if (response.status !== 201 && !reported.has(label)) {
    reported.add(label);
    const detail = JSON.stringify(response.json()?.errors ?? response.json()?.message ?? '');
    console.error(`  ${label}: a API respondeu ${response.status} ${detail.slice(0, 300)}`);
  }
  return response.status === 201;
}

/** Executa `total` tarefas com no máximo `concurrency` ao mesmo tempo. */
async function parallel(total, concurrency, task, label) {
  let next = 0;
  let done = 0;
  let failed = 0;
  const step = Math.max(1, Math.floor(total / 10));
  await Promise.all(
    Array.from({ length: Math.min(concurrency, total) }, async () => {
      while (next < total) {
        const index = next++;
        const ok = await task(index);
        if (!ok) failed += 1;
        done += 1;
        if (done % step === 0 || done === total) console.log(`  ${label}: ${done}/${total}`);
      }
    }),
  );
  return failed;
}

async function seed() {
  const customers = integer('customers');
  const products = integer('products');
  const orders = integer('orders');
  const concurrency = integer('concurrency');

  let failed = await parallel(
    customers,
    concurrency,
    (index) => create('clientes', '/api/v1/customers', { name: `[carga] Cliente ${index + 1}` }),
    'clientes',
  );
  failed += await parallel(
    products,
    concurrency,
    (index) =>
      create('produtos', '/api/v1/products', {
        name: `[carga] Produto ${index + 1}`,
        suggestedPriceMinor: String(between(1_000, 20_000)),
      }),
    'produtos',
  );

  const customerIds = await ids('/api/v1/customers?limit=100');
  const productIds = await ids('/api/v1/products?limit=100');
  if (customerIds.length === 0 || productIds.length === 0) {
    fail('A loja não devolveu clientes ou produtos para montar os pedidos.');
  }
  failed += await parallel(
    orders,
    concurrency,
    () => create('pedidos', '/api/v1/orders', orderBody(pick(customerIds), productIds)),
    'pedidos',
  );
  console.log(failed === 0 ? 'Dados criados.' : `Terminou com ${failed} falha(s) ao criar dados.`);
  process.exit(failed === 0 ? 0 : 1);
}

/* ---------------------------------- carga ---------------------------------- */

const percentile = (sorted, share) =>
  sorted.length === 0
    ? 0
    : sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)];

async function run() {
  const vus = integer('vus');
  const duration = integer('duration');
  const ramp = Math.min(Number(options.ramp) || 0, duration);
  const p95Limit = Number(options['p95-ms']);
  const errorLimit = Number(options['max-error-percent']);

  const customerIds = await ids('/api/v1/customers?limit=100');
  const productIds = await ids('/api/v1/products?limit=100');
  const link = process.env.LOAD_PAYMENT_LINK_TOKEN;

  // [nome, peso, função]. O peso é a chance relativa de uma pessoa abrir aquela tela.
  const scenarios = [
    ['GET /orders', 5, () => call('GET', '/api/v1/orders')],
    ['GET /orders/overview', 3, () => call('GET', '/api/v1/orders/overview')],
    ['GET /customers', 3, () => call('GET', '/api/v1/customers')],
    ['GET /products', 3, () => call('GET', '/api/v1/products')],
    ['GET /dashboard', 4, () => call('GET', '/api/v1/dashboard')],
    ['GET /dashboard/insights', 2, () => call('GET', '/api/v1/dashboard/insights')],
    ['GET /finance', 2, () => call('GET', '/api/v1/finance')],
    ['GET /purchase-cycles', 2, () => call('GET', '/api/v1/purchase-cycles')],
    ['GET /leftovers', 2, () => call('GET', '/api/v1/leftovers')],
    ['GET /subscription', 1, () => call('GET', '/api/v1/subscription')],
    ['GET /me', 1, () => call('GET', '/api/v1/me')],
    ['GET /health (sem login)', 1, () => call('GET', '/api/v1/health', { auth: false })],
  ];
  if (link) {
    scenarios.push([
      'GET /public/payment-links/:token (sem login)',
      2,
      () => call('GET', `/api/v1/public/payment-links/${link}`, { auth: false }),
    ]);
  }
  if (options.writes) {
    if (customerIds.length === 0 || productIds.length === 0) {
      fail('Para --writes a loja precisa de clientes e produtos. Rode o `seed` antes.');
    }
    scenarios.push([
      'POST /orders',
      2,
      () => call('POST', '/api/v1/orders', { body: orderBody(pick(customerIds), productIds) }),
    ]);
  }
  const totalWeight = scenarios.reduce((sum, [, weight]) => sum + weight, 0);
  const choose = () => {
    let roll = Math.random() * totalWeight;
    for (const scenario of scenarios) {
      roll -= scenario[1];
      if (roll < 0) return scenario;
    }
    return scenarios[0];
  };

  const stats = new Map(scenarios.map(([name]) => [name, { ms: [], codes: new Map() }]));
  const startedAt = Date.now();
  const deadline = startedAt + duration * 1000;
  console.log(
    `Carga: ${vus} pessoas, ${duration} s (subida de ${ramp} s)${options.writes ? ', com escrita' : ''}.`,
  );

  await Promise.all(
    Array.from({ length: vus }, async (_, index) => {
      // Cada pessoa entra um pouco depois da anterior, até completar a subida.
      await new Promise((resolve) => setTimeout(resolve, ((index / vus) * ramp * 1000) | 0));
      while (Date.now() < deadline) {
        const [name, , action] = choose();
        const response = await action();
        const entry = stats.get(name);
        entry.ms.push(response.ms);
        entry.codes.set(response.status, (entry.codes.get(response.status) ?? 0) + 1);
        // Uma pausa curta, como a de quem lê a tela antes de clicar de novo.
        await new Promise((resolve) => setTimeout(resolve, between(100, 500)));
      }
    }),
  );
  const seconds = (Date.now() - startedAt) / 1000;

  let requests = 0;
  let errors = 0;
  let limited = 0;
  const slow = [];
  console.log('\nCenário                                       req    p50    p95    p99  códigos');
  for (const [name, entry] of stats) {
    if (entry.ms.length === 0) continue;
    const sorted = [...entry.ms].sort((a, b) => a - b);
    const p95 = percentile(sorted, 0.95);
    const codes = [...entry.codes].map(([code, count]) => `${code}×${count}`).join(' ');
    for (const [code, count] of entry.codes) {
      requests += count;
      if (code === 0 || code >= 500) errors += count;
      if (code === 429) limited += count;
    }
    if (p95 > p95Limit) slow.push(`${name} (p95 ${p95.toFixed(0)} ms)`);
    console.log(
      `${name.padEnd(42)} ${String(sorted.length).padStart(6)} ${percentile(sorted, 0.5)
        .toFixed(0)
        .padStart(6)} ${p95.toFixed(0).padStart(6)} ${percentile(sorted, 0.99)
        .toFixed(0)
        .padStart(6)}  ${codes}`,
    );
  }

  const errorPercent = requests === 0 ? 0 : (errors / requests) * 100;
  console.log(
    `\nTotal: ${requests} requisições em ${seconds.toFixed(0)} s (${(requests / seconds).toFixed(1)} por segundo).`,
  );
  console.log(
    `Erros (rede ou 5xx): ${errors} (${errorPercent.toFixed(2)}%). Limitadas (429): ${limited}.`,
  );
  console.log('Tempos medidos de fora: incluem a rede entre quem roda o teste e o servidor.');

  const problems = [];
  if (errorPercent > errorLimit) problems.push(`erros acima de ${errorLimit}%`);
  if (slow.length > 0) problems.push(`p95 acima de ${p95Limit} ms em: ${slow.join('; ')}`);
  if (problems.length > 0) {
    console.error(`\nREPROVADO: ${problems.join('. ')}.`);
    process.exit(1);
  }
  console.log('\nAPROVADO.');
}

await signIn();
await (command === 'seed' ? seed() : run());
