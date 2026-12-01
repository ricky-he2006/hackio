import { expect, test } from '@jest/globals';
import { redirectSystemPath } from '../app/+native-intent';

test('share-extension links go home (the receiver picks them up); other links route normally', () => {
  expect(redirectSystemPath({ path: 'disco://dataUrl=discoShareKey?nonce=1#weburl', initial: false })).toBe('/');
  expect(redirectSystemPath({ path: '/taste?pinterest=connected', initial: false })).toBe('/taste?pinterest=connected');
});
