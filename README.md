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

## Sections to be completed in later phases

- Replay data scripts (pick, build, photos) and how the engine works (phase 1)
- API reference and AI layer (phase 2)
- Live providers, caching and the daily budget (phase 3)
- Architecture diagram (phase 8)
- Deploying the backend to Render or Hugging Face Spaces (phase 8)
- Building the Android app with EAS and running on iOS with Expo Go (phase 8)
- CI and release workflows (pending approval)
