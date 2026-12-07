# Seven-minute Loom walkthrough

Record the running full app at localhost:5173 or its complete Django deployment. Use your own voice and explain the decisions below. This file is a recording plan, not a completed Loom recording.

## 0:00–0:45 — Purpose and stack

“This is WeatherRoute, a React and Django route comparison app. It compares three routes using weather expected when a truck reaches each checkpoint. The assessment's load and weather rules drive the recommendation.”

Show the trip form. Explain that every route comparison uses live routing and forecast providers.

## 0:45–2:00 — Live request

Enter Chicago and Nashville, choose departure one hour ahead, 34,000 lb and 25-mile checkpoints. Compare routes. Explain city geocoding, routing alternatives and the loading/error states.

Show the three route summaries and map. Actual weather and the recommended route will vary with the current forecast.

## 2:00–3:00 — Map and checkpoints

Select another route, then a checkpoint. Read its ETA, wind, rain and snow values, category and reason. Explain that segment durations determine ETA; forecast timestamps and departure are timezone aware.

Change sampling from 25 to 10 miles and compare again. Show the increased checkpoint count and the destination endpoint.

## 3:00–4:00 — Forecast heatmap

Move the forecast slider from now to 24 and 48 hours. Toggle the heatmap and checkpoint layers. Explain that 49 corridor frames are preloaded, so sliding does not fetch new data. The heatmap is a corridor sample at the slider time; checkpoint risks stay tied to truck arrival times.

## 4:00–5:00 — Risk and recommendation

Use the live forecast to explain the current recommendation. Show exact 30,000/30,001 lb and 40,000/40,001 lb boundary cases in the automated tests rather than relying on a particular day’s weather.

Open Risk rules. Explain maximum condition risk, exact boundary assumptions and the greater-than load rules. Show that No Travel excludes a route. Explain the ordered ranking: Severe miles, High miles, distance-weighted average risk, then time. A safer route may take longer.

## 5:00–6:15 — Code and tests

Show risk.py, geometry.py and providers.py. Run the test commands in README. Highlight threshold/load boundary tests, unequal segment-time interpolation, exposure conservation, provider error handling and the complete planning fixture.

Explain batching, coordinate deduplication, caching and the bounded trip length. Show that test fixtures live outside the application source and are excluded from the shipped bundle.

## 6:15–7:00 — Deployment and limitations

Show Dockerfile and render.yaml. Explain same-origin Django serving the built React assets. State that public OSRM routes omit truck-specific restrictions and breaks; the tool implements the assessment but is not operational truck navigation.

Export a trip JSON. End with the repository and deployment links after those have actually been published. Upload the recording to your Loom account and put its actual share link in the submission.
