/** Connections (opened from Settings and Taste): where the companion learns from; connect, update, or disconnect sources after onboarding. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { SourceRows } from '@/components/taste';
import { T } from '@/components/ui';
import { companionName, loadTaste, shortDate, type TasteView } from '@/lib/taste';
import { store } from '@/store';
import { colors, type } from '@/theme';

export default function TasteSourcesScreen() {
  const [view, setView] = useState<TasteView | null>(null);
  const refresh = useCallback(() => { loadTaste().then(setView).catch(e => store.showToast(e.message)); }, []);
  useFocusEffect(refresh);
  const name = companionName();
  return (
    <Screen bg={colors.white}>
      <Titlebar title="Connections" />
      <Content gap={14}>
        <T style={[type.body14, { color: colors.muted }]}>{name} checks these every day or two and rewrites your taste every two weeks. Ingested titles are kept as plain notes.</T>
        <SourceRows view={view} onChange={refresh} />
        {(view?.sources || []).map(s => (
          <T key={s.source} style={type.meta12}>{s.source === 'letterboxd' ? `Letterboxd${s.username ? ` (${s.username})` : ''}` : s.source === 'pinterest' ? 'Pinterest' : 'Shares'}: {s.error ? s.error : s.lastPolledAt ? `checked ${shortDate(s.lastPolledAt)}` : 'connected'}{view?.signals[s.source] ? ` · ${view.signals[s.source]} saved` : ''}</T>
        ))}
        {view && !view.pinterestConfigured ? <T style={type.meta12}>Pinterest needs app credentials on the server before it can connect.</T> : null}
      </Content>
    </Screen>
  );
}
