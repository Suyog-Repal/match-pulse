"""Template text used when no LLM is configured or a call fails, so the app never shows an empty state."""

from app.engine.moments import DetectedMoment, pct
from app.models import MomentAlert


def _balls(n: int) -> str:
    return f"{n} ball" if n == 1 else f"{n} balls"


def _wicket_cluster(m: DetectedMoment) -> MomentAlert:
    n, span, team, needed, left = m.wickets_in_window, m.window_balls, m.team, m.needed, m.balls_left
    if m.win_prob_before >= 0.55:
        return MomentAlert(
            en=f"{n} wickets in {_balls(span)}. {team} just went from comfortable to nervous.",
            hinglish=f"{span} balls mein {n} wicket! {team} comfortable se seedha nervous ho gaye.",
            hindi=f"{span} गेंदों में {n} विकेट। {team} आराम से सीधे दबाव में आ गए।",
        )
    return MomentAlert(
        en=f"{n} wickets in {_balls(span)}. {team} need {needed} off {left} and the pressure is all on them.",
        hinglish=f"{span} balls mein {n} wicket. {team} ko {left} balls mein {needed} chahiye, pressure full hai.",
        hindi=f"{span} गेंदों में {n} विकेट। {team} को {left} गेंदों में {needed} रन चाहिए, पूरा दबाव उन पर है।",
    )


def _swing(m: DetectedMoment) -> MomentAlert:
    team, needed, left = m.team, m.needed, m.balls_left
    before, after = pct(m.win_prob_before), pct(m.win_prob_after)
    rising = m.win_prob_after > m.win_prob_before
    crossed = (m.win_prob_before - 0.5) * (m.win_prob_after - 0.5) < 0
    if rising and crossed:
        return MomentAlert(
            en=f"Momentum flips: {team} are now favourites, up from {before} to {after}. {needed} needed off {left}.",
            hinglish=f"Game palat gaya! {team} ab favourite, chances {before} se {after}. {left} balls mein {needed} chahiye.",
            hindi=f"मैच पलट गया! {team} अब आगे, जीत की संभावना {before} से {after}। {left} गेंदों में {needed} रन चाहिए।",
        )
    if rising:
        return MomentAlert(
            en=f"{team} claw back: up from {before} to {after}. {needed} needed off {left}.",
            hinglish=f"{team} wapas aa rahe hain: chances {before} se {after}. {left} balls mein {needed} chahiye.",
            hindi=f"{team} की वापसी: संभावना {before} से {after}। {left} गेंदों में {needed} रन चाहिए।",
        )
    if crossed:
        return MomentAlert(
            en=f"Big shift: {team} are no longer favourites, down from {before} to {after}. {needed} needed off {left}.",
            hinglish=f"Bada jhatka: {team} ab favourite nahi, chances {before} se {after}. {left} balls mein {needed} chahiye.",
            hindi=f"बड़ा झटका: {team} अब आगे नहीं, संभावना {before} से {after}। {left} गेंदों में {needed} रन चाहिए।",
        )
    return MomentAlert(
        en=f"{team} slipping: down from {before} to {after}. {needed} needed off {left}.",
        hinglish=f"{team} phisal rahe hain: chances {before} se {after}. {left} balls mein {needed} chahiye.",
        hindi=f"{team} पिछड़ रहे हैं: संभावना {before} से {after}। {left} गेंदों में {needed} रन चाहिए।",
    )


def _big_over(m: DetectedMoment) -> MomentAlert:
    runs, team, needed, left = m.over_runs, m.team, m.needed, m.balls_left
    if needed <= runs * 2:
        return MomentAlert(
            en=f"{runs} off the over. {needed} needed off {left}, and one more like that settles it.",
            hinglish=f"Ek over mein {runs} run! {left} balls mein {needed} chahiye, ek aur aisa over aur kaam khatam.",
            hindi=f"एक ओवर में {runs} रन! {left} गेंदों में {needed} रन चाहिए, एक और ऐसा ओवर और मैच खत्म।",
        )
    return MomentAlert(
        en=f"{runs} off the over. {team} have the momentum: {needed} needed off {left}.",
        hinglish=f"Ek over mein {runs} run! Momentum {team} ke saath: {left} balls mein {needed} chahiye.",
        hindi=f"एक ओवर में {runs} रन! लय {team} के साथ: {left} गेंदों में {needed} रन चाहिए।",
    )


def _final_over(m: DetectedMoment) -> MomentAlert:
    needed, left = m.needed, m.balls_left
    return MomentAlert(
        en=f"Final over under way. {needed} needed off {left}. This is the one to watch.",
        hinglish=f"Last over chal raha hai! {left} balls mein {needed} chahiye. Abhi dekhna banta hai.",
        hindi=f"आखिरी ओवर जारी है! {left} गेंदों में {needed} रन चाहिए। अभी देखिए।",
    )


_TEMPLATES = {
    "wicket-cluster": _wicket_cluster,
    "swing": _swing,
    "big-over": _big_over,
    "final-over": _final_over,
}


def moment_alert(m: DetectedMoment) -> MomentAlert:
    return _TEMPLATES[m.kind](m)
