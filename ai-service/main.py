import os
from dotenv import load_dotenv

# Load environment variables from .env
load_dotenv()

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional, List, Union, Dict, Any
import uvicorn

from taxonomy import VALID_CATEGORY_IDS, CONFIDENCE_THRESHOLD
from classifier import classify_media


def get_classification_timeout_seconds() -> float:
    """Stay below the backend's 25-second upstream deadline."""
    try:
        configured = float(os.getenv("GEMINI_TIMEOUT_SECONDS", "20"))
    except ValueError:
        configured = 20.0
    return min(23.0, max(1.0, configured))


app = FastAPI(
    title="ForLok AI Service",
    description="Microservice for civic issue duplicate detection and category recommendation",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from typing import Optional, List, Union, Dict, Any

class SuggestCategoryRequest(BaseModel):
    mediaUrl: str = Field(..., description="URL of the uploaded photo or video")
    description: Optional[str] = Field(None, description="Optional citizen description")
    userId: Optional[str] = Field(None, description="Optional citizen user ID for rate limiting")

class SuggestCategoryResponse(BaseModel):
    category: Optional[str] = None
    confidence: float = 0.0
    alternatives: List[Union[str, Dict[str, Any]]] = []
    threshold: float = CONFIDENCE_THRESHOLD

@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "ForLok AI Service",
        "supportedCategories": len(VALID_CATEGORY_IDS),
        "confidenceThreshold": CONFIDENCE_THRESHOLD,
    }

@app.post(
    "/suggest-category",
    response_model=SuggestCategoryResponse,
    status_code=status.HTTP_200_OK,
)
async def suggest_category(payload: SuggestCategoryRequest):
    if not payload.mediaUrl or not payload.mediaUrl.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="mediaUrl cannot be empty",
        )

    try:
        result = await classify_media(
            media_url=payload.mediaUrl,
            description=payload.description,
            # The backend allows 25 seconds for this service. The prior 8.5s
            # deadline cancelled otherwise healthy Gemini requests prematurely.
            timeout_seconds=get_classification_timeout_seconds(),
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Classification failed",
        )

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
