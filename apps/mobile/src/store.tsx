/**
 * App store: session token, the server's state projection, and cross-screen UI state (the `ui`, `drafts`, and
 * `pending` globals in public/app.js). A tiny external store so any screen can read and update it.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { ApiError, request, subscribe } from '@/api/client';
import { currentToken, onSession, signOut } from '@/api/auth';
import type { AppState, PlaceMedia } from '@/api/types';
import { CITY, type Region } from '@/lib/city';
import type { SceneFilter } from '@/lib/scene';
import { loadRead, saveRead } from '@/lib/readNotifications';

export interface Crew {
  open: boolean;
  friends: Set<string>;
  placeId?: string | null;
  placeName?: string | null;
  query?: string;
  draft?: Record<string, any>;
  messages?: { role: 'user' | 'agent'; text: string }[];
  busy?: boolean;
}
export interface LogDraft { rating: number; tags: Set<string>; photo: string | null; photoData: string | null; removePhoto: boolean }
export interface UI {
  filter: string;
  ptab: 'habits' | 'been' | 'want' | 'items';
  pcat: string;
  psort: 'recent' | 'rating';
  catOpen: boolean;
  comments: Set<string>;
  imports: Record<string, boolean>;
  quick: { i: number; answers: { placeId: string; answer: string }[]; picks: any[] } | null;
  nights: Record<string, Record<string, number>>;
  logs: Record<string, LogDraft>;
  newTag: boolean;
  qr: boolean;
  skipWelcome: boolean;
  open: Set<string>;
  crew: Crew;
  location: { lat: number; lon: number } | null;
  locationStatus: 'fallback' | 'live' | 'denied';
  readNotifications: Set<string>;
  adv: 'list' | 'calendar';
  cal: 'week' | 'month';
  /** Which tab the current stack started from (rootTab() on the web). */
  rootTab: 'chat' | 'feed' | 'scene' | 'adventures' | 'you';
  /** Where the Scene was last looking, its filters, and whether it shows as a list. */
  scene: { region: Region; filter: SceneFilter; list: boolean };
  calDay?: string;
  calMonth?: string;
}
const freshUI = (): UI => ({
  filter: 'All', ptab: 'been', pcat: 'Eat & Drink', psort: 'recent', catOpen: false, comments: new Set(), imports: {}, quick: null, nights: {}, logs: {},
  newTag: false, qr: false, skipWelcome: false, open: new Set(), crew: { open: false, friends: new Set(), placeId: null, placeName: null, query: 'restaurants' },
  location: null, locationStatus: 'fallback', readNotifications: new Set(), adv: 'list', cal: 'week', rootTab: 'chat',
  scene: { region: CITY.home, filter: { who: 'all', open: false, kind: null }, list: false },
});

interface Snapshot {
  ready: boolean;
  token: string | null;
  S: AppState | null;
  pending: boolean;
  toast: string | null;
  version: number;
}

class Store {
  snap: Snapshot = { ready: false, token: null, S: null, pending: false, toast: null, version: 0 };
  ui: UI = freshUI();
  drafts: Record<string, string> = {};
  media = new Map<string, PlaceMedia | null>();
  private listeners = new Set<() => void>();
  private refreshVersion = 0;
  /** Whose read notifications `ui` holds. */
  private readFor: string | null = null;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private unsubscribe?: () => void;
  private refreshTimer?: ReturnType<typeof setTimeout>;

  listen = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  get = () => this.snap;
  private set(patch: Partial<Snapshot>) { this.snap = { ...this.snap, ...patch, version: this.snap.version + 1 }; this.listeners.forEach(l => l()); }
  /** Re-render after mutating `ui`, `drafts` or `media`. */
  bump = () => this.set({});
  setUI = (patch: Partial<UI>) => { Object.assign(this.ui, patch); this.bump(); };
  setDraft = (key: string, value: string | null) => { if (value == null) delete this.drafts[key]; else this.drafts[key] = value; this.bump(); };
  clearNights = (planId: string) => { delete this.ui.nights[planId]; this.bump(); };

  api = async <T = any,>(path: string, data?: unknown): Promise<T> => {
    const token = this.snap.token;
    try { return await request<T>(token, path, data); }
    catch (error) {
      if (error instanceof ApiError && error.status === 401 && this.snap.token === token) await this.logoutLocal();
      throw error;
    }
  };

  showToast = (message: string) => {
    clearTimeout(this.toastTimer);
    this.set({ toast: message });
    this.toastTimer = setTimeout(() => this.set({ toast: null }), 4200);
  };

  hideToast = () => { clearTimeout(this.toastTimer); this.set({ toast: null }); };

  async boot() {
    // Supabase keeps the session fresh; every refresh or sign-in/out lands here.
    onSession(session => { void this.adoptToken(session?.access_token ?? null); });
    const token = await currentToken();
    this.snap = { ...this.snap, token };
    if (token) { await this.refresh(); if (this.snap.S) this.live(); }
    this.set({ ready: true });
  }
  private adoptToken = async (token: string | null) => {
    if (token === this.snap.token) return;
    if (!token) { if (this.snap.token) await this.clearSession(); return; }
    const first = !this.snap.token;
    this.set({ token });
    if (first) await this.refresh();
    // The live stream authenticates with the token it opened with, so reopen it with the fresh one.
    if (this.snap.S) this.live();
  };

  refresh = async () => {
    const token = this.snap.token;
    if (!token) return;
    const version = ++this.refreshVersion;
    try {
      const loc = this.ui.location;
      const S = await this.api<AppState>('/state' + (loc ? `?lat=${encodeURIComponent(loc.lat)}&lon=${encodeURIComponent(loc.lon)}` : ''));
      if (this.snap.token !== token || version !== this.refreshVersion) return;
      if (this.readFor !== S.me.id) {
        const read = await loadRead(S.me.id);
        if (this.snap.token !== token || version !== this.refreshVersion) return;
        this.ui.readNotifications = new Set([...read, ...this.ui.readNotifications]);
        this.readFor = S.me.id;
      }
      this.set({ S });
    } catch (error: any) { if (this.snap.token === token) this.showToast(error.message); }
  };
  private scheduleRefresh = () => { clearTimeout(this.refreshTimer); this.refreshTimer = setTimeout(this.refresh, 100); };
  live() {
    this.unsubscribe?.();
    if (this.snap.token) this.unsubscribe = subscribe(this.snap.token, this.scheduleRefresh, () => { void this.logoutLocal(); });
  }

  /** Sign out of Supabase and drop everything this session loaded. */
  logoutLocal = async () => {
    await this.clearSession();
    await signOut().catch(() => {});
  };
  private clearSession = async () => {
    this.refreshVersion++;
    this.unsubscribe?.();
    this.ui = freshUI();
    this.readFor = null;
    this.drafts = {};
    this.media.clear();
    this.set({ token: null, S: null, pending: false });
  };
  /** Marks notifications read, on this phone and for this account. */
  markRead = (keys: string[]) => {
    for (const k of keys) this.ui.readNotifications.add(k);
    this.bump();
    if (this.readFor) void saveRead(this.readFor, this.ui.readNotifications);
  };
  setPending = (pending: boolean) => this.set({ pending });

  requestMedia(id?: string) {
    if (!this.snap.S?.media || !id || this.media.has(id)) return;
    this.media.set(id, null);
    this.api<PlaceMedia>('/place-media?id=' + encodeURIComponent(id))
      .then(m => { this.media.set(id, m); this.bump(); })
      .catch(() => { this.media.set(id, { photo: null, address: null, attribution: null }); this.bump(); });
  }
}

export const store = new Store();
const Ctx = createContext(store);

export function StoreProvider({ children }: { children: ReactNode }) {
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; void store.boot(); } }, []);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** Subscribes the component to every store change. Read `store.ui` / `store.drafts` directly; mutate them only in handlers, then call store.bump(). */
export function useStore() {
  const s = useContext(Ctx);
  const snap = useSyncExternalStore(s.listen, s.get, s.get);
  return snap;
}

/** Wraps an async action: toasts its error, like the click handler's catch in public/app.js. */
export function useAction() {
  const s = useContext(Ctx);
  return useCallback(<A extends unknown[]>(fn: (...args: A) => Promise<unknown> | unknown) => async (...args: A) => {
    try { await fn(...args); } catch (error: any) { s.showToast(error?.message || 'Please try again.'); }
  }, [s]);
}
