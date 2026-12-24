/** Whether this build has Google Maps in it. iOS only for now; the key is GOOGLE_MAPS_IOS_KEY (see app.config.ts).
 *  Without it, the Scene is a list and places open their own page. */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const mapsReady = Platform.OS === 'ios' && Constants.expoConfig?.extra?.googleMaps === true;
/** Loaded only when it's in the build: importing react-native-maps without its native half throws. */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- must load lazily (above)
export const googleMap = (): typeof import('@/components/GoogleMap') => require('@/components/GoogleMap');
