const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const cloudinary = require('cloudinary').v2;
const { upload, MAX_IMAGE_MB, MAX_VIDEO_MB, MAX_MEDIA_FILES } = require('../middleware/upload');
const { fail } = require('../utils/validation');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

const ALLOWED_MIME = {
  'image/jpeg': ['image', '.jpg', '.jpeg'],
  'image/png': ['image', '.png'],
  'image/webp': ['image', '.webp'],
  'image/gif': ['image', '.gif'],
  'video/mp4': ['video', '.mp4'],
  'video/quicktime': ['video', '.mov'],
  'video/webm': ['video', '.webm'],
};
const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.mov', '.webm'];

const isCloudinaryConfigured = () => Boolean(process.env.CLOUDINARY_URL);

function ensureUploadsDir() {
  if (!isCloudinaryConfigured() && !fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function validateFile(file) {
  const mimeMeta = ALLOWED_MIME[file.mimetype];
  if (!mimeMeta) {
    return { ok: false, status: 400, code: 'INVALID_MEDIA_TYPE', message: `Unsupported file type: ${file.mimetype}` };
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTS.includes(ext)) {
    return { ok: false, status: 400, code: 'INVALID_MEDIA_TYPE', message: `Unsupported file extension: ${ext || '(none)'}` };
  }
  const type = mimeMeta[0];
  const limitBytes = (type === 'image' ? MAX_IMAGE_MB : MAX_VIDEO_MB) * 1024 * 1024;
  if (file.size > limitBytes) {
    const limitMb = type === 'image' ? MAX_IMAGE_MB : MAX_VIDEO_MB;
    return { ok: false, status: 413, code: 'FILE_TOO_LARGE', message: `${type} files must be ${limitMb} MB or smaller` };
  }
  return { ok: true, type };
}

async function uploadToCloudinary(file, type) {
  const base64 = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
  const result = await cloudinary.uploader.upload(base64, {
    resource_type: type === 'video' ? 'video' : 'image',
    folder: 'forlok/issues',
  });
  return result.secure_url;
}

async function uploadToLocal(file, baseUrl) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  await fs.promises.writeFile(path.join(UPLOADS_DIR, filename), file.buffer);
  return `${baseUrl}/uploads/${filename}`;
}

// @desc    Upload evidence media (photos/videos) for an issue
// @route   POST /api/v1/media
// @access  Protected (civilian)
const uploadMedia = async (req, res, next) => {
  try {
    ensureUploadsDir();
    const baseUrl = `${req.protocol}://${req.get('host')}`;

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return fail(res, 400, 'NO_FILES', 'No media files provided');
    }
    if (files.length > MAX_MEDIA_FILES) {
      return fail(res, 400, 'TOO_MANY_FILES', `Maximum ${MAX_MEDIA_FILES} files per upload`);
    }

    // Validate every file first — one bad file rejects the whole request so we
    // never silently drop evidence.
    for (const file of files) {
      const check = validateFile(file);
      if (!check.ok) {
        return fail(res, check.status, check.code, check.message);
      }
    }

    const results = [];
    for (const file of files) {
      const { type } = validateFile(file);
      let url;
      if (isCloudinaryConfigured()) {
        url = await uploadToCloudinary(file, type);
      } else {
        url = await uploadToLocal(file, baseUrl);
      }
      results.push({
        type,
        url,
        mimeType: file.mimetype,
        filename: file.originalname,
        size: file.size,
      });
    }

    res.status(201).json({ files: results });
  } catch (error) {
    next(error);
  }
};

module.exports = { uploadMedia, upload };
