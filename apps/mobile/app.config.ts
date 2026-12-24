/** Adds what depends on the build environment to app.json. Sign in with Apple needs an Apple Developer team to sign
 *  its entitlement, so it is on only when APPLE_TEAM_ID is set. Without a team the build stays unsigned for the
 *  simulator and the app offers Google (and, in development, demo email) sign-in only. */
import { withEntitlementsPlist, type ConfigPlugin } from 'expo/config-plugins';
import type { ConfigContext, ExpoConfig } from 'expo/config';

// Expo applies expo-apple-authentication's and expo-notifications' plugins once the packages are installed, and they
// write entitlements (Sign in with Apple, push). Without a team, take them back out so the simulator build needs no
// signing; push then can't get a device token, and the app says so in Settings.
const withoutAppleSignIn: ConfigPlugin = config => withEntitlementsPlist(config, c => {
  delete c.modResults['com.apple.developer.applesignin'];
  delete c.modResults['aps-environment'];
  return c;
});

export default ({ config }: ConfigContext): ExpoConfig => {
  const team = process.env.APPLE_TEAM_ID;
  // The share extension ("Share to <companion>" in other apps) shares an App Group with the app, which needs a team to
  // sign. SHARE_EXTENSION=1 forces it on for a local simulator experiment.
  const shareExtension = !!team || process.env.SHARE_EXTENSION === '1';
  // Google Maps for the Scene. The key ships inside the app (Google's design: restrict it to this bundle ID and to the
  // Maps SDK for iOS). Without it the app builds without Google Maps and the Scene is a list.
  const mapsKey = process.env.GOOGLE_MAPS_IOS_KEY?.trim();
  const base = {
    ...(config as ExpoConfig),
    ios: { ...config.ios, ...(team ? { appleTeamId: team, usesAppleSignIn: true } : {}) },
    plugins: [
      ...(config.plugins || []),
      ...(team ? ['expo-apple-authentication'] : []),
      ['expo-notifications', { color: '#B79CFF' }] as [string, Record<string, unknown>],
      ...(mapsKey ? [['react-native-maps', { iosGoogleMapsApiKey: mapsKey }] as [string, Record<string, unknown>]] : []),
      ...(shareExtension ? [['expo-share-intent', {
        iosActivationRules: { NSExtensionActivationSupportsWebURLWithMaxCount: 1, NSExtensionActivationSupportsWebPageWithMaxCount: 1, NSExtensionActivationSupportsText: true },
        iosShareExtensionName: 'Disco Share', disableAndroid: true,
      }] as [string, Record<string, unknown>]] : []),
    ],
    extra: { ...config.extra, googleMaps: !!mapsKey, appleSignIn: !!team, shareExtension, push: !!team, eas: { projectId: process.env.EAS_PROJECT_ID || undefined } },
  };
  return team ? base : withoutAppleSignIn(base);
};
