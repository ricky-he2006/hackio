/** Receives posts and links sent from other apps through the share sheet and hands them to the companion. The shared
 *  text and URL are sent as data; nothing is fetched. Waits until the person is signed in. */
import { useEffect } from 'react';
import { ShareIntentProvider, useShareIntentContext } from 'expo-share-intent';
import type { ReactNode } from 'react';
import { shareExtensionOn } from './taste';
import { shareToCompanion } from '@/lib/taste';
import { store, useStore } from '@/store';

function Receiver() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const { token } = useStore();
  useEffect(() => {
    if (!hasShareIntent || !token) return;
    const url = shareIntent.webUrl || (/^https?:\/\//i.test(shareIntent.text || '') ? shareIntent.text : null);
    const text = shareIntent.meta?.title || (url ? null : shareIntent.text) || null;
    shareToCompanion({ url, text }).catch(e => store.showToast(e.message)).finally(resetShareIntent);
  }, [hasShareIntent, shareIntent, token, resetShareIntent]);
  return null;
}

export function ShareIntake({ children }: { children: ReactNode }) {
  if (!shareExtensionOn) return <>{children}</>;
  return <ShareIntentProvider options={{ resetOnBackground: true }}>{children}<Receiver /></ShareIntentProvider>;
}
