import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ball, Toast } from '@/components/chrome';
import { T } from '@/components/ui';
import LoginScreen from '@/screens/Login';
import { StoreProvider, useStore } from '@/store';
import { ShareIntake } from '@/components/ShareReceiver';
import { colors, font, fontFiles, type } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Gate() {
  const { ready, token, S } = useStore();
  if (!ready) return <Boot />;
  if (!token || !S) return <LoginScreen />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.white } }} />;
}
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
