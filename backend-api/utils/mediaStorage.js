// Media storage adapter (Cloudinary vs local dev fallback). Mirrors the
// smsProvider.js seam pattern: the media controller only ever talks to this
// module, so tests can swap the Cloudinary SDK for a fake without touching
// controller logic. No credentials are ever hardcoded or exported — everything
// comes from env (CLOUDINARY_URL, MEDIA_STORAGE).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cloudinary = require('cloudinary').v2;

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

// Explicit storage mode: unset/'local' = development local-filesystem fallback;
// 'cloudinary' = production mode that fails fast when CLOUDINARY_URL is absent.
const MEDIA_STORAGE = String(process.env.MEDIA_STORAGE || 'local').toLowerCase();

// Delivery params appended to returned IMAGE urls (e.g. f_auto,q_auto). The
// stored Cloudinary original is never transformed — these are delivery-time
// optimizations only. Videos are returned untransformed. An explicitly empty
// value ('' in .env or env) disables the params.
const _rawParams = process.env.MEDIA_IMAGE_DELIVERY_PARAMS;
const IMAGE_DELIVERY_PARAMS = (_rawParams === undefined || _rawParams === null ? 'f_auto,q_auto' : String(_rawParams))
  .split(',')
  .map((p) => p.trim())
  .filter(Boolean);

const FOLDERS = { image: 'forlok/issues/images', video: 'forlok/issues/videos' };

// Explicit resource_type per category. 'auto' is intentionally not used: the
// category is already known from magic-byte sniffing, and an explicit type is
// deterministic (auto can route an image mislabeled as a video, etc.).
const RESOURCE_TYPES = { image: 'image', video: 'video' };

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
};

// cloudinary://api_key:api_secret@cloud_name  ->  { apiKey, apiSecret, cloudName }
function parseCloudinaryUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@([^/]+)$/.exec(raw.trim());
  return m ? { apiKey: m[1], apiSecret: m[2], cloudName: m[3] } : null;
}

function storageMode() {
  return MEDIA_STORAGE === 'cloudinary' ? 'cloudinary' : 'local';
}

function cloudinaryUsable() {
  return storageMode() === 'cloudinary' && Boolean(parseCloudinaryUrl(process.env.CLOUDINARY_URL));
}

// Fail-fast check for production media storage. Called at server startup and
// re-checked per request (route guard) so a missing/malformed CLOUDINARY_URL
// can never silently degrade to local storage.
function assertConfigured() {
  if (storageMode() !== 'cloudinary') return;
  const parsed = parseCloudinaryUrl(process.env.CLOUDINARY_URL);
  if (!parsed) {
    throw new Error(
      'MEDIA_STORAGE=cloudinary but CLOUDINARY_URL is missing or malformed ' +
        '(expected format: cloudinary://api_key:api_secret@cloud_name). ' +
        'Set a valid CLOUDINARY_URL or switch MEDIA_STORAGE back to local.'
    );
  }
  cloudinary.config({ cloudinary_url: process.env.CLOUDINARY_URL });
  const cfg = cloudinary.config();
  if (!cfg.cloud_name || !cfg.api_key || !cfg.api_secret) {
    throw new Error('Cloudinary configuration is incomplete — cloud_name/api_key/api_secret could not be resolved from CLOUDINARY_URL.');
  }
}

function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

// Pure upload-option builder: separate logical folders per type and a unique
// server-generated public_id so no upload can overwrite another citizen's media.
function buildUploadOptions(type) {
  return {
    folder: FOLDERS[type] || 'forlok/issues',
    resource_type: RESOURCE_TYPES[type] || 'auto',
    public_id: crypto.randomUUID(),
    secure: true,
  };
}

function withDeliveryParams(url) {
  if (!url || IMAGE_DELIVERY_PARAMS.length === 0) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${IMAGE_DELIVERY_PARAMS.join(',')}`;
}

// H.264 delivery for Cloudinary videos. Phones record HEVC (hvc1) by default;
// many Android devices have no HEVC decoder, so a stored hvc1 URL would fail
// to play. This injects a `vc_h264` delivery transform (video codec → H.264,
// transcoded on the fly and cached by Cloudinary) — the stored original is
// never re-encoded. Idempotent: already-transformed URLs pass through.
const VIDEO_DELIVERY_TRANSFORM = 'vc_h264';

function withH264Delivery(url) {
  if (!url || typeof url !== 'string') return url;
  const [base, query] = url.split('?');
  const idx = base.indexOf('/video/upload/');
  if (idx === -1) return url;
  const after = base.slice(idx + '/video/upload/'.length);
  if (after.startsWith(`${VIDEO_DELIVERY_TRANSFORM}/`)) return url;
  return `${base.slice(0, idx)}/video/upload/${VIDEO_DELIVERY_TRANSFORM}/${after}${query ? `?${query}` : ''}`;
}

// Playable URL for a stored video item: H.264 delivery for Cloudinary videos,
// the original URL for local-mode files (already H.264-compatible).
function videoDeliveryUrl(item) {
  if (!item || item.type !== 'video' || item.storage !== 'cloudinary' || !item.url) return null;
  return withH264Delivery(item.url);
}

// Poster/thumbnail URL for a Cloudinary video: Cloudinary serves the video's
// first frame as a still when the video's public_id is requested with a .jpg
// format through the video pipeline (the image pipeline 404s video-type
// assets). Built from the stored secure_url (no config re-read). Handles URLs
// that carry a format suffix (.mp4/.mov/.webm) or delivery transforms — the
// public_id is extracted after the /v<timestamp>/ segment and re-served as
// <publicId>.jpg. Local mode has no transcoding, so videos get no thumbnail.
function videoThumbnailUrl(item) {
  if (!item || item.type !== 'video' || item.storage !== 'cloudinary' || !item.url) return null;
  const base = item.url.split('?')[0];
  const idx = base.indexOf('/video/upload/');
  if (idx === -1) return null;
  const after = base.slice(idx + '/video/upload/'.length); // [transforms/]v<ts>/<publicId>[.ext]
  const versionMatch = /(^|\/)v\d+\//.exec(after);
  if (!versionMatch) return null;
  const versionSegment = versionMatch[0].replace(/^\//, ''); // "v<ts>/"
  const afterVersion = after.slice(versionMatch.index + versionMatch[0].length);
  const publicId = afterVersion.replace(/\.[a-zA-Z0-9]{2,5}$/, ''); // strip .mp4/.mov/.webm
  return withDeliveryParams(`${base.slice(0, idx)}/video/upload/${versionSegment}${publicId}.jpg`);
}

async function uploadToCloudinary(buffer, mimeType, type) {
  const options = buildUploadOptions(type);
  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, res) => (err ? reject(err) : resolve(res)));
    stream.end(buffer);
  });
  // Images get delivery params; videos get an H.264 delivery transform so they
  // play on devices without an HEVC decoder. Stored originals are untouched.
  const url = type === 'image' ? withDeliveryParams(result.secure_url) : withH264Delivery(result.secure_url);
  // Cloudinary reports video duration (seconds) on upload; images have none.
  const duration =
    type === 'video' && Number.isFinite(Number(result.duration)) ? Number(result.duration) : null;
  return { url, publicId: result.public_id, storage: 'cloudinary', duration };
}

async function uploadToLocal(buffer, mimeType, baseUrl) {
  const ext = EXT_BY_MIME[mimeType] || '.bin';
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  await fs.promises.writeFile(path.join(UPLOADS_DIR, filename), buffer);
  return { url: `${baseUrl}/uploads/${filename}`, publicId: filename, storage: 'local' };
}

// Best-effort rollback of partially-uploaded assets. Never throws — a cleanup
// failure is logged and swallowed so the original request error surfaces.
async function destroyUploaded(items) {
  for (const item of items || []) {
    try {
      if (item && item.storage === 'cloudinary' && item.publicId) {
        await cloudinary.uploader.destroy(item.publicId, {
          resource_type: item.type === 'video' ? 'video' : 'image',
        });
      } else if (item && item.storage === 'local' && item.publicId) {
        await fs.promises.unlink(path.join(UPLOADS_DIR, item.publicId));
      }
    } catch (err) {
      console.error(`[Media] cleanup failed for ${item.publicId}: ${err.message}`);
    }
  }
}

module.exports = {
  storageMode,
  cloudinaryUsable,
  assertConfigured,
  ensureUploadsDir,
  buildUploadOptions,
  withDeliveryParams,
  withH264Delivery,
  videoThumbnailUrl,
  videoDeliveryUrl,
  uploadToCloudinary,
  uploadToLocal,
  destroyUploaded,
  UPLOADS_DIR,
};