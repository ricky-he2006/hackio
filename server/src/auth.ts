/** Supabase session tokens → user ids. The app signs in with Supabase Auth (Apple / Google); every API request carries
 *  the access token, verified here against the project's signing keys. */
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

export type Authenticate = (token: string | undefined) => Promise<string | null>;

export function supabaseAuth({ url = process.env.SUPABASE_URL, jwtSecret = process.env.SUPABASE_JWT_SECRET, ensureUser }: {
  url?: string; jwtSecret?: string; ensureUser: (id: string) => Promise<boolean>;
}): Authenticate {
  if (!url) throw new Error('SUPABASE_URL is not set. See .env.example.');
  const issuer = `${url.replace(/\/$/, '')}/auth/v1`;
  // Asymmetric signing keys (the default for new projects) are fetched and cached from the JWKS endpoint. A legacy
  // shared secret is accepted only when SUPABASE_JWT_SECRET is set.
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  const secret = jwtSecret ? new TextEncoder().encode(jwtSecret) : null;
  return async token => {
    if (!token) return null;
    let payload: JWTPayload;
    try {
      try { ({ payload } = await jwtVerify(token, jwks, { issuer, audience: 'authenticated' })); }
      catch (error) { if (!secret) throw error; ({ payload } = await jwtVerify(token, secret, { issuer, audience: 'authenticated', algorithms: ['HS256'] })); }
    } catch { return null; }
    if (payload.role !== 'authenticated' || typeof payload.sub !== 'string') return null;
    return (await ensureUser(payload.sub)) ? payload.sub : null;
  };
}
