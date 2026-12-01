/** Incoming links before routing. The share extension opens the app with a share-intent URL, which is not a screen:
 *  send it home, where ShareReceiver picks the shared item up. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (/dataUrl=/.test(path)) return '/';
  return path;
}
