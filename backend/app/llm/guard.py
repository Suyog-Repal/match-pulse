"""Checks every LLM answer before a fan sees it.

- strips emojis and hashtags and trims to a word budget;
- rejects betting or fantasy talk;
- rejects any number that is not in the facts (allowing rounding), so the storyteller cannot
  invent scores or stats. Small counts (0 to 12) are always allowed;
- rejects answers in the wrong language (Hindi must be Devanagari, Hinglish must read as Hinglish).
"""

import re

from app.models import Language

_EMOJI = re.compile("[\U0001f000-\U0001faff☀-➿️‍]")
_HASHTAG = re.compile(r"#\w+")
_NUMBER = re.compile(r"\d+(?:\.\d+)?")
_BANNED = re.compile(r"\b(bet|bets|betting|odds|wager|bookies?|fantasy|dream11|jackpot)\b", re.IGNORECASE)
_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
ALWAYS_ALLOWED = {str(n) for n in range(13)}
_DEVANAGARI = re.compile("[ऀ-ॿ]")
_LETTER = re.compile(r"[^\W\d_]")
_HINGLISH_MARKERS = re.compile(
    r"\b(hai|hain|ka|ki|ke|ko|se|mein|ne|chahiye|abhi|aur|nahi|raha|rahe|rahi|tha|thi|ab|bhi|yeh|woh|kya)\b",
    re.IGNORECASE,
)


class GuardRejected(ValueError):
    pass


def clean(text: str, max_words: int) -> str:
    text = _HASHTAG.sub("", _EMOJI.sub("", text))
    text = re.sub(r"\s+", " ", text).strip()
    words = text.split(" ")
    if len(words) <= max_words:
        return text
    clipped = " ".join(words[:max_words])
    end = max(clipped.rfind("."), clipped.rfind("।"), clipped.rfind("!"), clipped.rfind("?"))
    return clipped[: end + 1] if end > len(clipped) // 2 else clipped.rstrip(",;:") + "."


def _allowed_numbers(facts_text: str) -> set[str]:
    allowed = set(ALWAYS_ALLOWED)
    for raw in _NUMBER.findall(facts_text.translate(_DEVANAGARI_DIGITS)):
        value = float(raw)
        allowed.update({raw, str(round(value)), f"{value:.1f}", f"{value:.2f}"})
    return allowed


def check(text: str, facts_text: str) -> None:
    if _BANNED.search(text):
        raise GuardRejected("betting or fantasy language")
    allowed = _allowed_numbers(facts_text)
    for raw in _NUMBER.findall(text.translate(_DEVANAGARI_DIGITS)):
        if raw not in allowed and raw.rstrip("0").rstrip(".") not in allowed:
            raise GuardRejected(f"number {raw} is not in the facts")


def check_language(text: str, language: Language) -> None:
    letters = len(_LETTER.findall(text)) or 1
    devanagari_share = len(_DEVANAGARI.findall(text)) / letters
    if language == "hindi" and devanagari_share < 0.4:
        raise GuardRejected("expected Hindi in Devanagari")
    if language == "hinglish" and (devanagari_share > 0.2 or not _HINGLISH_MARKERS.search(text)):
        raise GuardRejected("expected Hinglish")
    if language == "english" and devanagari_share > 0.2:
        raise GuardRejected("expected English")


def guarded(text: str, facts_text: str, max_words: int, language: Language = "english") -> str:
    cleaned = clean(text, max_words)
    check(cleaned, facts_text)
    check_language(cleaned, language)
    if not cleaned:
        raise GuardRejected("empty answer")
    return cleaned
