// Tests stand in for Supabase Auth: a bearer token "test-<userId>" signs that user in.
export const testAuth = async token => typeof token === 'string' && token.startsWith('test-') ? token.slice(5) : null;
export const login = id => ({ token: `test-${id}` });

/** The Postgres tests use real places, which only `npm run seed` loads. A fresh database (CI) has none, so this inserts
 *  the seed's places when they're missing. It never changes existing rows, so it's safe beside a seeded database. */
export async function seedPlaces(url) {
  const { PgStore, toRows } = await import('../src/store/pg.ts');
  const { loadSeed } = await import('../src/engine/seed.ts');
  const store = await PgStore.open(url);
  try {
    const rows = [...(toRows(loadSeed()).get('places')?.values() || [])];
    for (let i = 0; i < rows.length; i += 200) await store.sql`insert into public.places ${store.sql(rows.slice(i, i + 200))} on conflict (id) do nothing`;
  } finally { await store.close(); }
}
