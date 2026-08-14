const multer = require('multer');

// Global per-file cap = the largest allowed category (video). Per-category
// limits (image vs video) are enforced in the controller so the error is
// precise. Files are buffered in memory — fine for demo-scale uploads.
const MAX_IMAGE_MB = parseInt(process.env.MEDIA_MAX_IMAGE_MB || '5', 10);
const MAX_VIDEO_MB = parseInt(process.env.MEDIA_MAX_VIDEO_MB || '50', 10);
const MAX_MEDIA_FILES = parseInt(process.env.MEDIA_MAX_FILES || '6', 10);

const globalCapBytes = Math.max(MAX_IMAGE_MB, MAX_VIDEO_MB) * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: globalCapBytes, files: MAX_MEDIA_FILES },
});

module.exports = { upload, MAX_IMAGE_MB, MAX_VIDEO_MB, MAX_MEDIA_FILES };
