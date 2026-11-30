/** Login (prepared demo accounts). Replaced by Sign in with Apple / Google in Phase 2. */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { request } from '@/api/client';
import type { User } from '@/api/types';
import { Ball, Content, Input, Labeled, Screen, TogglePill } from '@/components/chrome';
import { Av, Btn, Card, Row, T } from '@/components/ui';
import { colorOf, MAIN_IDS } from '@/lib/format';
import { store } from '@/store';
import { colors, font, type } from '@/theme';

export default function LoginScreen() {
  const [accounts, setAccounts] = useState<User[]>([]);
  const [defaultPassword, setDefaultPassword] = useState(false);
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([request<User[]>(null, '/accounts'), request<{ defaultPassword?: boolean }>(null, '/health')])
      .then(([a, h]) => { setAccounts(a); setDefaultPassword(!!h.defaultPassword); setUsername(u => u || a.find(x => MAIN_IDS.includes(x.id))?.id || a[0]?.id || ''); })
      .catch(e => store.showToast(e.message));
  }, []);
  const submit = async () => {
    if (!password) return;
    setBusy(true);
    try { await store.login(username, password); } catch (e: any) { store.showToast(e.message); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Content gap={22} contentStyle={{ paddingTop: 40, paddingBottom: 24 }}>
        <View style={{ flexDirection: 'row', gap: 6 }} accessibilityElementsHidden>
          {[0, 1, 2].map(i => <View key={i} style={{ flex: 1, height: 6, borderRadius: 999, backgroundColor: colors.ink }} />)}
        </View>
        <Row gap={12}>
          <Ball size={66} />
          <View>
            <T style={[type.wordmark, { ...font('display', 800, 44), fontSize: 44, lineHeight: 46 }]}>Disco</T>
            <T style={[type.eyebrow, { color: colors.muted, letterSpacing: 0.96, marginTop: 6 }]}>Stress less, party more</T>
          </View>
        </Row>
        <T accessibilityRole="header" style={[type.title, type.t30]}>Your friends’ picks, turned into plans.</T>
        <T style={[type.body15, { color: colors.muted }]}>Ask for anything your friends vouch for. Pick your people, and your agents work out the rest.</T>
        <Card radius={16} pad="pad16" sh={4} gap={16}>
          <View style={{ gap: 8 }}>
            <T style={type.eyebrow}>Who are you?</T>
            <Row wrap gap={8}>
              {accounts.map(u => (
                <TogglePill key={u.id} on={username === u.id} onPress={() => setUsername(u.id)} label={u.name}>
                  <Av user={u} size={28} bg={colorOf(u)} />
                  {u.name}
                </TogglePill>
              ))}
            </Row>
          </View>
          <Labeled label="Password">
            <Input secureTextEntry autoComplete="current-password" placeholder="Enter your password" value={password} onChangeText={setPassword} onSubmitEditing={submit} returnKeyType="go" />
          </Labeled>
          <Btn variant="primary" size="lg" onPress={submit} disabled={busy || !username}>Let’s go</Btn>
        </Card>
        <T style={[type.meta, { textAlign: 'center' }]}>
          Prepared demo accounts{defaultPassword ? <> · Password: <T style={[type.meta, font('body', 700)]}>disco2026</T></> : ' · Ask your team for the password'}
        </T>
      </Content>
    </Screen>
  );
}
