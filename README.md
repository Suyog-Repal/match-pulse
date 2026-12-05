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
npm run export:web            # static web build in mobile/dist
```

On a physical phone, use your computer's LAN IP in `EXPO_PUBLIC_API_BASE_URL`, not `localhost`.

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

## Sections to be completed in later phases

- API reference and AI layer (phase 2)
- Live providers, caching and the daily budget (phase 3)
- Architecture diagram (phase 8)
- Deploying the backend to Render or Hugging Face Spaces (phase 8)
- Building the Android app with EAS and running on iOS with Expo Go (phase 8)
- CI and release workflows (pending approval)
