import { Image, Platform } from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import { IMAGE_MAX_WIDTH, IMAGE_QUALITY } from './imagePicker';

export { IMAGE_MAX_WIDTH, IMAGE_QUALITY, MAX_VIDEO_SECONDS, MAX_VIDEO_SIZE_BYTES } from './imagePicker';

// Client-side evidence policy: photos are downscaled + recompressed before the
// upload so full-resolution captures stop producing 413 FILE_TOO_LARGE errors
// against the 5MB media limit. Quality/size constants are shared with the
// picker options (imagePicker.js) so both stages encode at the same values.
// Videos are duration-capped at capture + size-checked before upload (50MB).

export function isVideoAsset(asset) {
  const mime = asset?.mimeType || '';
  return (
    mime.startsWith('video') ||
    /\.(mp4|mov|webm)$/i.test(asset?.fileName || asset?.uri || '')
  );
}

function getImageSize(uri) {
  return new Promise((resolve) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), () => resolve(null));
  });
}

// Downscale + recompress an image. Returns a normalized entry ready for the
// wizard's media list, or null when the platform can't manipulate the file (web
// / unknown format / failure) — the caller then keeps the original untouched.
export async function compressImage(uri, { fileName = 'evidence.jpg' } = {}) {
  if (Platform.OS === 'web') return null;
  try {
    const size = await getImageSize(uri);
    const actions = [];
    if (size && Math.max(size.width, size.height) > IMAGE_MAX_WIDTH) {
      actions.push({ resize: { width: IMAGE_MAX_WIDTH } });
    }
    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: IMAGE_QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    if (result && result.uri) {
      return { uri: result.uri, fileName, mimeType: 'image/jpeg' };
    }
  } catch {
    // fall through — keep the original file
  }
  return null;
}

// Normalize a picker asset into the wizard's media entry { uri, fileName,
// mimeType } with sane defaults for web/edge cases.
export function toMediaEntry(asset) {
  return {
    uri: asset.uri,
    fileName: asset.fileName || (isVideoAsset(asset) ? 'evidence.mp4' : 'evidence.jpg'),
    mimeType: asset.mimeType || (isVideoAsset(asset) ? 'video/mp4' : 'image/jpeg'),
  };
}