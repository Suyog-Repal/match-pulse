# Match Pulse

> Never waste three hours. Never miss the moment that matters.

<p align="center"><img src="docs/screenshot-pulse.png" alt="The Pulse screen during a last-over chase: score, Tension Meter and why-it-matters line" width="300"></p>

- **Android app:** [download the latest APK](https://github.com/Suyog-Repal/match-pulse/releases/latest) (under *Assets*)
- **Backend health check:** [match-pulse-rct0.onrender.com/v1/health](https://match-pulse-rct0.onrender.com/v1/health)
  (the free server sleeps when idle; the first request can take up to a minute)

### Web preview (optional)

```bash
cd mobile
npm run export:web          # builds the static site in mobile/dist, pointing at EXPO_PUBLIC_API_BASE_URL
```

Upload the `mobile/dist` folder as a static site. The app is a single-page app, so every path must
serve `index.html`:

- **Netlify:** drag `mobile/dist` onto app.netlify.com/drop, or deploy it with a `_redirects` file
  in `dist` containing `/*  /index.html  200`.
- **Vercel:** `npx vercel deploy mobile/dist --prod`, with a `vercel.json` in `dist` containing
  `{"rewrites": [{"source": "/(.*)", "destination": "/index.html"}]}`.

The backend already allows every origin (`ALLOWED_ORIGINS="*"` in `render.yaml`).

Match Pulse is a cricket companion for fans who cannot watch a whole match. Every match gets a live
**Tension Meter** (0 to 100), a one-line **Why it matters** when tension spikes, a 20-second
**Catch me up** brief, the **players** shaping the match, and plain-language **explanations**.

Plain code does all the maths (win probability, tension, moments, player impact). The LLM is only
the storyteller and only describes facts the backend gives it.

## Repository layout

```
backend/      FastAPI service (Python 3.11+): providers, engine, LLM layer, routers, scripts, tests
  Dockerfile  one image for Render and Hugging Face Spaces (listens on $PORT, default 7860)
mobile/       Expo app (React Native + TypeScript, Expo Router) for Android, iOS and web
  eas.json    EAS Build profiles (preview APK, production AAB)
render.yaml   Render Blueprint for the backend
```

## Architecture

```
                    Match Pulse app (Expo: Android, iOS, web)
   Home ─ Pulse ─ Catch up ─ Players ─ Explain ─ Settings
        │  useMatchFeed: one source for every tab
        │  replay: download timeline once, local clock 1x/3x/10x
        │  live:   poll /state every 25 s (+ timeline when ball-by-ball)
        │  local notifications when a followed match crosses 70
        ▼ HTTPS, JSON (/v1)
 ┌─────────────────────────── FastAPI backend ───────────────────────────┐
 │ routers: /matches  /matches/{id}/state|timeline|players  /ai/*  /health│
 │                                                                        │
 │ providers ──► engine (plain code, no AI) ──────► story service (AI)    │
 │  replay  (Cricsheet,    win probability          facts ─► Groq LLM     │
 │   committed JSON)       tension 0-100              │      (fast/smart) │
 │  CricketData (live,     moments + alerts           ▼                   │
 │   score-level, budget)  player impact          guard: every number in  │
 │                                                the text must be in the │
 │ cache: memory TTL, or Redis (Upstash)          facts, else template    │
 │ rate limit on /ai/* per client IP                                      │
 └────────────────────────────────────────────────────────────────────────┘
```

The maths never depends on the LLM: with no keys at all, every screen works from the committed
replays and template sentences.

## Local setup

### Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt   # the server alone needs only requirements.txt
cp .env.example .env          # every key is optional; replay mode needs none
uvicorn app.main:app --reload --port 8000
pytest                        # tests
ruff check . && ruff format --check . && mypy app tests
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
| `GROQ_MODEL_FAST`, `GROQ_MODEL_SMART` | backend | Model names; empty means `openai/gpt-oss-20b` (fast) and `openai/gpt-oss-120b` (smart) |
| `CRICKETDATA_API_KEY`, `CRICKETDATA_DAILY_BUDGET` | backend | Optional live scores, daily hit budget (default 90) |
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
- **Sportmonks:** not wired in. Its public docs do not publish the fields of the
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

## Deploying the backend

The same image runs on Render and on Hugging Face Spaces. It listens on `$PORT` (default 7860), runs
as a non-root user (id 1000), contains only `app/` and `data/processed/`, and has a Docker
`HEALTHCHECK` on `/v1/health`. Secrets are never baked in: each host injects them as environment
variables. Every key is optional.

To try the image locally (needs Docker):

```bash
cd backend
docker build -t matchpulse-api .
docker run --rm -p 7860:7860 --env-file .env matchpulse-api   # or without --env-file for replay mode
curl http://localhost:7860/v1/health
```

### Render

1. Push the repository to GitHub.
2. In the Render dashboard choose **New > Blueprint** and pick the repository. Render reads
   `render.yaml`: a free Docker web service named `matchpulse-api` in Singapore, built from
   `backend/`, with health check `/v1/health` and auto-deploy on every commit.
3. Render asks for the secrets marked `sync: false`: `GROQ_API_KEY`, `CRICKETDATA_API_KEY` and
   `REDIS_URL`. Leave any of them empty to run without that feature.
4. When the deploy is live, open `https://<your-service>.onrender.com/v1/health`.

**Free tier sleeps.** Render spins a free web service down after 15 minutes without traffic, and the
next request waits about a minute while it starts again. The app already sends a warm-up call to
`/v1/health` on launch and shows a "waking up the server" hint after 4 seconds. To avoid the wait
entirely, point a free uptime pinger (for example UptimeRobot or cron-job.org) at `/v1/health`
every 10 minutes. Memory is also wiped on spin-down, so set `REDIS_URL` (a free Upstash database) to
keep the AI cache and the live-data hit budget across restarts.

### Hugging Face Spaces

1. Create a new Space with the **Docker** SDK (blank template).
2. Copy the contents of `backend/` (not `.venv`, `.env` or `data/raw`) into the Space repository, so
   the `Dockerfile` sits at its root.
3. Add this front matter at the top of the Space's `README.md`:

   ```yaml
   ---
   title: Match Pulse API
   sdk: docker
   app_port: 7860
   ---
   ```

4. Under **Settings > Variables and secrets**, add `GROQ_API_KEY`, `CRICKETDATA_API_KEY` and
   `REDIS_URL` as secrets (all optional). They reach the container as environment variables.
5. The API is served at `https://<user>-<space>.hf.space/v1`.

## Running the app

### On your phone with Expo Go (Android and iOS)

Every library Match Pulse uses ships inside Expo Go, so no build is needed.

1. Install **Expo Go** from the Play Store or the App Store.
2. In `mobile/.env`, set `EXPO_PUBLIC_API_BASE_URL` to your deployed backend
   (`https://<your-service>.onrender.com/v1`), or to your computer's LAN address
   (`http://192.168.x.x:8000/v1`) with the backend started using `--host 0.0.0.0`.
3. `cd mobile && npx expo start`. On Android scan the QR code with Expo Go; on iOS scan it with the
   Camera app. Phone and computer must be on the same Wi-Fi (or run `npx expo start --tunnel`).

On iOS, "Play brief" is silent while the phone is in silent mode, and local notifications appear
once you allow them.

### Android app with EAS Build

`mobile/eas.json` has two profiles: `preview` (an installable APK for testing) and `production` (an
App Bundle for the Play Store). Version numbers come from `app.json` (`version`, `android.versionCode`);
raise `versionCode` before each Play Store upload.

```bash
cd mobile
npm install -g eas-cli                    # or prefix each command with npx eas-cli@latest
eas login                                 # free Expo account
eas init                                  # creates or links the EAS project for this app
eas env:set --name EXPO_PUBLIC_API_BASE_URL --value https://<your-service>.onrender.com/v1 \
  --environment preview --visibility plaintext
eas build -p android --profile preview    # builds in the cloud and prints a download link and QR code
```

Install the APK by opening the link (or scanning the QR code) on the phone and allowing installs from
your browser, or download it and run `adb install match-pulse.apk`. For the Play Store, set the same variable for the `production`
environment and run `eas build -p android --profile production`. EAS creates and keeps the Android
signing key for you; nothing secret lives in this repository.

### Web preview

```bash
cd mobile
npm run export:web     # static site in mobile/dist (single-page app: serve index.html for every path)
```

## Data and credits

- Replays: [Cricsheet](https://cricsheet.org) ball-by-ball data, under the Open Data Commons
  Attribution License.
- Live scores: [CricketData.org](https://cricketdata.org) (optional key).
- Player photos: Wikipedia / Wikimedia Commons thumbnails only; everyone else gets initials.
- Flags: [Flagpedia](https://flagpedia.net) (flagcdn.com). No team or league logos, broadcaster
  branding or other player photos are used.

## Project note (for a 200-word summary)

**The problem.** A T20 match lasts about three and a half hours, but roughly twenty minutes decide
it. Busy fans cannot watch it all, scorecards give numbers without the story, and smaller matches
(associate nations, women's cricket, A teams) get almost no commentary at all.

**How Match Pulse helps.** Every match gets a Tension Meter from 0 to 100 built from win
probability, momentum swings and how late it is, so a fan sees at a glance whether to tune in or
safely skip. When a big moment lands, a one-line "Why it matters" alert explains it, and the app can
send a notification when a followed match crosses 70. "Catch me up" gives a 20-second brief in
English, Hinglish or Hindi, Players shows who is shaping the match, and Explain answers questions in
plain words, using only what has happened so far. Replays of real matches work offline, and
score-only live matches still get tension and alerts.

**AI tools.** The maths is plain code; the AI is only the storyteller. Groq-hosted open models
(gpt-oss 20B for quick lines, gpt-oss 120B for briefs and answers) turn structured match facts into
text, and a guard rejects any sentence containing a number not in the facts, falling back to
templates. The app itself was built with Claude Code.

## CI and release workflows

Two independent GitHub Actions workflows build Android with Expo prebuild and Gradle (not EAS; `eas.json`
is only for local EAS builds). iOS is not built in CI.

| Workflow | Trigger | Output |
|---|---|---|
| `dev-build.yml` | Manual (Actions > Development build > Run workflow), any branch | APK signed with the public debug key, named `...-debug-signed.apk`, kept 14 days as a workflow artifact. No tags, no releases. |
| `release.yml` | Pushing a tag `vX.Y.Z`, `vX.Y.Z-beta.N` or `vX.Y.Z-rc.N` | Signed APK + AAB + `SHA256SUMS.txt` on a GitHub Release. Beta and RC are pre-releases; the highest stable version is Latest. |

The release workflow refuses to continue when:
- the tag is badly formed or out of range (minor or patch above 99, beta or RC number above 39);
- the tag does not match `version` in `mobile/app.json` (`v0.1.0-rc.1` needs `0.1.0`);
- the tagged commit is not on `main`;
- a release for the tag already exists (nothing is overwritten);
- a signing secret is missing, or the keystore holds the Android debug key.

It builds the exact tagged commit, checks that the APK and AAB are signed with your key and carry the
expected version, creates a draft release with generated notes, uploads, downloads again to compare
checksums, and only then publishes. If any step fails, the draft is deleted (the tag stays).

Parts:
- `mobile/plugins/withAndroidReleaseSigning.js`: config plugin that makes prebuild sign release builds
  with `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and
  `ANDROID_KEY_PASSWORD`, and fail without them. Debug signing needs `-PmatchpulseDevSigning=true`.
- `.github/actions/android-build` and `.github/actions/project-checks`: shared steps.
- `.github/scripts/release-version.sh`: tag rules and versionCode
  (`X*1000000 + Y*10000 + Z*100 + stage`, stage = beta N, 40 + RC N, or 99 for stable).
  Run `bash .github/scripts/release-version.sh --self-test` after changing it.

One-time setup (repository Settings):
- Variables > Actions: `EXPO_PUBLIC_API_BASE_URL` (the deployed backend URL, ending in `/v1`).
- Environments: `android-release`, deployment tags limited to `v*`, holding the secrets
  `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
  A PKCS12 keystore (the keytool default) has one password: give both password secrets that value,
  without a trailing newline. The release run checks this before building.

To release: set `version` in `mobile/app.json`, merge to `main`, then
`git tag v0.1.0 && git push origin v0.1.0`. Keep the keystore and its passwords backed up outside the
repository: Android updates must be signed with the same key.
