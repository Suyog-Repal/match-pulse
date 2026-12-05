# Match Pulse

> Never waste three hours. Never miss the moment that matters.

Match Pulse is a cricket companion for fans who cannot watch a whole match. Every match gets a live
**Tension Meter** (0 to 100), a one-line **Why it matters** when tension spikes, a 20-second
**Catch me up** brief, the **players** shaping the match, and plain-language **explanations**.

Plain code does all the maths (win probability, tension, moments, player impact). The LLM is only
the storyteller and only describes facts the backend gives it.

## Repository layout

```
backend/   FastAPI service (Python 3.11+): providers, engine, LLM layer, routers, scripts, tests
mobile/    Expo app (React Native + TypeScript, Expo Router) for Android, iOS and web
```

## Local setup

### Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # every key is optional; replay mode needs none
uvicorn app.main:app --reload --port 8000
pytest
```

Health check: `GET http://localhost:8000/v1/health`

### Mobile

```bash
cd mobile
npm install
cp .env.example .env          # point EXPO_PUBLIC_API_BASE_URL at your backend
npx expo start                # scan the QR code with Expo Go, or press a / i / w
npm run typecheck
npm run lint
npm run format:check          # Prettier; `npm run format` rewrites
npm run export:web            # static web build in mobile/dist
```

On a physical phone, use your computer's LAN IP in `EXPO_PUBLIC_API_BASE_URL`, not `localhost`.

App structure (Expo SDK 58, Expo Router; every library runs in Expo Go):

```
app/_layout.tsx            fonts (Inter, Barlow Condensed), splash, TanStack Query, server warm-up call
app/index.tsx              Home: All Live Now carousel, Live / Upcoming / Replays feed
app/match/[id]/_layout.tsx match header ("Switch match") and the Pulse, Catch up, Players, Explain tabs
src/api/                   typed client (mirrors backend/app/models.py), queries, refetch on focus/reconnect
src/components/            match card, team badge (flag or monogram), tension pill/bar, skeletons, states
src/state/settings.ts      language, tone, haptics, alerts (Zustand, persisted with AsyncStorage)
src/theme/                 design tokens: colours, tension colour bands, type scale, spacing, durations
```

Home sorts by tension (hottest first); cards above 70 get a slow orange edge glow, live cards a pulsing
dot, score-level matches a "Limited coverage, AI brief available" note. When nothing is live the carousel
shows the most gripping replays. Loading shows skeletons (and a "waking up the server" hint after 4 s),
with pull-to-refresh and friendly empty, error and offline states. Animations respect reduce motion.

### The Pulse screen

`useMatchFeed(matchId)` (`src/match/`) is the one source every match tab reads. In replay mode the
timeline is downloaded once and a local clock (`replayClock.ts`, driven by `ReplayTicker` in the match
layout) bowls about one ball every 1.2 s at 1x, 3x or 10x, so tabs always agree and replays run offline.
Live matches poll `/state` every 25 s, plus `/timeline` when ball-by-ball data exists.

- Sticky scoreboard (`ENG 148/5`, overs, target, the need line, LIVE/REPLAY, play/pause and speeds).
- Tension Meter: semicircle gauge with a green-amber-red arc that springs to each new value (600 ms),
  a slow glow from 70 and a gold shimmer when a match-deciding moment arrives.
- This over (ball-level only): scorecard dots that pop in; dot ring, grey runs, blue four, green six,
  red wicket, wide and no-ball pills.
- Why it matters: the latest moment's line in the fan's language, animated in; a banner slides down for
  4 s on every tab when a new moment is reached.
- Tension worm (ball-level only) across 20 overs, so its width never hints at how the match ends; tap
  near a marker to read that moment. Key moments feed, newest first, with the tension change.
- Next big moment (replays) jumps to the next moment and shows the tension it reaches; Watch again at
  the end. A six bursts green behind the gauge and a wicket flashes the screen edge (each under 800 ms,
  only for balls just bowled, not jumps); haptics follow a setting that is off by default.
- Score-level matches keep the gauge, alerts and moments, hide the over strip and worm, and say why.

### Catch up, Players, Explain

All three send the fan's position, so answers never run ahead of what they have seen. Positions are
rounded down to 6-ball buckets counted from the chase's first ball (ball indexes span both innings), and
the backend caches answers per bucket, language and tone.

- **Catch up:** How it started, The turning point (highlighted) and Watch for (How it finished once it
  is over), with language and tone chips. The brief stays pinned to where the fan opened it; "Catch me
  up to now" moves it on. "Play brief" reads it aloud with `expo-speech`.
- **Alert me if it gets tense:** remembers the match (on the device), asks for notification permission
  once, and sends a local notification (`expo-notifications`, local only, no push) when tension rises
  through 70. It re-arms only after tension drops below 60, so a long tense finish sends one alert.
  Home watches every live match the fan follows, and the open match watches itself. On the web, where
  local notifications do not exist, the in-app banners do the job.
- **Players:** the key duel, then cards ranked by impact (0 to 100), each with a live tag (on strike,
  non-striker, bowling), stat line, a one-line read built from this match's numbers, and an avatar
  (Wikipedia thumbnail or initials in the team colour). Filter by team. Score-only matches say why
  there is nothing to rank.
- **Explain:** a chat thread. Tap a cricket term, or ask the match a question (suggestion chips or
  free text up to 200 characters, pinned above the tab bar). Answers arrive as bubbles after a typing
  indicator, use this match as the example, and come from the AI or, when it is unavailable, from the
  built-in glossary. Each says "Based on the match so far".

### Settings and polish

- **Settings** (sliders button on Home): default language and tone, tension alerts on or off, the
  matches you follow (with Clear), haptics (off by default; a light tap confirms it when turned on),
  and data credits (Cricsheet under ODC-BY, CricketData.org, Wikipedia, Flagpedia).
- **States:** every match tab shows the same "Could not load this match" card with Try again (or
  "Match not found") instead of loading forever, plus the offline banner. Home says "All Live Now"
  without a count until the list arrives.
- **Reduce motion:** every animation checks it; springs, pop-ins, glows, the typing dots and the
  impact bars become instant or static.
- **Accessibility:** every tappable has a role, and icon-only buttons have spoken labels. The tension
  chart is an image with a written summary. Text contrast is at least 5.1:1 on every surface.
- **Performance:** list rows are memoised, images have fixed sizes, and the impact bars animate on
  the UI thread.

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `LLM_PROVIDER` | backend | `groq` (default) |
| `GROQ_API_KEY` | backend | Optional. Without it, AI text falls back to templates |
| `GROQ_MODEL_FAST`, `GROQ_MODEL_SMART` | backend | Model names (defaults chosen in phase 2) |
| `CRICKETDATA_API_KEY`, `CRICKETDATA_DAILY_BUDGET` | backend | Optional live scores, daily hit budget (default 90) |
| `SPORTMONKS_API_KEY` | backend | Optional ball-by-ball live provider |
| `REDIS_URL` | backend | Optional shared cache (Upstash); in-memory otherwise |
| `ALLOWED_ORIGINS` | backend | CORS origins, comma separated |
| `PORT` | backend | Server port (container default 7860) |
| `EXPO_PUBLIC_API_BASE_URL` | mobile | Backend base URL including `/v1` |

## Replay data (offline scripts)

Replays come from [Cricsheet](https://cricsheet.org/downloads/) ball-by-ball JSON. The processed
files in `backend/data/processed/` are committed, so the API never needs the raw downloads.
To rebuild them:

```bash
cd backend
pip install -r requirements-scripts.txt
# download and unzip into data/raw/<name>/ (gitignored):
#   t20s_json.zip -> data/raw/t20s/    ipl_json.zip -> data/raw/ipl/    it20s_json.zip -> data/raw/it20s/
python -m scripts.calibrate_winprob   # optional: refit the win-probability constants
python -m scripts.pick_matches        # writes data/processed/picks.json and prints why each was chosen
python -m scripts.build_match         # writes replay-<id>.json + index.json, prints a sanity summary
python -m scripts.fetch_photos        # Wikipedia thumbnails into players.json (needs WIKIMEDIA_CONTACT)
```

Current picks: a last-over World Cup thriller (NZ vs ENG), a medium IPL chase (CSK vs MI), a
10-wicket stroll (ZIM vs PAK) and an associate thriller (Japan vs Indonesia).

## How the engine works

Plain code in `backend/app/engine/`, no LLM involved:

- **state.py**: folds deliveries into score, wickets, balls left, needed, current and required rate,
  the batting pair and the bowler's figures (wides are not balls faced; byes are not charged to the bowler).
- **winprob.py**: chasing side's win probability, a logistic model on required-rate pressure, wickets
  in hand, a steep-rate term and balls left. The constants were fitted on 712,085 chase states from
  6,859 T20 matches (held-out Brier score 0.118, every 10% bucket within 0.03 of reality). The current
  rate is shrunk toward a par of 8 an over with 36 phantom balls so early boundaries do not whipsaw the curve.
  First innings uses a gentle projection against a par of 160.
- **tension.py**: `100 * (0.50 closeness + 0.35 six-ball swing + 0.15 lateness)`, smoothed with an EMA
  (alpha 0.35). First innings stays in a 20 to 40 band. Labels: under 40 "Quiet, safe to skip",
  40 to 69 "Warming up", 70+ "Edge of your seat".
- **moments.py**: final over (tension 50+), wicket cluster (2 in 8 balls, tension 60+), swing (15+ points
  in 6 balls, from the third over) and big over (15+ runs), with a 6-ball cooldown. The final-over
  marker is exempt from the cooldown because it is a fixed point in the match. Each moment carries
  plain-text facts for the storyteller.
- **players.py**: impact (sum of win-probability change on balls a player was involved in, top player = 100),
  batting and bowling lines, and the key duel (current striker versus current bowler, this match only).

## API (all under `/v1`)

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/health` | `{status, version}` |
| GET | `/matches?status=live\|upcoming\|replay` | MatchSummary list, hottest first |
| GET | `/matches/{id}` | MatchInfo: teams, venue, toss, target, first innings, capabilities |
| GET | `/matches/{id}/state?ball_index=` | LiveState (replays take the fan's ball index) |
| GET | `/matches/{id}/timeline` | chase BallStates and moments (ball-level matches only) |
| GET | `/matches/{id}/players?ball_index=` | player cards, impact, key duel |
| POST | `/ai/catchup` | `{match_id, ball_index, language, tone}` → `{started, turning_point, watch_for, source}` |
| POST | `/ai/explain` | `{match_id, ball_index, term, language?, tone?}` → `{answer, source}` |
| POST | `/ai/ask` | `{match_id, ball_index, question (≤200 chars), language?, tone?}` → `{answer, source}` |

Languages: `english`, `hinglish`, `hindi`. Tones: `hype`, `calm`, `beginner`. Errors always look like
`{"error": {"code": "...", "message": "..."}}`. AI endpoints are rate limited per IP (`AI_RATE_LIMIT`,
default 20/minute). Interactive docs at `/docs`.

## The AI layer

The LLM (Groq, OpenAI-compatible API) is only the storyteller:

- It receives a compact fact payload (score, rates, batters, bowler, last 12 balls, recent moments,
  first innings, result if finished), never the full timeline and never balls past the fan's position.
- Every answer passes a guard: emojis and hashtags stripped, betting or fantasy talk rejected, every
  number must appear in the facts (rounding allowed), and the language must match (Hindi in
  Devanagari, Hinglish in Latin script).
- One retry on malformed JSON or a guard rejection, then a template answer in the requested language,
  so the app never shows an empty state. Responses carry `source: "ai" | "template"`.
- Cache key: route, match, ball index rounded down to 6 balls (pulled forward to the latest moment the
  fan has seen), language, tone and question. Replays cache for a day, live matches for 90 seconds.
- Default models (checked against Groq's live model list): `openai/gpt-oss-20b` for fast work and
  `openai/gpt-oss-120b` for catch-up, chat and offline alerts. Override with `GROQ_MODEL_FAST` and
  `GROQ_MODEL_SMART`. The free tier allows about 8,000 tokens a minute per model; the cache keeps
  normal use well under that, and anything over it falls back to templates.
- `build_match.py` pre-writes each replay moment's alert in English, Hinglish and Hindi with the LLM
  when a key is set (`--no-llm` for templates only).

Checks: `pip install -r requirements-dev.txt`, then `ruff check .`, `mypy app scripts tests`, `pytest`.

## Live data

Replays always work. Live providers join when their key is set in `backend/.env`:

- **CricketData.org** (`CRICKETDATA_API_KEY`, free plan of 100 hits a day). Built only on fields shown in
  the official docs: `currentMatches` and `match_info` (`score: [{r, w, o, inning}]`, `teams`, `status`,
  `tossWinner`...). The free plan has no ball-by-ball, so these matches are **score-level**: Tension,
  Why it matters and Catch me up work; the over strip, worm moments, timeline and player cards are
  hidden (`capabilities.ball_by_ball = false`, `coverage = "score"`). Checked against real responses:
  results come in 25-row pages (up to 3 pages, one hit each), innings labels vary in case, and
  `matchType: "t20"` also marks 50-over and short-format games, so only matches whose series name says
  T20 (or a known T20 league) and with no innings past 20 overs are listed.
- **Sportmonks** (`SPORTMONKS_API_KEY`): not wired yet. Its public docs do not publish the fields of the
  `runs`/`balls` includes, and we do not guess field names. With a key (the free plan covers T20Is)
  the shapes can be captured from real responses and the provider added behind the same interface.

How live data is protected (`app/services/live_fetch.py`, `budget.py`):

- Every live HTTP call goes through one fetcher with a TTL cache per endpoint (match list 60 s,
  match info 5 min). One `currentMatches` hit serves the list and the state of every live match.
- A daily hit budget per provider (`CRICKETDATA_DAILY_BUDGET`, default 90 of the free 100), stored in the
  cache and synced with the provider's own `hitsToday`. Below 30% left, cache lifetimes stretch so the
  remaining hits last until midnight UTC.
- When the budget is spent or the provider fails, the last good copy is served with `"stale": true`.
  With no copy at all, the list simply omits live matches and `/state` returns a 503 error JSON.
- Score-level tension and moments use a short per-match history of polls (six-ball swing, moving
  average, wicket clusters, final over), so live matches get alerts too.

## Sections to be completed in later phases

- Architecture diagram (phase 8)
- Deploying the backend to Render or Hugging Face Spaces (phase 8)
- Building the Android app with EAS and running on iOS with Expo Go (phase 8)
- CI and release workflows (pending approval)
