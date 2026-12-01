/** Last.fm: a stub behind LASTFM_ENABLED (off by default) while commercial use awaits approval. No calls are made. */
import type { Signal } from './repo.ts';

export const lastfmEnabled = () => process.env.LASTFM_ENABLED === '1';
export interface LastfmSource { fetchSignals(username: string): Promise<Signal[]> }
export const lastfm: LastfmSource = {
  async fetchSignals() { throw new Error(lastfmEnabled() ? 'Last.fm import isn’t available yet.' : 'Last.fm is turned off.'); },
};
