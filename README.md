# WeatherRoute

React + Django truck route planning with arrival-time weather, load-adjusted risk and a forecast corridor map.

## Local development

Requires Python 3.12 and Node 22 or newer.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
npm ci --prefix frontend
python manage.py runserver 127.0.0.1:8000
```

In another terminal:

```sh
npm run dev
```

Open http://127.0.0.1:5173. Enter origin, destination, departure and cargo weight, then compare routes. All planning requests use the Django API and live providers. No sample routes or simulated weather are included in the application bundle. Departure must be within the next 48 hours.

## Features

- Three distinct road-route alternatives, city geocoding and timezone-aware departures.
- Weather checkpoints every 10, 25 or 50 miles, plus origin and destination.
- ETAs calculated from route segment timing; hourly weather sampled at estimated arrival.
- Wind, rain and snow risk with cargo-weight overrides and five risk levels.
- Distance-weighted exposure and ordered route recommendations.
- Interactive route map, checkpoint table/details and trip export.
- Canvas corridor heatmap with 49 preloaded forecast frames and a 0–48-hour slider.
- Responsive layouts, keyboard controls and reduced-motion support.

## Risk and recommendation rules

The highest wind, rain or snow score determines checkpoint risk: Low=0, Moderate=1, High=2, Severe=3 and No Travel=4.

Wind intervals are <25, 25–<35, 35–<45, 45–<55 and ≥55 mph. Wind ≥55 mph prohibits travel for all loads. At 45–<55 mph, loads >30,000 lb prohibit travel. At 35–<45 mph, loads >40,000 lb become Severe. Exact load boundaries do not trigger greater-than rules.

Shared precipitation boundaries use the higher category: rain 0.10/0.25/0.50 in/hr and snow 0.5/1.0/2.0 in/hr. No Travel requires rain >1.00 in/hr or snow >3.0 in/hr, as specified.

Each segment takes the higher risk of its two checkpoints; every mile counts once. Average risk is distance-weighted. No Travel routes are excluded. Eligible routes are ranked by Severe miles, High miles, average score, then driving time. If every route is ineligible, no route is recommended.

Open-Meteo wind is requested in mph, liquid precipitation in inches, and snowfall is converted from centimetres to inches. Rain includes rain plus showers. For arrivals between hourly timestamps, the containing hour's end is used because precipitation rates describe the preceding hour. Missing forecast data produces an error, not a safe classification. The heatmap slider changes corridor-time conditions; checkpoint risks remain tied to arrival times.

## Project structure

```text
frontend/src/main.jsx        Trip form, comparisons and checkpoint interface
frontend/src/api.js          Live request and response handling
frontend/src/Map.jsx         Leaflet map and canvas heatmap
frontend/src/assets/         Bundled photograph and fonts
frontend/tests/fixtures/     Test-only synthetic inputs, excluded from the app
backend/routing/views.py     Input validation, caching and request guard
backend/routing/service.py   Planning orchestration
backend/routing/providers.py Routing, geocoding and weather adapters
backend/routing/geometry.py  Distance and time interpolation
backend/routing/risk.py      Risk, exposure and recommendation functions
```

## API

`GET /api/health` returns readiness. `POST /api/plan` accepts JSON:

```json
{
  "origin": "Chicago",
  "destination": "Nashville",
  "departure": "2026-12-04T15:00:00Z",
  "load": 34000,
  "spacing": 25
}
```

Use a current future departure. The response contains three GeoJSON routes, checkpoints with ETA/weather/risk, exposure summaries, nullable `recommended_id`, forecast start, 49 heatmap frames and source timestamps.

The planning endpoint is a public, stateless JSON computation. It uses no authentication cookies and stores no user records; CSRF exemption is limited to that endpoint. CORS grants access only to explicitly configured origins. Validation, request body limits, provider timeouts, a process-local request guard and error responses bound request behavior. `Retry-After` is returned when the guard rejects requests.

## Production deployment

### Vercel

Import the repository root as a **Django** project. The included `vercel.json`, root `manage.py`, `wsgi.py` and `pyproject.toml` configure the entrypoint, React build and 180-second function duration. Vercel installs Python dependencies and runs Django static collection; the custom build installs and compiles React. All image/font imports are fingerprinted into `dist/assets`, then collected with JS/CSS.

Set:

- `DEBUG=false`
- `SECRET_KEY`: a random value of at least 50 characters
- `ALLOWED_HOSTS`: your exact custom hostname, if used; Vercel-provided deployment/production hostnames are added automatically

The function duration must be supported by the selected Vercel plan. Vercel deployment has not been performed in this local session. See [Vercel's Django documentation](https://vercel.com/docs/frameworks/full-stack/django).

### Docker / Render

The Docker image builds React and serves it through Django, WhiteNoise and Gunicorn under a non-root user. No database is required.

```sh
cp .env.example .env
# Set SECRET_KEY in .env using a random value:
python -c "import secrets; print(secrets.token_urlsafe(64))"
docker compose up --build
```

Open http://localhost:8000. Compose disables HTTPS redirects only for this local HTTP check. Deployed builds default to HTTPS redirects, secure cookies, HSTS, content-type protection, a referrer policy and frame protection. Production startup rejects missing/placeholder secrets and missing host configuration.

`render.yaml` provides the Docker deployment, generated secret and health check. Render's deployment hostname is added automatically. Behind a proxy, ensure it sets `X-Forwarded-Proto` correctly.

### Separate React hosting

When deploying React separately, set `VITE_API_BASE_URL` to the Django origin at build time and configure the exact frontend origin in Django `CORS_ORIGINS`. A static frontend alone cannot perform Django planning requests.

### Operational limits

Provider responses are cached for ten minutes, routing for one hour and geocoding for one day. Forecast points are deduplicated to 0.001 degrees and fetched in batches of 30 with up to three concurrent requests. Routes are capped at 2,500 miles. Public provider endpoints have rate limits and no uptime guarantee. Before opening the app to sustained public traffic, provision provider capacity, shared caching/rate limiting across instances, monitoring and deployment-specific load tests. The built-in cache and request guard are process-local.

## Checks

```sh
python manage.py test routing
node --test frontend/tests/*.test.js
npm run build
python manage.py collectstatic --noinput
python manage.py check
```

Tests cover exact weather/load boundaries, exposure conservation, recommendation order/exclusion, unequal segment timing, all spacing intervals, hourly forecast selection, units, validation, provider failures, caching, request limits, security headers, missing asset handling and frontend response errors. Test fixtures are not imported by application code.

## Routing limitations

OSRM's driving profile does not apply truck height, axle or hazardous-material restrictions. Travel times omit live traffic, breaks and hours-of-service rules. City geocoding chooses the first matching place; use specific city names and verify the resolved route. Corridor heatmaps visualize sampled forecasts rather than radar. Checkpoints cannot detect every event between samples. Operational decisions require appropriate truck-restriction routing and official weather/road information.

## Sources and assets

- [OSRM](https://project-osrm.org/docs/v26.6.1/http/)
- [Open-Meteo forecasts](https://open-meteo.com/en/docs) and [geocoding](https://open-meteo.com/en/docs/geocoding-api)
- [OpenStreetMap attribution](https://www.openstreetmap.org/copyright) remains on the map
- Photo source and license: `docs/IMAGE-ASSET.txt`
- Font license: `frontend/src/assets/fonts/OFL.txt`
