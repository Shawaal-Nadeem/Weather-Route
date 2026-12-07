// Explicit, deterministic synthetic scenario. Never used as a fallback for live errors.
export const LEVELS = ["Low", "Moderate", "High", "Severe", "No Travel"];
export function classify(wind, rain, snow, load) {
  let w = wind >= 55 ? 4 : wind >= 45 ? 3 : wind >= 35 ? 2 : wind >= 25 ? 1 : 0;
  if (wind >= 45 && load > 30000) w = 4;
  else if (wind >= 35 && load > 40000) w = Math.max(w, 3);
  const r =
    rain > 1 ? 4 : rain >= 0.5 ? 3 : rain >= 0.25 ? 2 : rain >= 0.1 ? 1 : 0;
  const s = snow > 3 ? 4 : snow >= 2 ? 3 : snow >= 1 ? 2 : snow >= 0.5 ? 1 : 0;
  const score = Math.max(w, r, s);
  return {
    score,
    level: LEVELS[score],
    reason:
      score === 0
        ? "Below all weather thresholds"
        : w === score
          ? `Wind ${wind.toFixed(1)} mph${(wind >= 45 && load > 30000) || (wind >= 35 && wind < 45 && load > 40000) ? "; load rule applies" : ""}`
          : r === score
            ? `Rain ${rain.toFixed(2)} in/hr`
            : `Snow ${snow.toFixed(2)} in/hr`,
  };
}
function miles(a, b) {
  const r = Math.PI / 180;
  const d =
    Math.sin(((b[1] - a[1]) * r) / 2) ** 2 +
    Math.cos(a[1] * r) *
      Math.cos(b[1] * r) *
      Math.sin(((b[0] - a[0]) * r) / 2) ** 2;
  return 3958.76 * 2 * Math.asin(Math.sqrt(d));
}
function weather(lon, lat, hour) {
  const storm = Math.exp(
    -((lon + 87.6) ** 2 / 1.6 + (lat - 39.2 + hour * 0.025) ** 2 / 2.5),
  );
  return {
    wind: 16 + storm * 37,
    rain: storm * 0.38,
    snow: 0,
    temperature: 47 - storm * 10,
  };
}
export function createTripFixture({ departure, load, spacing }) {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  const raw = [
    {
      name: "Central corridor",
      via: "Indianapolis & Louisville",
      coords: [
        [-87.63, 41.88],
        [-87.6, 41.58],
        [-87.35, 41.48],
        [-87.05, 41.25],
        [-86.89, 40.76],
        [-86.46, 40.09],
        [-86.16, 39.77],
        [-85.96, 39.2],
        [-85.76, 38.25],
        [-85.89, 37.7],
        [-86.25, 37.13],
        [-86.44, 36.99],
        [-86.78, 36.16],
      ],
      factor: 1.09,
      speed: 58,
    },
    {
      name: "Western corridor",
      via: "Champaign & Evansville",
      coords: [
        [-87.63, 41.88],
        [-87.72, 41.5],
        [-87.91, 41.12],
        [-87.95, 40.5],
        [-88.24, 40.12],
        [-88.18, 39.5],
        [-88.1, 38.8],
        [-87.57, 37.97],
        [-87.4, 37.6],
        [-87.16, 36.86],
        [-86.78, 36.16],
      ],
      factor: 1.12,
      speed: 60,
    },
    {
      name: "Eastern corridor",
      via: "Cincinnati & Lexington",
      coords: [
        [-87.63, 41.88],
        [-87.05, 41.25],
        [-86.46, 40.09],
        [-86.16, 39.77],
        [-85.35, 39.3],
        [-84.51, 39.1],
        [-84.52, 38.05],
        [-84.92, 37.6],
        [-85.3, 37.1],
        [-86.1, 36.75],
        [-86.78, 36.16],
      ],
      factor: 1.08,
      speed: 59,
    },
  ];
  const offset = (new Date(departure) - start) / 36e5;
  const routes = raw.map((r, index) => {
    const lengths = r.coords
      .slice(1)
      .map((p, i) => miles(r.coords[i], p) * r.factor);
    const distance = lengths.reduce((a, b) => a + b, 0);
    const duration = (distance / r.speed) * 3600;
    const targets = Array.from(
      { length: Math.ceil(distance / spacing) },
      (_, i) => i * spacing,
    ).concat(distance);
    const checkpoints = targets.map((mile, i) => {
      let before = 0,
        j = 0;
      while (j < lengths.length - 1 && before + lengths[j] < mile) {
        before += lengths[j++];
      }
      const f = (mile - before) / lengths[j],
        a = r.coords[j],
        b = r.coords[j + 1];
      const longitude = a[0] + (b[0] - a[0]) * f,
        latitude = a[1] + (b[1] - a[1]) * f,
        elapsed_seconds = (mile / r.speed) * 3600;
      const w = weather(longitude, latitude, offset + elapsed_seconds / 3600);
      return {
        id: `route-${index + 1}-${i}`,
        mile,
        longitude,
        latitude,
        elapsed_seconds,
        eta: new Date(
          new Date(departure).getTime() + elapsed_seconds * 1000,
        ).toISOString(),
        weather: w,
        risk: classify(w.wind, w.rain, w.snow, load),
      };
    });
    const risk_miles = Object.fromEntries(LEVELS.map((l) => [l, 0]));
    checkpoints
      .slice(1)
      .forEach(
        (p, i) =>
          (risk_miles[
            LEVELS[Math.max(p.risk.score, checkpoints[i].risk.score)]
          ] += p.mile - checkpoints[i].mile),
      );
    return {
      id: `route-${index + 1}`,
      name: r.name,
      via: r.via,
      geometry: { type: "LineString", coordinates: r.coords },
      checkpoints,
      summary: {
        distance_miles: distance,
        duration_seconds: duration,
        risk_miles,
        average_risk:
          LEVELS.reduce((s, l, i) => s + risk_miles[l] * i, 0) / distance,
        eligible: checkpoints.every((p) => p.risk.score < 4),
        max_risk: Math.max(...checkpoints.map((p) => p.risk.score)),
      },
    };
  });
  const eligible = routes
    .filter((r) => r.summary.eligible)
    .sort((a, b) => {
      const x = a.summary,
        y = b.summary;
      return (
        x.risk_miles.Severe - y.risk_miles.Severe ||
        x.risk_miles.High - y.risk_miles.High ||
        x.average_risk - y.average_risk ||
        x.duration_seconds - y.duration_seconds
      );
    });
  const corridor = [];
  for (let lat = 36; lat <= 42; lat += 0.4)
    for (let lon = -88.6; lon <= -84.2; lon += 0.4) {
      if (
        routes.some((r) =>
          r.checkpoints.some(
            (p) =>
              Math.hypot(p.latitude - lat, (p.longitude - lon) * 0.8) < 0.6,
          ),
        )
      )
        corridor.push({ latitude: lat, longitude: lon });
    }
  return {
    mode: "demo",
    origin: { name: "Chicago, Illinois, US" },
    destination: { name: "Nashville, Tennessee, US" },
    departure,
    load,
    spacing,
    routes,
    recommended_id: eligible[0]?.id ?? null,
    forecast_start: start.toISOString(),
    heatmap: Array.from({ length: 49 }, (_, h) =>
      corridor.map((p) => {
        const w = weather(p.longitude, p.latitude, h);
        return { ...p, score: classify(w.wind, w.rain, w.snow, load).score };
      }),
    ),
    notice:
      "Synthetic routes and weather for demonstration. These lines are illustrative, not turn-by-turn directions.",
    sources: ["Synthetic demo fixture"],
    generated_at: new Date().toISOString(),
  };
}
