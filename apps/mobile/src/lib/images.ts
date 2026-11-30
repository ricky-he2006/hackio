/** Photo picking for reviews and the profile, matching the web's in-browser resize before upload. */
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

async function pick(): Promise<ImagePicker.ImagePickerAsset | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  return result.canceled ? null : result.assets[0] ?? null;
}

/** Review photo: at most 1280 px on the long side, JPEG 0.8, as a data URL (server limit 400 KB). */
export async function pickReviewPhoto(): Promise<string | null> {
  const a = await pick(); if (!a) return null;
  const scale = Math.min(1, 1280 / Math.max(a.width, a.height));
  const out = await ImageManipulator.manipulateAsync(a.uri, scale < 1 ? [{ resize: { width: Math.round(a.width * scale), height: Math.round(a.height * scale) } }] : [], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}

/** Profile photo: centred square crop, 256 px, JPEG 0.85. */
export async function pickAvatar(): Promise<string | null> {
  const a = await pick(); if (!a) return null;
  const side = Math.min(a.width, a.height);
  const out = await ImageManipulator.manipulateAsync(a.uri, [{ crop: { originX: (a.width - side) / 2, originY: (a.height - side) / 2, width: side, height: side } }, { resize: { width: 256, height: 256 } }], { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}
