// Magic-byte media type sniffing for the fixed set of allowed evidence formats
// (jpeg/png/webp/gif images, mp4/mov/webm videos). The client-claimed mimetype
// and filename extension are NEVER trusted for storage decisions — only the
// actual file content matters. Pure module: no deps, fully unit-testable.

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GIF_MAGIC = [0x47, 0x49, 0x46, 0x38]; // 'GIF8' (GIF87a / GIF89a)
const RIFF_MAGIC = [0x52, 0x49, 0x46, 0x46]; // 'RIFF'
const WEBP_MAGIC = [0x57, 0x45, 0x42, 0x50]; // 'WEBP' at offset 8
const FTYP_MAGIC = [0x66, 0x74, 0x79, 0x70]; // 'ftyp' at offset 4
const QT_BRAND = [0x71, 0x74, 0x20, 0x20]; // 'qt  ' at offset 8
const EBML_MAGIC = [0x1a, 0x45, 0xdf, 0xa3]; // Matroska/WebM

function bytesMatch(buffer, offset, magic) {
  if (!buffer || buffer.length < offset + magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (buffer[offset + i] !== magic[i]) return false;
  }
  return true;
}

// Returns { mimeType, type: 'image'|'video', ext } for a supported format, or
// null when the content is not one of the allowed evidence formats.
function sniffMediaType(buffer) {
  if (!buffer || buffer.length === 0) return null;
  if (bytesMatch(buffer, 0, JPEG_MAGIC)) return { mimeType: 'image/jpeg', type: 'image', ext: '.jpg' };
  if (bytesMatch(buffer, 0, PNG_MAGIC)) return { mimeType: 'image/png', type: 'image', ext: '.png' };
  if (bytesMatch(buffer, 0, GIF_MAGIC)) return { mimeType: 'image/gif', type: 'image', ext: '.gif' };
  if (bytesMatch(buffer, 0, RIFF_MAGIC) && bytesMatch(buffer, 8, WEBP_MAGIC)) {
    return { mimeType: 'image/webp', type: 'image', ext: '.webp' };
  }
  if (bytesMatch(buffer, 4, FTYP_MAGIC)) {
    return bytesMatch(buffer, 8, QT_BRAND)
      ? { mimeType: 'video/quicktime', type: 'video', ext: '.mov' }
      : { mimeType: 'video/mp4', type: 'video', ext: '.mp4' };
  }
  if (bytesMatch(buffer, 0, EBML_MAGIC)) return { mimeType: 'video/webm', type: 'video', ext: '.webm' };
  return null;
}

module.exports = { sniffMediaType };