/** Entry point: Postgres store + Supabase auth + the API. */
import { createApp } from './app.ts';
import { supabaseAuth } from './auth.ts';
import { checkProvider, providerStatus } from './engine/providers.ts';
import { PgStore } from './store/pg.ts';
import { Engine } from './engine/engine.ts';
import { tasteKey } from './taste/crypto.ts';
import { PgTasteRepo } from './taste/repo.ts';
import { TasteService } from './taste/service.ts';
import { createHash } from 'node:crypto';
import { PgCalendarRepo } from './calendar/repo.ts';
import { CalendarService } from './calendar/service.ts';
import { RewardsService } from './rewards/service.ts';

const store = await PgStore.open();
const authenticate = supabaseAuth({ ensureUser: id => store.ensureUser(id) });
const engine = new Engine(store);
const key = tasteKey();
// OAuth state signing key, derived from the taste key so there is one secret to manage.
const taste = new TasteService(new PgTasteRepo(store.sql, key), engine, { model: engine.model, stateSecret: createHash('sha256').update(key).update('oauth-state').digest() });
taste.start();
const calendar = new CalendarService(new PgCalendarRepo(store.sql, key), engine, { stateSecret: createHash('sha256').update(key).update('calendar-state').digest(), webhookUrl: process.env.GOOGLE_CALENDAR_WEBHOOK_URL });
await calendar.warm();
calendar.start();
// Holds follow plans: any plan change brings Google calendars back in step, and expired holds lapse on schedule.
store.listeners.add(() => calendar.onPlansChanged());
setInterval(() => engine.expireInvites(), 60_000).unref();
const rewards = new RewardsService(store.sql, engine);
calendar.habitsFor = id => rewards.remaining(id);
rewards.start();
const { server } = createApp({ store, engine, authenticate, taste, calendar, rewards });
const port = Number(process.env.PORT || 3000), host = process.env.HOST || '127.0.0.1';
server.listen(port, host, async () => {
  console.log(`Disco API ready: http://${host}:${port}  (agent mode: ${providerStatus().provider})`);
  const check = await checkProvider();
  if (check.ok === false) console.warn(`Agent mode: ${check.provider} is FAILING (${check.error}). Agents will use local rules until calls succeed.`);
});
const shutdown = async () => { taste.stop(); calendar.stop(); rewards.stop(); server.close(); await store.close(); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
