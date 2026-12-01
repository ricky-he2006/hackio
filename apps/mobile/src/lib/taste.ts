/** Taste: the API calls and connect flows shared by onboarding step 2, the Taste screen, and Sources. */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { API_URL } from '@/api/client';
import { store } from '@/store';

export interface Phase { label: string; note: string; since: string }
export interface TasteDoc { core: string[]; phases: Phase[]; dislikes: string[]; social: string[]; personality: string[] }
export type SourceName = 'letterboxd' | 'pinterest' | 'share' | 'lastfm';
export interface TasteView {
  doc: TasteDoc | null; version: number; updatedAt: string | null; nextRefreshAt: string | null;
  sources: { source: SourceName; status: 'connected' | 'error'; username: string | null; lastPolledAt: string | null; error: string | null }[];
  signals: Record<string, number>; takes: number; checkins?: number; pinterestConfigured: boolean; lastfmEnabled: boolean;
}

export const companionName = () => store.snap.S?.me.companion?.name || 'BMO';
export const loadTaste = () => store.api<TasteView>('/taste');
export const shortDate = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';

export async function connectLetterboxd(username: string) {
  const r = await store.api<{ added: number; username: string }>('/taste/letterboxd', { username });
  store.showToast(r.added ? `Connected. ${companionName()} found ${r.added} film${r.added === 1 ? '' : 's'}.` : 'Connected to Letterboxd.');
}

/** Letterboxd's export (Settings > Import & Export) is a zip; the person picks ratings.csv or diary.csv from it. */
export async function importLetterboxdCsv() {
  const picked = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'public.comma-separated-values-text', 'text/plain'], copyToCacheDirectory: true, multiple: false });
  if (picked.canceled || !picked.assets?.[0]) return false;
  const asset = picked.assets[0];
  if ((asset.size ?? 0) > 2_000_000) throw new Error('That file is too large. Use ratings.csv or diary.csv.');
  const csv = Platform.OS === 'web' ? await (await fetch(asset.uri)).text() : await new File(asset.uri).text();
  const r = await store.api<{ imported: number; added: number }>('/taste/letterboxd/import', { csv });
  store.showToast(`Imported ${r.imported} film${r.imported === 1 ? '' : 's'}.`);
  return true;
}

/** Pinterest sign-in in the system browser; the server's callback sends it back to disco://taste?pinterest=… */
export async function connectPinterest() {
  const { url } = await store.api<{ url: string }>('/taste/pinterest/start', {});
  const result = await WebBrowser.openAuthSessionAsync(url, 'disco://taste');
  if (result.type !== 'success') return false;
  const outcome = new URL(result.url).searchParams.get('pinterest');
  if (outcome === 'connected') { store.showToast('Pinterest connected.'); return true; }
  if (outcome === 'error') throw new Error('Pinterest didn’t connect. Try again.');
  return false;
}

export async function shareToCompanion(input: { url?: string | null; text?: string | null }) {
  const r = await store.api<{ message: string }>('/taste/share', { url: input.url || undefined, text: input.text || undefined });
  store.showToast(r.message);
}

export async function exportTaste() {
  const token = store.get().token;
  const res = await fetch(`${API_URL}/api/taste/export`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error('There’s nothing to export yet.');
  const md = await res.text();
  if (Platform.OS === 'web') { const a = globalThis.document?.createElement('a'); if (a) { a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = 'taste.md'; a.click(); } return; }
  const file = new File(Paths.cache, 'taste.md');
  file.write(md);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/markdown', UTI: 'net.daringfireball.markdown' });
}
