/** Sign in: Apple (native button, as Apple requires) and Google, plus email sign-in for the seeded demo accounts in
 *  development builds. Same layout and type as the original login screen. */
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { appleAvailable, authConfigured, DEV_EMAIL_LOGIN, signInWithApple, signInWithEmail, signInWithGoogle } from '@/api/auth';
import { Ball, Content, Input, Labeled, Screen, TogglePill } from '@/components/chrome';
import { Btn, Card, DividerOr, Row, T } from '@/components/ui';
import { store } from '@/store';
import { colors, font, radii, type } from '@/theme';

const DEMO = ['Ricky', 'Aditya', 'Arnav', 'Daniel'];
const BUTTON_H = 54; // Apple's button and ours, stacked, share one height.

export default function LoginScreen() {
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(DEMO[0]);
  const [password, setPassword] = useState('');
  useEffect(() => { appleAvailable().then(setApple).catch(() => setApple(false)); }, []);

  const run = (fn: () => Promise<unknown>) => async () => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e: any) { store.showToast(e?.message || 'Sign-in didn’t work. Try again.'); } finally { setBusy(false); }
  };
  const demoSignIn = run(async () => { if (password) await signInWithEmail(`${demo.toLowerCase()}@demo.disco.invalid`, password); });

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
        <Card radius={16} pad="pad16" sh={4} gap={12}>
          <T style={type.eyebrow}>Sign in</T>
          {!authConfigured ? (
            <T style={[type.body14, { color: colors.muted }]}>Sign-in isn’t set up in this build. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).</T>
          ) : (
            <>
              {apple ? (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={radii.r12}
                  style={{ height: BUTTON_H, width: '100%', opacity: busy ? 0.6 : 1 }}
                  onPress={run(signInWithApple)}
                />
              ) : null}
              <Btn size="lg" shadow disabled={busy} onPress={run(signInWithGoogle)}>Continue with Google</Btn>
            </>
          )}
          {DEV_EMAIL_LOGIN && authConfigured ? (
            <>
              <DividerOr label="Development" />
              <T style={[type.meta, { color: colors.muted }]}>Seeded demo accounts. This section never appears in a release build.</T>
              <Row wrap gap={8}>
                {DEMO.map(name => <TogglePill key={name} on={demo === name} onPress={() => setDemo(name)} label={name}>{name}</TogglePill>)}
              </Row>
              <Labeled label="Demo password">
                <Input secureTextEntry autoComplete="off" placeholder="DEMO_PASSWORD from your .env" value={password} onChangeText={setPassword} onSubmitEditing={demoSignIn} returnKeyType="go" />
              </Labeled>
              <Btn variant="primary" size="lg" disabled={busy || !password} onPress={demoSignIn}>Sign in as {demo}</Btn>
            </>
          ) : null}
        </Card>
        <T style={[type.meta, { textAlign: 'center' }]}>Friends see only what you share. Your budget, schedule, and notes stay with your agent.</T>
      </Content>
    </Screen>
  );
}
