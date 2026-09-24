// Single source of truth for the evidence/capture policy. These options are
// built HERE so no screen constructs its own picker config, and the constants
// are shared with post-pick compression (mediaUtils) so capture quality and
// upload quality can never drift or stack.
//
// Values chosen:
// - IMAGE_MAX_WIDTH = 1280: a 1280px long edge keeps enough detail to judge an
//   issue while cutting a 4K/1080p capture down to a few hundred KB — far under
//   the backend's 5MB image cap.
// - IMAGE_QUALITY = 0.7: capture and compression both encode at this ONE
//   quality, so a downscaled re-encode is never a second, lower-quality pass.
//   0.7 JPEG at 1280px is visually clean and well within the upload limit.
// - MAX_VIDEO_SECONDS = 60 + MAX_VIDEO_SIZE_BYTES (50MB): the picker caps
//   recording length, and every picked video is ALSO size-checked before any
//   upload (a 60s 1080p clip can exceed 50MB well within the duration cap).
//   The backend's FILE_TOO_LARGE mapping stays as the server-side fallback.

export const IMAGE_MAX_WIDTH = 1280;
export const IMAGE_QUALITY = 0.7;
export const MAX_VIDEO_SECONDS = 60;
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;

export const MEDIA_TYPES = {
  PHOTOS: ['images'],
  VIDEOS: ['videos'],
  ALL: ['images', 'videos'],
};

// Options for the OS-camera flow. `kind` is 'photos' | 'videos'.
export function cameraOptions(kind) {
  if (kind === 'videos') {
    return {
      mediaTypes: MEDIA_TYPES.VIDEOS,
      quality: IMAGE_QUALITY,
      videoMaxDuration: MAX_VIDEO_SECONDS,
    };
  }
  return { mediaTypes: MEDIA_TYPES.PHOTOS, quality: IMAGE_QUALITY };
}

// Options for the gallery flow. `kind` is 'photos' | 'videos' | 'gallery'
// (default; mixed). The web fallback uses 'photos'/'videos' to keep the
// browser file input restricted to the same media the native capture allows.
export function libraryOptions(kind = 'gallery', { selectionLimit } = {}) {
  const mediaTypes =
    kind === 'photos' ? MEDIA_TYPES.PHOTOS : kind === 'videos' ? MEDIA_TYPES.VIDEOS : MEDIA_TYPES.ALL;
  return {
    mediaTypes,
    allowsMultipleSelection: true,
    ...(selectionLimit ? { selectionLimit } : {}),
    quality: IMAGE_QUALITY,
  };
}