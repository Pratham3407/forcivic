const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { uploadMedia, upload } = require('../controllers/mediaController');
const { MAX_MEDIA_FILES } = require('../middleware/upload');

// Evidence media uploads (multipart field name: "files", up to 6 files).
router.post('/', protect, authorize('civilian'), upload.array('files', MAX_MEDIA_FILES), uploadMedia);

module.exports = router;
