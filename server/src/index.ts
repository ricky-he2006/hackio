/** Entry point: Postgres store + Supabase auth + the API. */
import { createApp } from './app.ts';
import { supabaseAuth } from './auth.ts';
import { checkProvider, providerStatus } from './engine/providers.ts';
import { PgStore } from './store/pg.ts';

const store = await PgStore.open();
const authenticate = supabaseAuth({ ensureUser: id => store.ensureUser(id) });
const { server } = createApp({ store, authenticate });
const port = Number(process.env.PORT || 3000), host = process.env.HOST || '127.0.0.1';
server.listen(port, host, async () => {
  console.log(`Disco API ready: http://${host}:${port}  (agent mode: ${providerStatus().provider})`);
  const check = await checkProvider();
  if (check.ok === false) console.warn(`Agent mode: ${check.provider} is FAILING (${check.error}). Agents will use local rules until calls succeed.`);
});
const shutdown = async () => { server.close(); await store.close(); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
