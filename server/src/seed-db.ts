/** Seeds a database from data/seed.json: places, demo people, friendships, and takes.
 *
 *  npm run seed            local stack only, refuses if people already exist
 *  npm run seed -- --reset deletes existing auth users first (local only)
 *
 *  The four main demo accounts get email sign-in for development (ricky@demo.disco.invalid and so on) with
 *  DEMO_PASSWORD, or a random password printed once. Fictional people get auth users too (profiles need one) but are
 *  banned, so nobody can sign in as them. */
import { randomBytes } from 'node:crypto';
import { MAIN_IDS, loadSeed } from './engine/seed.ts';
import type { State } from './engine/types.ts';
import { PgStore } from './store/pg.ts';

const args = new Set(process.argv.slice(2));
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key || !process.env.DATABASE_URL) throw new Error('Set SUPABASE_URL, SUPABASE_SECRET_KEY, and DATABASE_URL (see .env.example).');
const local = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url) && /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL);
if (!local && !args.has('--allow-remote')) throw new Error('Refusing to seed a non-local project. Pass --allow-remote if you really mean it.');
if (args.has('--reset') && !local) throw new Error('--reset is local-only.');

const admin = async (path: string, init: RequestInit = {}): Promise<any> => {
  const res = await fetch(`${url}/auth/v1/admin${path}`, { ...init, headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', ...init.headers } });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Auth admin ${path} failed (${res.status}): ${body.msg || body.message || JSON.stringify(body)}`);
  return body;
};

const store = new PgStore();
try {
  const [{ count }] = await store.sql`select count(*)::int from public.profiles`;
  if (count && !args.has('--reset')) throw new Error(`The database already has ${count} people. Pass --reset to start over (local only).`);
  if (args.has('--reset')) {
    // Always page 1: each pass deletes what it lists.
    for (;;) {
      const { users } = await admin(`/users?page=1&per_page=200`);
      if (!users.length) break;
      for (const u of users) await admin(`/users/${u.id}`, { method: 'DELETE' });
    }
    await store.sql`truncate public.places, public.server_state, public.media cascade`;
  }

  const seed = loadSeed();
  const password = process.env.DEMO_PASSWORD || randomBytes(9).toString('base64url');
  const ids = new Map<string, string>();
  for (const u of Object.values(seed.users)) {
    const main = MAIN_IDS.includes(u.id);
    const created = await admin('/users', { method: 'POST', body: JSON.stringify({
      email: `${u.id.replace(/[^a-z0-9_]/gi, '')}@demo.disco.invalid`, email_confirm: true,
      password: main ? password : randomBytes(24).toString('base64url'),
      user_metadata: { name: u.name }, app_metadata: { demo: true, fictional: !main },
      ...(main ? {} : { ban_duration: '876000h' }),
    }) });
    ids.set(u.id, created.id);
  }
  const state = remap(seed, id => ids.get(id) || id);
  await store.replaceAll(state);
  console.log(`Seeded ${Object.keys(state.users).length} people, ${Object.keys(state.places).length} places, ${state.reviews.length} takes.`);
  console.log(`Demo sign-in (development only): ${MAIN_IDS.map(id => `${id}@demo.disco.invalid`).join(', ')}`);
  if (!process.env.DEMO_PASSWORD) console.log(`Demo password (shown once; set DEMO_PASSWORD to choose one): ${password}`);
} finally { await store.close(); }

function remap(d: State, to: (id: string) => string): State {
  const users = Object.fromEntries(Object.values(d.users).map(u => [to(u.id), { ...u, id: to(u.id), friends: u.friends.map(to) }]));
  return { ...d, users, reviews: d.reviews.map(r => ({ ...r, userId: to(r.userId), likes: r.likes.map(to), comments: r.comments?.map(c => ({ ...c, userId: to(c.userId) })) })) };
}
