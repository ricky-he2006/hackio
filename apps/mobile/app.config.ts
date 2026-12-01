/** Adds what depends on the build environment to app.json. Sign in with Apple needs an Apple Developer team to sign
 *  its entitlement, so it is on only when APPLE_TEAM_ID is set. Without a team the build stays unsigned for the
 *  simulator and the app offers Google (and, in development, demo email) sign-in only. */
import { withEntitlementsPlist, type ConfigPlugin } from 'expo/config-plugins';
import type { ConfigContext, ExpoConfig } from 'expo/config';

// Expo applies expo-apple-authentication's plugin automatically once the package is installed, and that plugin always
// writes the entitlement. Without a team, take it back out so the simulator build needs no signing.
const withoutAppleSignIn: ConfigPlugin = config => withEntitlementsPlist(config, c => {
  delete c.modResults['com.apple.developer.applesignin'];
  return c;
});

export default ({ config }: ConfigContext): ExpoConfig => {
  const team = process.env.APPLE_TEAM_ID;
  // The share extension ("Share to <companion>" in other apps) shares an App Group with the app, which needs a team to
  // sign. SHARE_EXTENSION=1 forces it on for a local simulator experiment.
  const shareExtension = !!team || process.env.SHARE_EXTENSION === '1';
  const base = {
    ...(config as ExpoConfig),
    ios: { ...config.ios, ...(team ? { appleTeamId: team, usesAppleSignIn: true } : {}) },
    plugins: [
      ...(config.plugins || []),
      ...(team ? ['expo-apple-authentication'] : []),
      ...(shareExtension ? [['expo-share-intent', {
        iosActivationRules: { NSExtensionActivationSupportsWebURLWithMaxCount: 1, NSExtensionActivationSupportsWebPageWithMaxCount: 1, NSExtensionActivationSupportsText: true },
        iosShareExtensionName: 'Disco Share', disableAndroid: true,
      }] as [string, Record<string, unknown>]] : []),
    ],
    extra: { ...config.extra, appleSignIn: !!team, shareExtension },
  };
  return team ? base : withoutAppleSignIn(base);
};
