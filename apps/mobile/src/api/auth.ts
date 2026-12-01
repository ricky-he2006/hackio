/** Supabase Auth: Sign in with Apple (native), Google (system browser, PKCE), and a development-only email sign-in for
 *  the seeded demo accounts. The session lives in the iOS Keychain; the API receives only the short-lived access token. */
import { createClient, type Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

const extra = (Constants.expoConfig?.extra || {}) as Record<string, string | boolean | undefined>;
export const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || (extra.supabaseUrl as string) || 'http://127.0.0.1:54321').replace(/\/$/, '');
const PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || (extra.supabasePublishableKey as string) || '';
/** Seeded demo accounts sign in with email in development builds only. */
export const DEV_EMAIL_LOGIN = __DEV__ && process.env.EXPO_PUBLIC_DEV_EMAIL_LOGIN === '1';
export const authConfigured = !!PUBLISHABLE_KEY;

// The Keychain rejects values over 2048 bytes and a session can exceed that, so values are split into chunks.
const CHUNK = 1800;
const keychain = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`));
    if (!count) return SecureStore.getItemAsync(key);
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return parts.every(p => p != null) ? parts.join('') : null;
  },
  async setItem(key: string, value: string) {
    await keychain.removeItem(key);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) || [''];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${key}.${i}`, p)));
    await SecureStore.setItemAsync(`${key}.n`, String(parts.length));
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    await Promise.all([SecureStore.deleteItemAsync(key), SecureStore.deleteItemAsync(`${key}.n`), ...Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${key}.${i}`))]);
  },
};
// Web preview: the session lasts for the tab only.
const tabStorage = {
  getItem: (k: string) => { try { return globalThis.sessionStorage?.getItem(k) ?? null; } catch { return null; } },
  setItem: (k: string, v: string) => { try { globalThis.sessionStorage?.setItem(k, v); } catch { /* private mode */ } },
  removeItem: (k: string) => { try { globalThis.sessionStorage?.removeItem(k); } catch { /* private mode */ } },
};

export const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY || 'missing-publishable-key', {
  auth: { storage: Platform.OS === 'web' ? tabStorage : keychain, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce' },
});

export async function currentToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
export const onSession = (callback: (session: Session | null) => void) => supabase.auth.onAuthStateChange((_event, session) => callback(session)).data.subscription;

/** Needs the Sign in with Apple entitlement, which needs an Apple Developer team (APPLE_TEAM_ID at build time). */
export const appleAvailable = () => Platform.OS === 'ios' && extra.appleSignIn ? AppleAuthentication.isAvailableAsync() : Promise.resolve(false);

/** Native Sign in with Apple. A hashed nonce goes to Apple and the raw one to Supabase, so a stolen ID token can't be replayed. */
export async function signInWithApple() {
  const nonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL], nonce: hashed });
  } catch (error: any) {
    if (error?.code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
  if (!credential.identityToken) throw new Error('Apple didn’t return a sign-in token. Try again.');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce });
  if (error) throw error;
  // Apple shares the name only on the very first sign-in; keep it for the profile.
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
  if (name) await supabase.auth.updateUser({ data: { name } });
  return true;
}

/** Google through the system browser (PKCE). Sign-in scopes only: openid, email, profile. Calendar access is asked for
 *  separately, later, and only if the person connects their calendar. */
export async function signInWithGoogle() {
  const redirectTo = 'disco://auth-callback';
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true, scopes: 'openid email profile' } });
  if (error || !data.url) throw error || new Error('Google sign-in is not available.');
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return null;
  const code = new URL(result.url).searchParams.get('code');
  if (!code) throw new Error('Google sign-in didn’t finish. Try again.');
  const exchanged = await supabase.auth.exchangeCodeForSession(code);
  if (exchanged.error) throw exchanged.error;
  return true;
}

export async function signInWithEmail(email: string, password: string) {
  if (!DEV_EMAIL_LOGIN) throw new Error('Email sign-in is only available in development builds.');
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export const signOut = () => supabase.auth.signOut();
