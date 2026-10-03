const AI_SERVICE_DEFAULT_URL = 'http://127.0.0.1:8000';

const suggestCategory = async (req, res, next) => {
  const { mediaUrl, description } = req.body || {};

  if (!mediaUrl || typeof mediaUrl !== 'string' || !mediaUrl.trim()) {
    return res.status(400).json({
      error: {
        code: 'INVALID_PARAMETERS',
        message: 'mediaUrl is required and must be a non-empty string',
        requestId: req.requestId || null,
      },
    });
  }

  const aiServiceUrl = process.env.AI_SERVICE_URL || AI_SERVICE_DEFAULT_URL;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const upstreamRes = await fetch(`${aiServiceUrl.replace(/\/+$/, '')}/suggest-category`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': req.requestId || '',
      },
      body: JSON.stringify({
        mediaUrl: mediaUrl.trim(),
        description: typeof description === 'string' ? description.trim() : undefined,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!upstreamRes.ok) {
      // Failures return "no suggestion", never a 5xx to the client
      return res.status(200).json({
        category: null,
        confidence: 0,
        alternatives: [],
        threshold: 0.60,
      });
    }

    const payload = await upstreamRes.json();
    return res.status(200).json({
      category: payload.category ?? null,
      confidence: typeof payload.confidence === 'number' ? payload.confidence : 0,
      alternatives: Array.isArray(payload.alternatives) ? payload.alternatives : [],
      threshold: typeof payload.threshold === 'number' ? payload.threshold : 0.60,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    // Upstream failures or timeouts return "no suggestion", never a 5xx to the client
    return res.status(200).json({
      category: null,
      confidence: 0,
      alternatives: [],
      threshold: 0.60,
    });
  }
};

module.exports = {
  suggestCategory,
};
