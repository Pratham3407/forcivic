import pytest
from fastapi.testclient import TestClient
import sys
import os
import asyncio
from unittest.mock import AsyncMock, patch

# Ensure parent directory is in python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from main import app
from taxonomy import VALID_CATEGORY_IDS, CONFIDENCE_THRESHOLD
import classifier

client = TestClient(app)

def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["supportedCategories"] == 13
    assert data["confidenceThreshold"] == CONFIDENCE_THRESHOLD

def test_suggest_category_missing_media_url():
    payload = {
        "mediaUrl": "",
        "description": "Missing media",
    }
    res = client.post("/suggest-category", json=payload)
    assert res.status_code == 400

def test_suggest_category_valid_gemini_output(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "mock_gemini_key")
    classifier._cache.cache.clear()

    # Mock prepare_image to avoid network download in CI
    async def mock_prepare(url):
        return ("base64sampledata", "image/jpeg")
    monkeypatch.setattr(classifier, "prepare_image", mock_prepare)

    # Mock _call_gemini_api returning valid taxonomy
    async def mock_call_gemini(*args, **kwargs):
        return {
            "category": "roads_infra",
            "confidence": 0.92,
            "alternatives": ["traffic_parking"],
            "threshold": CONFIDENCE_THRESHOLD,
        }
    monkeypatch.setattr(classifier, "_call_gemini_api", mock_call_gemini)

    payload = {
        "mediaUrl": "https://example.com/pothole.jpg",
        "description": "Large pothole in middle of street",
    }
    res = client.post("/suggest-category", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["category"] == "roads_infra"
    assert data["confidence"] == 0.92
    assert "traffic_parking" in data["alternatives"]
    assert data["threshold"] == CONFIDENCE_THRESHOLD

def test_suggest_category_hallucinated_category_rejected(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "mock_gemini_key")
    classifier._cache.cache.clear()

    # Test server-side validation rejecting hallucinated/invalid category
    result = classifier._validate_and_normalize_category(
        raw_category="alien_invasion_landing",
        raw_confidence=0.99,
        raw_alternatives=["mythical_creature", "roads_infra"],
    )
    assert result["category"] is None
    assert result["confidence"] == 0.0
    assert result["alternatives"] == []

def test_suggest_category_low_confidence_dropped():
    # Below CONFIDENCE_THRESHOLD (0.60) must drop suggestion
    result = classifier._validate_and_normalize_category(
        raw_category="roads_infra",
        raw_confidence=0.45,
        raw_alternatives=["traffic_parking"],
    )
    assert result["category"] is None
    assert result["confidence"] == 0.45
    assert result["alternatives"] == []

def test_suggest_category_none_civic_photo_dropped():
    # 'none' classification must drop suggestion
    result = classifier._validate_and_normalize_category(
        raw_category="none",
        raw_confidence=0.85,
        raw_alternatives=[],
    )
    assert result["category"] is None
    assert result["confidence"] == 0.0

def test_gemini_429_quota_retry_and_exhaustion(monkeypatch):
    call_count = 0

    class MockResponse:
        status_code = 429
        def raise_for_status(self):
            raise Exception("429 Too Many Requests")

    class MockHttpClient:
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def post(self, *args, **kwargs):
            nonlocal call_count
            call_count += 1
            return MockResponse()

    monkeypatch.setattr(classifier.httpx, "AsyncClient", lambda **kw: MockHttpClient())

    # Mock sleep to run fast
    async def fast_sleep(sec):
        pass
    monkeypatch.setattr(classifier.asyncio, "sleep", fast_sleep)

    result = asyncio.run(
        classifier._call_gemini_api(
            api_key="key",
            model="gemini-1.5-flash",
            b64_image=None,
            mime_type="image/jpeg",
            description="overflowing garbage",
        )
    )
    # Verifies retry took place (attempt 1 and attempt 2)
    assert call_count == 2
    # Then returns no suggestion without crashing
    assert result["category"] is None

def test_gemini_timeout_fallback(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "mock_key")
    classifier._cache.cache.clear()

    async def slow_gemini(*args, **kwargs):
        await asyncio.sleep(2.0)
        return {"category": "roads_infra", "confidence": 0.95}

    async def mock_prepare(url):
        return ("base64sampledata", "image/jpeg")

    monkeypatch.setattr(classifier, "prepare_image", mock_prepare)
    monkeypatch.setattr(classifier, "_call_gemini_api", slow_gemini)

    # Calling with timeout 0.05s triggers TimeoutError and falls back to description keyword matching
    result = asyncio.run(
        classifier.classify_media(
            media_url="https://test.com/garbage_overflow.jpg",
            description="overflowing garbage bin and stinking waste dump",
            timeout_seconds=0.05,
        )
    )
    # Keyword fallback successfully matched 'garbage' -> sanitation_waste
    assert result["category"] == "sanitation_waste"
    assert result["confidence"] >= CONFIDENCE_THRESHOLD

def test_gemini_timeout_fallback_no_match(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "mock_key")
    classifier._cache.cache.clear()

    async def slow_gemini(*args, **kwargs):
        await asyncio.sleep(2.0)
        return {"category": "roads_infra", "confidence": 0.95}

    async def mock_prepare(url):
        return ("base64sampledata", "image/jpeg")

    monkeypatch.setattr(classifier, "prepare_image", mock_prepare)
    monkeypatch.setattr(classifier, "_call_gemini_api", slow_gemini)

    # Calling with non-civic description falls back to no suggestion
    result = asyncio.run(
        classifier.classify_media(
            media_url="https://test.com/photo.jpg",
            description="family dinner evening selfie",
            timeout_seconds=0.05,
        )
    )
    assert result["category"] is None
    assert result["confidence"] == 0.0

def test_missing_gemini_key_fallback(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    classifier._cache.cache.clear()

    # With civic keywords in description
    result1 = asyncio.run(
        classifier.classify_media(
            media_url="https://test.com/pothole.jpg",
            description="broken asphalt and huge pothole",
        )
    )
    assert result1["category"] == "roads_infra"
    assert result1["confidence"] >= CONFIDENCE_THRESHOLD

    # With irrelevant description -> returns no suggestion
    result2 = asyncio.run(
        classifier.classify_media(
            media_url="https://test.com/selfie.jpg",
            description="enjoying sunny weather",
        )
    )
    assert result2["category"] is None
    assert result2["confidence"] == 0.0

def test_video_poster_frame_derivation():
    url = "https://res.cloudinary.com/demo/video/upload/v12345/pothole_video.mp4"
    poster_url = classifier.get_poster_frame_url(url)
    assert poster_url.endswith(".jpg")
    assert "/so_0/" in poster_url

def test_in_memory_cache(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    classifier._cache.cache.clear()

    res1 = asyncio.run(
        classifier.classify_media(
            media_url="https://test.com/cache_test.jpg",
            description="overflowing garbage dump",
        )
    )
    assert res1["category"] == "sanitation_waste"

    # Mutate cache entry directly to verify res2 comes from cache
    cache_key = classifier.hashlib.md5(b"https://test.com/cache_test.jpg:overflowing garbage dump").hexdigest()
    classifier._cache.set(cache_key, {"category": "parks_green", "confidence": 0.99, "alternatives": [], "threshold": 0.60})

    res2 = asyncio.run(
        classifier.classify_media(
            media_url="https://test.com/cache_test.jpg",
            description="overflowing garbage dump",
        )
    )
    assert res2["category"] == "parks_green"

