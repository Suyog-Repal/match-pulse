"""'Why it matters' alerts written by the LLM, checked by the guard, with the template as a safety net."""

import asyncio
import json
import logging

from app.engine.moments import DetectedMoment
from app.llm.client import LLMBadOutput, LLMProvider, LLMRateLimited, LLMUnavailable
from app.llm.fallback import moment_alert
from app.llm.guard import guarded
from app.llm.prompts import moment_alert_prompt, system_prompt
from app.models import MomentAlert, TextSource

log = logging.getLogger("matchpulse.alerts")
ALERT_WORDS = 24
RATE_LIMIT_WAIT_SECONDS = 20


async def write_alert(
    llm: LLMProvider, moment: DetectedMoment, attempts: int = 3
) -> tuple[MomentAlert, TextSource]:
    """Offline use: waits out rate limits and retries bad output before settling for the template."""
    template = moment_alert(moment)
    facts_text = " ".join(moment.facts)
    for attempt in range(attempts):
        try:
            raw = await llm.complete(
                system=system_prompt("english", "hype", ALERT_WORDS),
                user=moment_alert_prompt(moment.facts),
                tier="smart",
                json_mode=True,
                max_tokens=400,
            )
            data = json.loads(raw)
            return (
                MomentAlert(
                    en=guarded(str(data["en"]), facts_text, ALERT_WORDS, "english"),
                    hinglish=guarded(str(data["hinglish"]), facts_text, ALERT_WORDS, "hinglish"),
                    hindi=guarded(str(data["hindi"]), facts_text, ALERT_WORDS, "hindi"),
                ),
                "ai",
            )
        except LLMRateLimited:
            log.info("rate limited, waiting %ss", RATE_LIMIT_WAIT_SECONDS)
            await asyncio.sleep(RATE_LIMIT_WAIT_SECONDS)
        except LLMUnavailable as exc:
            log.warning("alert LLM unavailable: %s", exc)
            break
        except (LLMBadOutput, ValueError, KeyError, TypeError) as exc:  # includes GuardRejected
            log.info("alert attempt %d rejected: %s", attempt + 1, exc)
    return template, "template"
