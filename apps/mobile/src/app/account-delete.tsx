/** Delete account: says exactly what goes, then asks for the word DELETE so a stray tap can't do it. */
import { useState } from 'react';
import { View } from 'react-native';
import { Content, Input, Labeled, Screen, Titlebar } from '@/components/chrome';
import { Btn, Card, T } from '@/components/ui';
import { unregisterPush } from '@/lib/push';
import { store, useAction } from '@/store';
import { colors, font, type } from '@/theme';

const GONE = [
  'Your profile, companion, items, and coins',
  'Your takes, photos, likes, and comments',
  'Your taste file and connected sources (Pinterest, Letterboxd)',
  'Your habits, check-ins, and achievements',
  'Calendar connections, and Disco’s holds on your Google Calendar',
  'Plans you host. Plans you were invited to go on without you.',
];

export default function DeleteAccountScreen() {
  const act = useAction();
  const [confirm, setConfirm] = useState('');
  const ready = confirm.trim().toUpperCase() === 'DELETE';
  return (
    <Screen>
      <Titlebar title="Delete account" />
      <Content gap={16}>
        <Card pad="pad16" gap={10}>
          <T style={[type.body15, font('body', 700)]}>This removes, for good:</T>
          {GONE.map(g => <View key={g} style={{ flexDirection: 'row', gap: 8 }}><T style={type.body14}>-</T><T style={[type.body14, { flex: 1 }]}>{g}</T></View>)}
          <T style={type.meta}>Friends stop seeing you right away. This can’t be undone.</T>
        </Card>
        <Labeled label="Type DELETE to confirm">
          <Input value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Type DELETE to confirm" />
        </Labeled>
        <Btn size="lg" variant="primary" textStyle={{}} style={{ backgroundColor: colors.red }} disabled={!ready} onPress={act(async () => {
          await unregisterPush();
          await store.api('/account/delete', { confirm });
          await store.logoutLocal();
          store.showToast('Your account was deleted.');
        })}>Delete my account</Btn>
      </Content>
    </Screen>
  );
}
