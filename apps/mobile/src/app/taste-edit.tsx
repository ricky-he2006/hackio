/** Edit taste.md, one line per item. The person's edits always win: what they remove stays removed, what they add stays. */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Content, Labeled, Screen, TextArea, Titlebar } from '@/components/chrome';
import { Btn, T } from '@/components/ui';
import { companionName, loadTaste, type TasteDoc } from '@/lib/taste';
import { back } from '@/nav';
import { store, useAction } from '@/store';
import { colors, type } from '@/theme';

const lines = (s: string) => s.split('\n').map(l => l.trim()).filter(Boolean);

export default function TasteEditScreen() {
  const act = useAction();
  const [doc, setDoc] = useState<TasteDoc | null>(null);
  const [f, setF] = useState({ core: '', phases: '', dislikes: '', social: '', personality: '' });
  useEffect(() => {
    loadTaste().then(v => {
      if (!v.doc) return;
      setDoc(v.doc);
      setF({ core: v.doc.core.join('\n'), phases: v.doc.phases.map(p => p.note ? `${p.label} · ${p.note}` : p.label).join('\n'),
        dislikes: v.doc.dislikes.join('\n'), social: v.doc.social.join('\n'), personality: v.doc.personality.join('\n') });
    }).catch(e => store.showToast(e.message));
  }, []);
  const name = companionName();
  const save = act(async () => {
    if (!doc) return;
    // Phases keep their start dates when the label is unchanged.
    const phases = lines(f.phases).map(l => { const [label, ...rest] = l.split(' · '); const prev = doc.phases.find(p => p.label.toLowerCase() === label.trim().toLowerCase()); return { label: label.trim(), note: rest.join(' · ').trim(), since: prev?.since || new Date().toISOString().slice(0, 10) }; });
    await store.api('/taste/edit', { doc: { core: lines(f.core), phases, dislikes: lines(f.dislikes), social: lines(f.social), personality: lines(f.personality) } });
    store.showToast('Saved. Your changes always win.');
    back();
  });
  const field = (key: keyof typeof f, label: string, hint: string, height = 96) => (
    <Labeled label={label}>
      <TextArea value={f[key]} onChangeText={v => setF({ ...f, [key]: v })} style={{ height }} autoCapitalize="sentences" />
      <T style={type.meta12}>{hint}</T>
    </Labeled>
  );
  return (
    <Screen bg={colors.white}>
      <Titlebar title="Edit your taste" />
      <Content gap={14}>
        <T style={[type.body14, { color: colors.muted }]}>One item per line. {name} won’t add back anything you remove, and keeps anything you add.</T>
        {doc ? (
          <View style={{ gap: 14 }}>
            {field('core', 'Core taste', 'Lasting things you love.')}
            {field('phases', 'Current phases', 'What you’re into lately. Add a note after a dot: Jazz kick · 3 shows')}
            {field('dislikes', 'Not into', 'Things to steer clear of.', 72)}
            {field('social', 'Going out', 'How you like plans to feel.', 72)}
            {field('personality', `How ${name} talks to you`, 'Tone, length, anything to always ask first.', 72)}
            <Btn variant="primary" size="lg" onPress={save}>Save</Btn>
          </View>
        ) : <T style={type.meta}>Loading…</T>}
      </Content>
    </Screen>
  );
}
