/** AES-256-GCM for taste.md content and OAuth tokens. The key (TASTE_KEY, 32 random bytes in base64) lives only with the
 *  API; the database holds ciphertext. */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function tasteKey(raw = process.env.TASTE_KEY): Buffer {
  if (!raw) throw new Error('TASTE_KEY is not set. Generate one: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('TASTE_KEY must be 32 random bytes, base64-encoded.');
  return key;
}
export function seal(key: Buffer, text: string): string {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return 'enc:v1:' + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}
export function unseal(key: Buffer, stored: string): string {
  if (!stored.startsWith('enc:v1:')) throw new Error('Taste data is not encrypted.');
  const raw = Buffer.from(stored.slice(7), 'base64'), decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}
