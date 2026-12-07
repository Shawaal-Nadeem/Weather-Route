# Verification record

Verified locally on December 4, 2026.

## Application behavior

The interface uses live planning exclusively. The data-mode selector, synthetic-route banner and photo-credit overlay have been removed. Photo and font sources/licenses remain in project documentation. Required map-provider attribution remains on the map. Test fixtures are outside application source and absent from the built JavaScript.

The browser successfully submitted Chicago to Nashville with a 34,000 lb load, displayed three real routes, and produced no console errors. Verified zero data-mode controls and zero photo-credit elements. Previous visual checks covered desktop/mobile crops, a 390px layout without horizontal overflow, checkpoint selection, all spacing controls, forecast slider, layer toggles and reduced-motion styling.

## Automated checks

- 19 Django tests passed: risk/load boundaries, precipitation thresholds, invalid weather, exposure conservation, recommendation order/exclusion, segment timing, spacing intervals, forecast hour selection/units, API validation, provider errors, cache behavior, rate limits/Retry-After, security headers and missing static files.
- Five Node tests passed: request/response handling, invalid JSON/HTML response rejection, network/provider failures, risk boundaries and fixture trip invariants.
- Django system checks passed.
- Vite production build and WhiteNoise static collection passed.
- Built application contains none of the sample-route names, synthetic-data banners or photo-credit UI strings.

## Production-mode smoke test

Started Gunicorn with DEBUG=false, a random strong secret and explicit allowed hosts. Verified:

- HTTP redirects to HTTPS.
- Proxy HTTPS requests serve the application document.
- Frame, content-type, referrer-policy and HSTS headers are present.
- Compiled JavaScript, CSS, image and both fonts return successful asset responses rather than HTML.
- Missing assets return 404.
- A real production-mode POST /api/plan returns three routes, 49 forecast frames and a recommendation.

## Deployment status and limits

This revision is local only. Docker/Render and Vercel configuration are included; neither a new hosted deployment nor a Docker image build was executed. The local Docker daemon is not running. Production-mode checks use Gunicorn directly.

A public release still requires deployment verification, provisioned provider capacity, shared rate limiting/caching across instances, monitoring and load tests. The current cache and request guard are process-local. Public OSRM/Open-Meteo endpoints are development services with usage limits. Truck-specific road restrictions, traffic and regulated driving breaks are outside the routing profile.

The earlier Sites-hosted build is a separate, older review build. No changes were published there after the request to work locally. No user GitHub repository was published. A walkthrough script is included; no Loom recording has been uploaded.
