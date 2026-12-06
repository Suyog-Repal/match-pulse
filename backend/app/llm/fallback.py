"""Template text used when no LLM is configured or a call fails, so the app never shows an empty state."""

from app.engine.moments import DetectedMoment, pct
from app.llm.context import StoryContext, when_line, where_line
from app.models import AnswerResponse, CatchupResponse, Language, MomentAlert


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


# --- Catch up, explain and ask -------------------------------------------------------------------

_LABELS: dict[str, dict[str, str]] = {
    "Quiet, safe to skip": {"hinglish": "shaant, abhi skip kar sakte ho", "hindi": "शांत, अभी छोड़ सकते हैं"},
    "Warming up": {"hinglish": "garmi badh rahi hai", "hindi": "मैच गरम हो रहा है"},
    "Edge of your seat": {"hinglish": "seat ke kinare wala match", "hindi": "सांसें थाम देने वाला मुकाबला"},
}


def _label(label: str, language: Language) -> str:
    return label if language == "english" else _LABELS.get(label, {}).get(language, label)


def _pick(language: Language, en: str, hinglish: str, hindi: str) -> str:
    return {"english": en, "hinglish": hinglish, "hindi": hindi}[language]


def _alert_text(alert: MomentAlert, language: Language) -> str:
    return _pick(language, alert.en, alert.hinglish, alert.hindi)


def catchup_fallback(ctx: StoryContext, language: Language) -> CatchupResponse:
    s, info = ctx.state, ctx.info
    batting = ctx.batting_name
    fi = info.first_innings
    if s.innings == 2 and fi is not None and s.target is not None:
        first = ctx.team_name(fi.team)
        started = _pick(
            language,
            f"{first} made {fi.score}/{fi.wickets} in {fi.overs} overs. {batting} need {s.target} to win.",
            f"{first} ne {fi.overs} overs mein {fi.score}/{fi.wickets} banaye. {batting} ko jeetne ke liye {s.target} chahiye.",
            f"{first} ने {fi.overs} ओवर में {fi.score}/{fi.wickets} बनाए। {batting} को जीत के लिए {s.target} रन चाहिए।",
        )
    else:
        started = _pick(
            language,
            f"{batting} are batting first: {s.score}/{s.wickets} after {s.overs} overs.",
            f"{batting} pehle batting kar rahe hain: {s.overs} overs ke baad {s.score}/{s.wickets}.",
            f"{batting} पहले बल्लेबाजी कर रहे हैं: {s.overs} ओवर के बाद {s.score}/{s.wickets}।",
        )

    if ctx.moments:
        biggest = max(ctx.moments, key=lambda m: abs(m.win_prob_after - m.win_prob_before))
        prefix = _pick(language, f"Over {biggest.over}: ", f"Over {biggest.over}: ", f"ओवर {biggest.over}: ")
        turning = prefix + _alert_text(biggest.alert, language)
    else:
        turning = _pick(
            language,
            "No big swing yet. It has been steady so far.",
            "Abhi tak koi bada palat-pher nahi. Match steady chal raha hai.",
            "अभी तक कोई बड़ा मोड़ नहीं। मैच स्थिर चल रहा है।",
        )

    label = _label(s.tension_label, language)
    tension = round(s.tension)
    if ctx.result_line:
        watch = _pick(
            language,
            f"Result: {ctx.result_line}.",
            f"Result: {ctx.result_line}.",
            f"नतीजा: {ctx.result_line}।",
        )
    elif s.needed is not None and s.balls_left is not None:
        watch = _pick(
            language,
            f"{s.needed} needed off {s.balls_left}. Tension {tension}/100: {label}.",
            f"{s.balls_left} balls mein {s.needed} chahiye. Tension {tension}/100: {label}.",
            f"{s.balls_left} गेंदों में {s.needed} रन चाहिए। टेंशन {tension}/100: {label}।",
        )
    else:
        watch = _pick(
            language,
            f"Watch the last overs: a big finish sets the target. Tension {tension}/100: {label}.",
            f"Last overs dekhna: bada finish target set karega. Tension {tension}/100: {label}.",
            f"आखिरी ओवर देखिए: बड़ा अंत लक्ष्य तय करेगा। टेंशन {tension}/100: {label}।",
        )
    return CatchupResponse(started=started, turning_point=turning, watch_for=watch, source="template")


GLOSSARY: dict[str, tuple[str, str, str]] = {
    "required rate": (
        "Required rate is the runs per over the chasing side needs from here to win.",
        "Required rate matlab jeetne ke liye ab har over mein kitne run chahiye.",
        "रिक्वायर्ड रेट यानी जीत के लिए अब हर ओवर में कितने रन चाहिए।",
    ),
    "powerplay": (
        "The powerplay is the first 6 overs, when only 2 fielders may stand outside the inner circle, so batting is easier.",
        "Powerplay pehle 6 overs hote hain, jab circle ke bahar sirf 2 fielder reh sakte hain, isliye run banana aasaan hota hai.",
        "पावरप्ले पहले 6 ओवर होते हैं, जब घेरे के बाहर सिर्फ 2 फील्डर रह सकते हैं, इसलिए रन बनाना आसान होता है।",
    ),
    "drs": (
        "DRS is the review system: a team can ask the TV umpire to check an on-field decision with replays and ball tracking.",
        "DRS review system hai: team TV umpire se replay aur ball tracking se faisla check karwa sakti hai.",
        "DRS रिव्यू सिस्टम है: टीम टीवी अंपायर से रीप्ले और बॉल ट्रैकिंग से फैसला जांचवा सकती है।",
    ),
    "free hit": (
        "A free hit is the ball after a front-foot no-ball: the batter cannot be out bowled, caught or LBW, so they swing hard.",
        "Free hit no-ball ke baad wali ball hai: batter bowled, catch ya LBW out nahi ho sakta, isliye full swing karta hai.",
        "फ्री हिट नो-बॉल के बाद वाली गेंद है: बल्लेबाज बोल्ड, कैच या एलबीडब्ल्यू आउट नहीं हो सकता।",
    ),
    "run rate": (
        "Run rate is the average runs scored per over so far.",
        "Run rate matlab ab tak har over mein average kitne run bane.",
        "रन रेट यानी अब तक हर ओवर में औसतन कितने रन बने।",
    ),
    "strike rate": (
        "Strike rate is runs scored per 100 balls faced: higher means faster scoring.",
        "Strike rate matlab 100 balls par kitne run: zyada matlab tez batting.",
        "स्ट्राइक रेट यानी 100 गेंदों पर कितने रन: ज्यादा मतलब तेज बल्लेबाजी।",
    ),
    "economy": (
        "Economy is the runs a bowler gives away per over: lower is better.",
        "Economy matlab bowler har over mein kitne run deta hai: kam matlab behtar.",
        "इकॉनमी यानी गेंदबाज हर ओवर में कितने रन देता है: कम मतलब बेहतर।",
    ),
    "tension": (
        "Tension is Match Pulse's 0 to 100 score for how thrilling the match is right now: closeness, recent swings and how late it is.",
        "Tension Match Pulse ka 0 se 100 score hai: match kitna close hai, abhi kitna palta aur kitna late hai.",
        "टेंशन Match Pulse का 0 से 100 स्कोर है: मैच कितना करीबी है, हाल में कितना पलटा और कितना आखिरी दौर है।",
    ),
    "win probability": (
        "Win probability is our estimate, from score, wickets and balls left, of how often a side wins from here.",
        "Win probability hamara andaaza hai, score, wickets aur bachi balls se, ki yahan se team kitni baar jeetti hai.",
        "जीत की संभावना हमारा अनुमान है, स्कोर, विकेट और बची गेंदों से, कि यहां से टीम कितनी बार जीतती है।",
    ),
}


def glossary_definition(term: str) -> str | None:
    entry = GLOSSARY.get(term.strip().lower())
    return entry[0] if entry else None


def explain_fallback(term: str, ctx: StoryContext, language: Language) -> AnswerResponse:
    entry = GLOSSARY.get(term.strip().lower())
    if entry is None:
        return AnswerResponse(
            answer=_pick(
                language,
                f"I do not have an explanation for {term} yet. Try Required rate, Powerplay, DRS or Free hit.",
                f"{term} ka explanation abhi mere paas nahi hai. Required rate, Powerplay, DRS ya Free hit try karo.",
                f"{term} की जानकारी अभी मेरे पास नहीं है। रिक्वायर्ड रेट, पावरप्ले, DRS या फ्री हिट आज़माइए।",
            ),
            source="template",
        )
    answer = _pick(language, *entry)
    s = ctx.state
    if term.strip().lower() == "required rate" and s.rrr is not None:
        answer += _pick(
            language,
            f" Right now {ctx.batting_name} need {s.rrr:.2f} an over.",
            f" Abhi {ctx.batting_name} ko {s.rrr:.2f} per over chahiye.",
            f" अभी {ctx.batting_name} को {s.rrr:.2f} प्रति ओवर चाहिए।",
        )
    return AnswerResponse(answer=answer, source="template")


WHEN_WHERE_WORDS = ("when", "where", "date", "venue", "ground", "stadium", "kab", "kahan", "कब", "कहां", "कहाँ")


def _when_where(ctx: StoryContext, language: Language) -> str:
    info = ctx.info
    where, when = where_line(info.venue, info.city), when_line(info.starts_at)
    if not where and not when:
        return _pick(
            language,
            "The venue and date are not listed for this match.",
            "Is match ka venue aur date abhi listed nahi hai.",
            "इस मैच का स्थान और तारीख अभी उपलब्ध नहीं है।",
        )
    played = info.status == "replay"
    en = " ".join(p for p in (f"at {where}" if where else "", f"on {when}" if when else "") if p)
    hi_parts = " ".join(p for p in (f"{where} mein" if where else "", f"{when} ko" if when else "") if p)
    hindi_parts = " ".join(p for p in (f"{where} में" if where else "", f"{when} को" if when else "") if p)
    return _pick(
        language,
        f"This match {'was played' if played else 'is'} {en}.",
        f"Yeh match {hi_parts} {'khela gaya tha' if played else 'hai'}.",
        f"यह मैच {hindi_parts} {'खेला गया था' if played else 'है'}।",
    )


def ask_fallback(question: str, ctx: StoryContext, language: Language) -> AnswerResponse:
    q = question.lower()
    s = ctx.state
    tension = round(s.tension)
    if any(w in q for w in ("watch", "dekh", "देख", "skip")):
        if s.tension >= 70:
            answer = _pick(
                language,
                f"Yes, start watching now. Tension is {tension} out of 100 and it is close.",
                f"Haan, abhi dekhna shuru karo. Tension {tension}/100 hai aur match close hai.",
                f"हां, अभी देखना शुरू कीजिए। टेंशन {tension}/100 है और मुकाबला करीबी है।",
            )
        elif s.tension >= 40:
            answer = _pick(
                language,
                f"Worth keeping an eye on. Tension is {tension} out of 100, so it could turn.",
                f"Nazar rakhna banta hai. Tension {tension}/100 hai, match palat sakta hai.",
                f"नज़र रखना ठीक रहेगा। टेंशन {tension}/100 है, मैच पलट सकता है।",
            )
        else:
            answer = _pick(
                language,
                f"Quiet one. Safe to skip for now: tension is only {tension} out of 100.",
                f"Shaant match hai. Abhi skip kar sakte ho: tension sirf {tension}/100.",
                f"शांत मैच है। अभी छोड़ सकते हैं: टेंशन सिर्फ {tension}/100 है।",
            )
        return AnswerResponse(answer=answer, source="template")
    if any(w in q for w in ("winning", "win", "jeet", "जीत", "ahead", "aage")):
        batting = ctx.batting_name
        prob = round(s.win_prob * 100)
        if ctx.result_line:
            answer = _pick(language, f"{ctx.result_line}.", f"{ctx.result_line}.", f"{ctx.result_line}।")
        elif 40 <= prob <= 60:
            answer = _pick(
                language,
                f"Too close to call: {batting} have a {prob}% chance.",
                f"Abhi kehna mushkil hai: {batting} ke chances {prob}% hain.",
                f"अभी कहना मुश्किल है: {batting} की संभावना {prob}% है।",
            )
        else:
            answer = _pick(
                language,
                f"{batting} have a {prob}% chance from here.",
                f"Yahan se {batting} ke chances {prob}% hain.",
                f"यहां से {batting} की जीत की संभावना {prob}% है।",
            )
        return AnswerResponse(answer=answer, source="template")
    if any(w in q for w in WHEN_WHERE_WORDS):
        return AnswerResponse(answer=_when_where(ctx, language), source="template")
    if any(w in q for w in ("change", "happen", "hua", "हुआ", "just")):
        if ctx.moments:
            m = ctx.moments[-1]
            answer = _pick(language, f"Over {m.over}: ", f"Over {m.over}: ", f"ओवर {m.over}: ") + _alert_text(
                m.alert, language
            )
        else:
            answer = _pick(
                language,
                "Nothing dramatic yet. It has been steady so far.",
                "Abhi tak kuch bada nahi hua. Match steady hai.",
                "अभी तक कुछ बड़ा नहीं हुआ। मैच स्थिर है।",
            )
        return AnswerResponse(answer=answer, source="template")
    return AnswerResponse(
        answer=_pick(
            language,
            "I do not have that yet. Try asking who is winning, what just changed, or whether to start watching.",
            "Yeh abhi mere paas nahi hai. Poocho kaun jeet raha hai, abhi kya badla, ya dekhna shuru karein?",
            "यह जानकारी अभी मेरे पास नहीं है। पूछिए कौन जीत रहा है, अभी क्या बदला, या देखना शुरू करें?",
        ),
        source="template",
    )
