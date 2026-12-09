/**
 * Povoa a loja de demonstração com clientes, produtos e pedidos em vários estados, pela
 * própria API (sem SQL nas tabelas de negócio). Serve para testar as telas à mão.
 *
 *   pnpm demo:seed                     # entra com DEMO_EMAIL e DEMO_PASSWORD e povoa a loja
 *   pnpm demo:seed -- --create-account # cria antes a conta e a loja, se ainda não existirem
 *
 * Travas, porque um engano aqui apaga ou suja dados de verdade:
 *  - só fala com a API em localhost (a loja de produção nunca é alvo);
 *  - só escreve na loja chamada "Loja de demonstração" da conta DEMO_EMAIL;
 *  - se a loja já tem clientes, produtos ou pedidos, não faz nada (não duplica).
 * O banco embutido do `db:start` não separa bancos pelo nome: este script nunca apaga nada.
 *
 * Variáveis: DEMO_EMAIL, DEMO_PASSWORD (obrigatórias), DEMO_API_URL (padrão
 * http://localhost:3001) e DATABASE_URL (só com --create-account, para confirmar o e-mail).
 */
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const DEMO_STORE_NAME = 'Loja de demonstração';

/** Só endereços de máquina local: a demonstração nunca roda contra um servidor de verdade. */
export function assertLocalApi(rawUrl) {
  const url = new URL(rawUrl);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error(
      `Recusado: ${url.hostname} não é uma máquina local. A demonstração só roda em localhost.`,
    );
  }
  return url.origin;
}

const reais = (value) => String(Math.round(value * 100));
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const moment = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString();

const CUSTOMERS = [
  { name: 'Marina Albuquerque', whatsapp: '11987654301', email: 'marina.albuquerque@exemplo.test' },
  { name: 'Carolina Teixeira', whatsapp: '11987654302' },
  { name: 'Renata Figueiredo', whatsapp: '21987654303', email: 'renata.f@exemplo.test' },
  { name: 'Patrícia Moraes', whatsapp: '31987654304' },
  { name: 'Juliana Cardoso', whatsapp: '41987654305', email: 'ju.cardoso@exemplo.test' },
  { name: 'Fernanda Lacerda', whatsapp: '11987654306' },
  { name: 'Beatriz Nogueira', whatsapp: '85987654307' },
  { name: 'Camila Duarte', whatsapp: '51987654308', email: 'camila.duarte@exemplo.test' },
];

const CATEGORIES = ['Perfumes', 'Maquiagem', 'Cuidados com a pele', 'Acessórios'];

/** `cost` e `price` em reais; o custo é o estimado, o preço é o sugerido de venda. */
const PRODUCTS = [
  { name: 'Perfume Floral 50 ml', brand: 'Maison Aurora', category: 0, cost: 120, price: 219.9 },
  {
    name: 'Perfume Amadeirado 100 ml',
    brand: 'Maison Aurora',
    category: 0,
    cost: 180,
    price: 329.9,
  },
  { name: 'Batom Matte Rubi', brand: 'Velluto', category: 1, cost: 22, price: 49.9 },
  { name: 'Paleta de Sombras Nude', brand: 'Velluto', category: 1, cost: 58, price: 119.9 },
  { name: 'Base Líquida Tom 40', brand: 'Velluto', category: 1, cost: 45, price: 94.9 },
  { name: 'Sérum de Vitamina C 30 ml', brand: 'Dermia', category: 2, cost: 65, price: 139.9 },
  { name: 'Hidratante Facial 50 g', brand: 'Dermia', category: 2, cost: 38, price: 79.9 },
  { name: 'Protetor Solar FPS 60', brand: 'Dermia', category: 2, cost: 32, price: 69.9 },
  { name: 'Kit de Pincéis com 8', brand: 'Atelier', category: 3, cost: 42, price: 89.9 },
  { name: 'Necessaire Acolchoada', brand: 'Atelier', category: 3, cost: 24, price: 54.9 },
];

/** `appOrigin` é o endereço do app: a API só aceita escritas vindas dele (OriginGuard). */
function createClient(base, appOrigin) {
  let cookie = '';
  async function call(method, path, body) {
    const headers = { origin: appOrigin };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (method !== 'GET') headers['idempotency-key'] = randomUUID();
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* resposta sem corpo */
    }
    return { status: response.status, json, response, text };
  }
  /** Falha com o corpo da resposta, que diz qual regra barrou. */
  async function must(method, path, body, ok = [200, 201, 204]) {
    const result = await call(method, path, body);
    if (!ok.includes(result.status)) {
      throw new Error(`${method} ${path} -> ${result.status} ${result.text.slice(0, 300)}`);
    }
    return result.json;
  }
  return {
    call,
    must,
    setCookie(headers) {
      cookie = headers
        .getSetCookie()
        .map((entry) => entry.split(';')[0])
        .join('; ');
    },
    hasCookie: () => Boolean(cookie),
  };
}

async function createAccount(client, email, password) {
  const signUp = await client.call('POST', '/api/v1/auth/sign-up/email', {
    name: 'Apresentação',
    email,
    password,
    callbackURL: '/',
  });
  if (signUp.status !== 200) {
    throw new Error(`Cadastro recusado (${signUp.status}): ${signUp.text.slice(0, 200)}`);
  }
  if (!process.env.DATABASE_URL) throw new Error('--create-account precisa de DATABASE_URL.');
  const { default: pg } = await import('pg');
  const database = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await database.connect();
  try {
    await database.query('UPDATE users SET email_verified = true WHERE email = $1', [email]);
  } finally {
    await database.end();
  }
}

async function signIn(client, email, password) {
  const result = await client.call('POST', '/api/v1/auth/sign-in/email', { email, password });
  if (result.status === 429) {
    throw new Error('Limite de tentativas de login (429). Espere alguns minutos.');
  }
  if (result.status !== 200) return false;
  client.setCookie(result.response.headers);
  return client.hasCookie();
}

async function pickStore(client, createIfMissing) {
  let me = await client.must('GET', '/api/v1/me');
  let store = me.organizations.find((entry) => entry.name === DEMO_STORE_NAME);
  if (!store && createIfMissing) {
    await client.must('POST', '/api/v1/organizations', {
      name: DEMO_STORE_NAME,
      baseCurrency: 'BRL',
    });
    me = await client.must('GET', '/api/v1/me');
    store = me.organizations.find((entry) => entry.name === DEMO_STORE_NAME);
  }
  if (!store) {
    throw new Error(
      `A conta não tem a loja "${DEMO_STORE_NAME}". Use --create-account ou crie a loja no app.`,
    );
  }
  if (me.activeOrganizationId !== store.id) {
    await client.must('POST', '/api/v1/session/organization', { organizationId: store.id });
  }
  return store;
}

async function assertEmptyStore(client) {
  for (const path of ['customers', 'products', 'orders']) {
    const page = await client.must('GET', `/api/v1/${path}?limit=1`);
    if ((page.total ?? page.items?.length ?? 0) > 0) {
      throw new Error(
        `A loja já tem ${path === 'customers' ? 'clientes' : path === 'products' ? 'produtos' : 'pedidos'}. Nada foi gravado, para não duplicar.`,
      );
    }
  }
}

export async function seedDemo(client, log = console.log) {
  const categoryIds = [];
  for (const name of CATEGORIES) {
    categoryIds.push((await client.must('POST', '/api/v1/categories', { name })).id);
  }
  const products = [];
  for (const product of PRODUCTS) {
    const created = await client.must('POST', '/api/v1/products', {
      name: product.name,
      brand: product.brand,
      categoryId: categoryIds[product.category],
      estimatedCost: { amountMinor: reais(product.cost), currency: 'BRL' },
      suggestedPriceMinor: reais(product.price),
    });
    products.push({ ...created, price: product.price, cost: product.cost });
  }
  const customers = [];
  for (const customer of CUSTOMERS) {
    customers.push(await client.must('POST', '/api/v1/customers', customer));
  }
  log(
    `${categoryIds.length} categorias, ${products.length} produtos, ${customers.length} clientes.`,
  );

  const item = (index, quantity) => ({
    productId: products[index].id,
    quantity,
    unitPriceMinor: reais(products[index].price),
  });
  const order = (customerIndex, items, extra = {}) =>
    client.must('POST', '/api/v1/orders', {
      customerId: customers[customerIndex].id,
      items,
      expectedDate: day(7),
      ...extra,
    });
  const pay = (created, minor, method) =>
    client.must('POST', `/api/v1/orders/${created.id}/payments`, {
      amountMinor: String(minor),
      method,
      paidAt: moment(-1),
    });
  const total = (created) => BigInt(created.totalMinor);

  // Rascunhos: ainda não viraram pedido.
  await order(0, [item(2, 2), item(8, 1)], { draft: true });
  await order(7, [item(5, 1)], { draft: true });

  // Pedidos da lista de compras: o primeiro lote entra nela.
  const paidPix = await order(0, [item(0, 1), item(2, 2)]);
  const paidCard = await order(1, [item(3, 1), item(6, 2)]);
  const toReceive = await order(2, [item(5, 1), item(7, 2)]);
  const ready = await order(3, [item(1, 1)]);
  // Fica aguardando: a lista não compra a base nem as necessaires.
  await order(4, [item(4, 1), item(9, 3)]);
  const toCancel = await order(6, [item(8, 2)]);

  const cycle = await client.must('POST', '/api/v1/purchase-cycles', {
    name: 'Compra da semana',
    startsOn: day(-2),
  });
  // Compra tudo, menos a base (índice 4) e as necessaires (9): o pedido de Juliana fica aguardando.
  const bought = [0, 1, 2, 3, 5, 6, 7, 8].map((index) => {
    const needed = cycle.rows.find((row) => row.productId === products[index].id)?.needed ?? 1;
    return {
      productId: products[index].id,
      quantity: needed,
      unitCost: { amountMinor: reais(products[index].cost), currency: 'BRL' },
      purchasedAt: moment(-1),
    };
  });
  await client.must('POST', `/api/v1/purchase-cycles/${cycle.id}/purchases/batch`, {
    purchases: bought,
  });

  // Entregues: um pago em Pix, um pago no cartão e um com saldo a receber.
  for (const target of [paidPix, paidCard, toReceive]) {
    await client.must('POST', `/api/v1/orders/${target.id}/deliveries`, {});
  }
  await pay(paidPix, total(paidPix), 'pix');
  await pay(paidCard, total(paidCard), 'card');
  await pay(toReceive, total(toReceive) / 2n, 'pix');
  // Pronto para entrega, com sinal pago.
  await pay(ready, total(ready) / 4n, 'cash');
  // Cancelado antes de qualquer pagamento: devolve a unidade comprada ao estoque.
  await client.must('POST', `/api/v1/orders/${toCancel.id}/cancel`, {
    reason: 'Cliente desistiu da compra',
  });

  // Pedidos novos, depois da lista: demanda livre, sem compra.
  await order(5, [item(0, 1), item(7, 1)]);
  await order(1, [item(2, 3), item(4, 1)]);
  await order(3, [item(6, 2)]);

  // Uma despesa geral e uma da lista, para o resultado do período não ficar vazio.
  await client.must('POST', '/api/v1/expenses', {
    cycleId: cycle.id,
    description: 'Frete da compra da semana',
    amount: { amountMinor: reais(35), currency: 'BRL' },
    incurredOn: day(-1),
  });
  await client.must('POST', '/api/v1/expenses', {
    description: 'Embalagens e sacolas',
    amount: { amountMinor: reais(48.5), currency: 'BRL' },
    incurredOn: day(-3),
  });

  log(
    'Pedidos: 2 rascunhos, 3 entregues (2 pagos, 1 com saldo), 1 pronto com sinal, 1 aguardando compra, 1 cancelado, 3 novos sem compra.',
  );
}

/** Verdadeiro depois da primeira gravação: só então um erro deixa dados parciais. */
let writing = false;

async function main() {
  const email = process.env.DEMO_EMAIL;
  const password = process.env.DEMO_PASSWORD;
  if (!email || !password) throw new Error('Defina DEMO_EMAIL e DEMO_PASSWORD no .env.');
  const base = assertLocalApi(process.env.DEMO_API_URL ?? 'http://localhost:3001');
  const createAccountFlag = process.argv.includes('--create-account');
  const client = createClient(base, new URL(process.env.APP_URL ?? 'http://localhost:3000').origin);

  let signedIn = await signIn(client, email, password);
  if (!signedIn && createAccountFlag) {
    await createAccount(client, email, password);
    signedIn = await signIn(client, email, password);
  }
  if (!signedIn) {
    throw new Error(
      'Login recusado. Confira DEMO_EMAIL, DEMO_PASSWORD e APP_URL, ou use --create-account.',
    );
  }

  const store = await pickStore(client, createAccountFlag);
  console.log(`Loja: ${store.name} (${store.id})`);
  await assertEmptyStore(client);
  writing = true;
  await seedDemo(client);
  console.log(`Pronto. Entre em ${process.env.APP_URL ?? 'http://localhost:3000'} com ${email}.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Erro: ${error.message}`);
    if (writing) {
      console.error(
        'Parou no meio: a loja ficou com dados parciais. Apague-a com scripts/organization-data.mjs delete e rode de novo.',
      );
    }
    process.exitCode = 1;
  });
}
