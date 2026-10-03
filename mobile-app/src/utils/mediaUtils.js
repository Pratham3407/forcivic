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

// Prepares a base64-encoded JPEG (max 768px) data URI for AI category classification.
// For photos, downscales via ImageManipulator with base64 enabled.
// For videos, captures the initial poster frame via expo-video-thumbnails first.
export async function getBase64ForAi(asset) {
  if (!asset || !asset.uri) return null;

  if (Platform.OS === 'web') {
    if (typeof asset.uri === 'string' && asset.uri.startsWith('data:image/')) {
      return asset.uri;
    }
    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  let imageUri = asset.uri;
  if (isVideoAsset(asset)) {
    try {
      const VideoThumbnails = require('expo-video-thumbnails');
      const { uri: thumbUri } = await VideoThumbnails.getThumbnailAsync(asset.uri, { time: 0 });
      if (thumbUri) imageUri = thumbUri;
    } catch {
      // Continue with original URI if thumbnail generation fails
    }
  }

  try {
    const result = await ImageManipulator.manipulateAsync(
      imageUri,
      [{ resize: { width: 768 } }],
      {
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );
    if (result && result.base64) {
      return `data:image/jpeg;base64,${result.base64}`;
    }
  } catch {
    // fall through to return null
  }

  return null;
}