import os
import re
import io
import json
import base64
import time
import hashlib
import asyncio
from typing import Optional, List, Dict, Any, Tuple
from collections import OrderedDict
import httpx
from PIL import Image

from taxonomy import TAXONOMY, VALID_CATEGORY_IDS, CONFIDENCE_THRESHOLD

# --- In-Memory Cache (LRU + TTL) ---


class SimpleCache:
    def __init__(self, maxsize: int = 500, ttl_seconds: int = 3600):
        self.maxsize = maxsize
        self.ttl = ttl_seconds
        self.cache: OrderedDict[str,
                                Tuple[Dict[str, Any], float]] = OrderedDict()

    def get(self, key: str) -> Optional[Dict[str, Any]]:
        if key in self.cache:
            val, expiry = self.cache[key]
            if time.time() < expiry:
                self.cache.move_to_end(key)
                return val
            else:
                del self.cache[key]
        return None

    def set(self, key: str, value: Dict[str, Any]):
        if key in self.cache:
            del self.cache[key]
        elif len(self.cache) >= self.maxsize:
            self.cache.popitem(last=False)
        self.cache[key] = (value, time.time() + self.ttl)

# --- Per-User Rate Limiter ---


class SimpleRateLimiter:
    def __init__(self, max_requests: int = 20, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window = window_seconds
        self.records: Dict[str, List[float]] = {}

    def is_allowed(self, user_key: str) -> bool:
        if not user_key:
            return True
        now = time.time()
        timestamps = self.records.get(user_key, [])
        valid = [t for t in timestamps if now - t < self.window]
        if len(valid) >= self.max_requests:
            self.records[user_key] = valid
            return False
        valid.append(now)
        self.records[user_key] = valid
        return True


_cache = SimpleCache(maxsize=500, ttl_seconds=3600)
_rate_limiter = SimpleRateLimiter(max_requests=20, window_seconds=60)


def get_poster_frame_url(media_url: str) -> str:
    """If media_url is a video, derive the poster frame image URL where possible."""
    url = media_url.strip()
    if "cloudinary.com" in url and ("/video/upload/" in url):
        base = re.sub(r"\.(mp4|mov|avi|mkv|webm)$",
                      ".jpg", url, flags=re.IGNORECASE)
        if "/video/upload/" in base and "/so_" not in base:
            base = base.replace("/video/upload/", "/video/upload/so_0/")
        return base
    return url


async def prepare_image(media_input: str) -> Tuple[Optional[str], str]:
    """
    Downloads or decodes an image, resizes it to max 768px on the longest edge,
    and returns (base64_data, mime_type).
    """
    url_or_data = get_poster_frame_url(media_input)
    img_bytes: Optional[bytes] = None
    mime_type = "image/jpeg"

    if url_or_data.startswith("http://") or url_or_data.startswith("https://"):
        try:
            async with httpx.AsyncClient(timeout=3.5) as client:
                res = await client.get(url_or_data)
                if res.status_code == 200:
                    img_bytes = res.content
                    content_type = res.headers.get("content-type", "")
                    if "png" in content_type:
                        mime_type = "image/png"
                    elif "webp" in content_type:
                        mime_type = "image/webp"
        except Exception:
            return None, mime_type

    elif url_or_data.startswith("data:image/"):
        try:
            header, encoded = url_or_data.split(",", 1)
            if "png" in header:
                mime_type = "image/png"
            elif "webp" in header:
                mime_type = "image/webp"
            img_bytes = base64.b64decode(encoded)
        except Exception:
            return None, mime_type
    else:
        # Attempt raw base64 decode
        try:
            img_bytes = base64.b64decode(url_or_data)
        except Exception:
            return None, mime_type

    if not img_bytes:
        return None, mime_type

    # Resize to ~512px keeping aspect ratio for fast vision inference
    try:
        image = Image.open(io.BytesIO(img_bytes))
        if image.mode in ("RGBA", "P"):
            image = image.convert("RGB")
        image.thumbnail((512, 512), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        image.save(out, format="JPEG", quality=75)
        b64_str = base64.b64encode(out.getvalue()).decode("utf-8")
        return b64_str, "image/jpeg"
    except Exception:
        return None, mime_type


def _score_category(text: str, keywords: List[str]) -> float:
    normalized = text.lower()
    score = 0.0
    for kw in keywords:
        pattern = r"\b" + re.escape(kw.lower()) + r"\b"
        matches = len(re.findall(pattern, normalized))
        if matches > 0:
            score += matches * 0.5
        elif kw.lower() in normalized:
            score += 0.25
    return score


def _fallback_keyword_classifier(description: Optional[str]) -> Dict[str, Any]:
    """
    Fallback when Gemini API is down, rate-limited, or key is missing.
    Matches keywords in description against canonical TAXONOMY.
    If no match or low confidence, returns no suggestion.
    """
    desc = (description or "").strip()
    if not desc:
        return {
            "category": None,
            "confidence": 0.0,
            "alternatives": [],
            "threshold": CONFIDENCE_THRESHOLD,
        }

    scores: Dict[str, float] = {}
    for cat in TAXONOMY:
        cat_id = cat["id"]
        cat_name = cat["name"]
        keywords = cat["keywords"]

        score = _score_category(desc, keywords)
        if cat_name.lower() in desc.lower():
            score += 1.0
        scores[cat_id] = score

    sorted_cats = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    top_cat, top_score = sorted_cats[0]

    if top_score >= 0.5:
        confidence = min(0.95, round(0.60 + min(top_score * 0.15, 0.35), 2))
        alts = [
            cat_id for cat_id, s in sorted_cats[1:3]
            if s > 0
        ]
        return {
            "category": top_cat,
            "confidence": confidence,
            "alternatives": alts,
            "threshold": CONFIDENCE_THRESHOLD,
        }

    # Low/no match -> no suggestion
    return {
        "category": None,
        "confidence": 0.0,
        "alternatives": [],
        "threshold": CONFIDENCE_THRESHOLD,
    }


def _validate_and_normalize_category(
    raw_category: Any,
    raw_confidence: Any,
    raw_alternatives: Any,
) -> Dict[str, Any]:
    """
    Validates model output strictly against the 13 canonical categories.
    Clamps confidence to [0, 1].
    Drops suggestion if category is 'none', not in taxonomy, or confidence < CONFIDENCE_THRESHOLD.
    """
    cat_str = str(raw_category or "").strip().lower()
    if not cat_str or cat_str == "none":
        return {
            "category": None,
            "confidence": 0.0,
            "alternatives": [],
            "threshold": CONFIDENCE_THRESHOLD,
        }

    matched_cat_id: Optional[str] = None
    for cat in TAXONOMY:
        if cat_str == cat["id"].lower() or cat_str == cat["name"].lower():
            matched_cat_id = cat["id"]
            break

    if not matched_cat_id:
        return {
            "category": None,
            "confidence": 0.0,
            "alternatives": [],
            "threshold": CONFIDENCE_THRESHOLD,
        }

    try:
        conf = float(raw_confidence)
    except (ValueError, TypeError):
        conf = 0.0
    conf = max(0.0, min(1.0, round(conf, 2)))

    if conf < CONFIDENCE_THRESHOLD:
        return {
            "category": None,
            "confidence": conf,
            "alternatives": [],
            "threshold": CONFIDENCE_THRESHOLD,
        }

    # Normalize alternatives (up to 2 canonical taxonomy names/ids)
    alternatives: List[str] = []
    if isinstance(raw_alternatives, list):
        for alt in raw_alternatives:
            alt_name = ""
            if isinstance(alt, dict):
                alt_name = str(alt.get("category", "")).strip().lower()
            elif isinstance(alt, str):
                alt_name = alt.strip().lower()

            if not alt_name or alt_name == "none":
                continue

            for cat in TAXONOMY:
                if alt_name == cat["id"].lower() or alt_name == cat["name"].lower():
                    if cat["id"] != matched_cat_id and cat["id"] not in alternatives:
                        alternatives.append(cat["id"])
                    break
            if len(alternatives) >= 2:
                break

    return {
        "category": matched_cat_id,
        "confidence": conf,
        "alternatives": alternatives,
        "threshold": CONFIDENCE_THRESHOLD,
    }


async def _call_gemini_api(
    api_key: str,
    model: str,
    b64_image: Optional[str],
    mime_type: str,
    description: str,
    timeout_seconds: float,
) -> Dict[str, Any]:
    """
    Calls Google Gemini REST API using generateContent with JSON response schema.
    Retries once on 429 quota error. Hard timeout enforced.
    """
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

    taxonomy_list_str = "\n".join(
        [f'- "{cat["id"]}": {cat["name"]} (e.g. {", ".join(cat["keywords"][:4])})' for cat in TAXONOMY]
    )

    prompt_text = (
        "You are an automated civic issue classifier for municipal governance.\n"
        "Examine the photo/frame and citizen description.\n"
        f"Citizen Description: \"{description or 'No description provided'}\"\n\n"
        "Classify the issue strictly into ONE of the following 13 municipal categories:\n"
        f"{taxonomy_list_str}\n\n"
        "If the image does not represent a civic/public municipal problem (e.g., personal selfie, food, indoor pet, screenshot, irrelevant object) or is too unclear, return \"none\".\n\n"
        "Return structured JSON with keys:\n"
        "- category: exact taxonomy id or \"none\"\n"
        "- confidence: number between 0.0 and 1.0\n"
        "- alternatives: array of up to 2 other plausible taxonomy ids"
    )

    parts: List[Dict[str, Any]] = [{"text": prompt_text}]
    if b64_image:
        parts.append({
            "inline_data": {
                "mime_type": mime_type,
                "data": b64_image,
            }
        })

    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": 0.0,
            "response_mime_type": "application/json",
            "response_schema": {
                "type": "OBJECT",
                "properties": {
                    "category": {"type": "STRING"},
                    "confidence": {"type": "NUMBER"},
                    "alternatives": {
                        "type": "ARRAY",
                        "items": {"type": "STRING"},
                    },
                },
                "required": ["category", "confidence"],
            },
        },
    }

    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        # Attempt request with one retry on 429
        for attempt in range(2):
            res = await client.post(url, json=payload)
            if res.status_code == 429:
                if attempt == 0:
                    await asyncio.sleep(0.6)
                    continue
                else:
                    # 429 quota exhausted after retry -> return no suggestion
                    return {
                        "category": None,
                        "confidence": 0.0,
                        "alternatives": [],
                        "threshold": CONFIDENCE_THRESHOLD,
                    }

            res.raise_for_status()
            data = res.json()
            candidates = data.get("candidates", [])
            if not candidates:
                return {
                    "category": None,
                    "confidence": 0.0,
                    "alternatives": [],
                    "threshold": CONFIDENCE_THRESHOLD,
                }

            text_content = candidates[0].get("content", {}).get(
                "parts", [{}])[0].get("text", "{}")
            parsed = json.loads(text_content)
            print(f"[classify_media] Gemini raw parsed output: {parsed}")
            return _validate_and_normalize_category(
                parsed.get("category"),
                parsed.get("confidence"),
                parsed.get("alternatives", []),
            )

    return {
        "category": None,
        "confidence": 0.0,
        "alternatives": [],
        "threshold": CONFIDENCE_THRESHOLD,
    }


async def classify_media(
    media_url: str,
    description: Optional[str] = None,
    user_id: Optional[str] = None,
    timeout_seconds: float = 25.0,
) -> Dict[str, Any]:
    """
    Main classifier entrypoint. Checks cache, rate limits, calls Gemini with 768px resized
    image, and falls back to keyword matching if key is missing or service is down.
    """
    if not media_url or not media_url.strip():
        raise ValueError("mediaUrl is required")

    clean_url = media_url.strip()
    clean_desc = (description or "").strip()

    # Per-user rate limit check
    if user_id and not _rate_limiter.is_allowed(user_id):
        # If rate-limited, fall back to keyword matching without consuming external quota
        return _fallback_keyword_classifier(clean_desc)

    # In-memory cache lookup
    cache_key = hashlib.md5(
        f"{clean_url}:{clean_desc}".encode("utf-8")).hexdigest()
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    gemini_key = os.getenv("GEMINI_API_KEY")
    gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    if not gemini_key:
        # Fallback when key is missing: keyword match on description
        result = _fallback_keyword_classifier(clean_desc)
        _cache.set(cache_key, result)
        return result

    # Resize image to max 768px
    try:
        b64_image, mime_type = await prepare_image(clean_url)
    except Exception:
        b64_image = None
        mime_type = "image/jpeg"

    print(
        f"[classify_media] Key present: {bool(gemini_key)}, Model: {gemini_model}, b64 len: {len(b64_image) if b64_image else 0}")

    # Keep the individual HTTP timeout just inside the total request budget so
    # the service can return its fallback before the caller's deadline.
    total_timeout = max(1.0, float(timeout_seconds))
    request_timeout = max(1.0, total_timeout - 1.0)

    # Call Gemini API with a hard, caller-provided timeout.
    try:
        result = await asyncio.wait_for(
            _call_gemini_api(
                api_key=gemini_key,
                model=gemini_model,
                b64_image=b64_image,
                mime_type=mime_type,
                description=clean_desc,
                timeout_seconds=request_timeout,
            ),
            timeout=total_timeout,
        )
    except Exception as e:
        print(
            "[classify_media] Gemini exception: "
            f"{type(e).__name__} after up to {total_timeout:.1f}s: {e}"
        )
        # Fallback when API is down or times out: keyword match on description
        result = _fallback_keyword_classifier(clean_desc)
        return result

    if result and result.get("category"):
        _cache.set(cache_key, result)
    return result
