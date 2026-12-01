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
  const base = {
    ...(config as ExpoConfig),
    ios: { ...config.ios, ...(team ? { appleTeamId: team, usesAppleSignIn: true } : {}) },
    plugins: [...(config.plugins || []), ...(team ? ['expo-apple-authentication'] : [])],
    extra: { ...config.extra, appleSignIn: !!team },
  };
  return team ? base : withoutAppleSignIn(base);
};
