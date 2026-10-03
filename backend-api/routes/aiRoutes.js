const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { suggestCategory } = require('../controllers/aiController');

// POST /api/v1/ai/suggest-category
router.post('/suggest-category', protect, suggestCategory);

module.exports = router;
