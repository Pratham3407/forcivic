const { upload, MAX_IMAGE_MB, MAX_VIDEO_MB, MAX_MEDIA_FILES } = require('../middleware/upload');
const { fail } = require('../utils/validation');
const { sniffMediaType } = require('../utils/mediaSniff');
const {
  storageMode,
  cloudinaryUsable,
  ensureUploadsDir,
  uploadToCloudinary,
  uploadToLocal,
  destroyUploaded,
  videoThumbnailUrl,
} = require('../utils/mediaStorage');

// The declared mimetype must be one of these, AND the file's actual content
// (magic bytes) must belong to the same category (image vs video). The
// filename extension is never used for storage decisions.
const ALLOWED_MIME = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'video/mp4': 'video',
  'video/quicktime': 'video',
  'video/webm': 'video',
};

// Validates one file: declared mimetype whitelist, content sniffing (category
// must match), then the per-category size cap. Returns { ok } or the standard
// { ok:false, status, code, message } error fragment.
function validateFile(file) {
  const claimed = ALLOWED_MIME[file.mimetype];
  if (!claimed) {
    return { ok: false, status: 400, code: 'INVALID_MEDIA_TYPE', message: `Unsupported file type: ${file.mimetype}` };
  }
  const sniffed = sniffMediaType(file.buffer);
  if (!sniffed) {
    return { ok: false, status: 400, code: 'INVALID_MEDIA_TYPE', message: 'Could not detect a supported media format in the file content' };
  }
  if (sniffed.type !== claimed) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_MEDIA_TYPE',
      message: `File content (${sniffed.mimeType}) does not match the declared type (${file.mimetype})`,
    };
  }
  const limitBytes = (sniffed.type === 'image' ? MAX_IMAGE_MB : MAX_VIDEO_MB) * 1024 * 1024;
  if (file.size > limitBytes) {
    const limitMb = sniffed.type === 'image' ? MAX_IMAGE_MB : MAX_VIDEO_MB;
    return { ok: false, status: 413, code: 'FILE_TOO_LARGE', message: `${sniffed.type} files must be ${limitMb} MB or smaller` };
  }
  return { ok: true, type: sniffed.type, mimeType: sniffed.mimeType };
}

// @desc    Upload evidence media (photos/videos) for an issue
// @route   POST /api/v1/media
// @access  Protected (civilian)
const uploadMedia = async (req, res, next) => {
  const uploaded = []; // assets stored so far, for rollback on partial failure
  try {
    // Production storage requested but unconfigured → clear failure, never a
    // silent fallback to the local filesystem.
    if (storageMode() === 'cloudinary' && !cloudinaryUsable()) {
      return fail(
        res,
        503,
        'MEDIA_STORAGE_UNAVAILABLE',
        'Cloudinary media storage is not configured (MEDIA_STORAGE=cloudinary requires a valid CLOUDINARY_URL).'
      );
    }

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return fail(res, 400, 'NO_FILES', 'No media files provided');
    }
    if (files.length > MAX_MEDIA_FILES) {
      return fail(res, 400, 'TOO_MANY_FILES', `Maximum ${MAX_MEDIA_FILES} files per upload`);
    }

    // Validate every file first — one bad file rejects the whole request so we
    // never silently drop evidence.
    const checks = files.map((file) => validateFile(file));
    for (const check of checks) {
      if (!check.ok) {
        return fail(res, check.status, check.code, check.message);
      }
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    if (storageMode() === 'local') ensureUploadsDir();

    const results = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const check = checks[i];
      const stored =
        storageMode() === 'cloudinary'
          ? await uploadToCloudinary(file.buffer, check.mimeType, check.type)
          : await uploadToLocal(file.buffer, check.mimeType, baseUrl);
      uploaded.push({ ...stored, type: check.type });
      results.push({
        type: check.type,
        url: stored.url,
        mimeType: check.mimeType,
        filename: file.originalname || 'evidence',
        size: file.size,
        publicId: stored.publicId,
        storage: stored.storage,
        // Videos get a first-frame poster (Cloudinary image pipeline) and, for
        // Cloudinary storage, their duration in seconds; images and local-mode
        // videos have neither. Consumers render the poster + a play badge in
        // feeds and a real player in the issue detail page.
        thumbnailUrl: check.type === 'video' ? videoThumbnailUrl(stored) : null,
        duration: check.type === 'video' ? stored.duration ?? null : null,
      });
    }

    res.status(201).json({ files: results });
  } catch (error) {
    // A multi-file request that fails partway must not leave orphaned assets
    // (Cloudinary uploads or local files) behind — roll back best-effort.
    try {
      await destroyUploaded(uploaded);
    } catch (cleanupError) {
      console.error('[Media] rollback failed:', cleanupError.message);
    }
    next(error);
  }
};

module.exports = { uploadMedia, upload };