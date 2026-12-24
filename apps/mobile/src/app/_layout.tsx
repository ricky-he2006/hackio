import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import type { NativeStackNavigationOptions } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState as RNAppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ball, Toast } from '@/components/chrome';
import { T } from '@/components/ui';
import LoginScreen from '@/screens/Login';
import { StoreProvider, useStore } from '@/store';
import { ShareIntake } from '@/components/ShareReceiver';
import { syncApple } from '@/lib/appleCalendar';
import { listenForTaps, registerPush } from '@/lib/push';
import { colors, font, fontFiles, type } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Keeps the phone's Disco calendar and busy times in step: after state changes (debounced) and on returning to the app. */
function AppleSync() {
  const { S } = useStore();
  useEffect(() => { const t = setTimeout(() => { void syncApple(S).catch(() => {}); }, 1500); return () => clearTimeout(t); }, [S]);
  useEffect(() => { const sub = RNAppState.addEventListener('change', st => { if (st === 'active') void syncApple(S).catch(() => {}); }); return () => sub.remove(); }, [S]);
  return null;
}
/** Push: re-register silently when already allowed (tokens can change), and open whatever notification was tapped. */
function Push() {
  useEffect(() => { void registerPush(false).catch(() => {}); return listenForTaps(); }, []);
  return null;
}
function Gate() {
  const { ready, token, S } = useStore();
  if (!ready) return <Boot />;
  if (!token || !S) return <LoginScreen />;
  return (
    <><AppleSync /><Push />
      <Stack screenOptions={DETAIL}>
        {TABS.map(name => <Stack.Screen key={name} name={name} options={TAB} />)}
        {SHEETS.map(name => <Stack.Screen key={name} name={name} options={SHEET} />)}
        {REVEALS.map(name => <Stack.Screen key={name} name={name} options={REVEAL} />)}
      </Stack>
    </>
  );
}

/** Transitions, by kind of screen, instead of the default iOS slide for everything:
 *  - details (a plan, a place, a friend, a list) rise into place with a fade; swiping from anywhere goes back the same way;
 *  - tabs cross-fade, since they're siblings rather than a step deeper;
 *  - sheets (a form or a quick action you finish and leave) slide up and swipe down to close;
 *  - moments (the reward, onboarding) fade in on their own. */
const base: NativeStackNavigationOptions = { headerShown: false, contentStyle: { backgroundColor: colors.white } };
const DETAIL: NativeStackNavigationOptions = { ...base, animation: 'fade_from_bottom', animationDuration: 260, fullScreenGestureEnabled: true, animationMatchesGesture: true };
const TAB: NativeStackNavigationOptions = { ...base, animation: 'fade', animationDuration: 160, gestureEnabled: false };
const SHEET: NativeStackNavigationOptions = { ...base, animation: 'slide_from_bottom', animationDuration: 320, gestureDirection: 'vertical', fullScreenGestureEnabled: true, animationMatchesGesture: true };
const REVEAL: NativeStackNavigationOptions = { ...base, animation: 'fade', animationDuration: 300 };
const TABS = ['index', 'chat', 'feed', 'scene', 'adventures', 'you'];
const SHEETS = ['checkin', 'habit-new', 'additem', 'taste-edit', 'account-delete'];
const REVEALS = ['reward', 'welcome', 'quickrate'];
/** `.boot`: the wordmark while the session loads. */
function Boot() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.white }}>
      <Ball size={66} />
      <T style={[type.wordmark, { ...font('display', 800, 44), fontSize: 44, lineHeight: 46 }]}>Disco</T>
    </View>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts(fontFiles);
  useEffect(() => { if (loaded || error) SplashScreen.hideAsync().catch(() => {}); }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <ShareIntake>
          <StatusBar style="dark" />
          <Gate />
          <Toast />
        </ShareIntake>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
