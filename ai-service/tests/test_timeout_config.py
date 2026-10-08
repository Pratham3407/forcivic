import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from main import get_classification_timeout_seconds


def test_classification_timeout_defaults_to_twenty_seconds(monkeypatch):
    monkeypatch.delenv("GEMINI_TIMEOUT_SECONDS", raising=False)
    assert get_classification_timeout_seconds() == 20.0


def test_classification_timeout_is_bounded_below_backend_deadline(monkeypatch):
    monkeypatch.setenv("GEMINI_TIMEOUT_SECONDS", "100")
    assert get_classification_timeout_seconds() == 23.0


def test_invalid_classification_timeout_uses_safe_default(monkeypatch):
    monkeypatch.setenv("GEMINI_TIMEOUT_SECONDS", "not-a-number")
    assert get_classification_timeout_seconds() == 20.0
