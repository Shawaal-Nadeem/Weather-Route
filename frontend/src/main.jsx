import React, { useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  Truck,
  Route,
  MapPin,
  ArrowDownUp,
  Clock,
  ShieldCheck,
  Info,
  Layers,
  Check,
  Download,
  Navigation,
} from "lucide-react";
import TripMap from "./Map";
import { LEVELS } from "./riskLevels";
import { requestTrip } from "./api";
import "./styles.css";
import "./polish.css";
import RoadHero from "./RoadHero";
const initial = new Date(Date.now() + 3600000);
initial.setMinutes(0, 0, 0);
const localDate = (d) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const duration = (s) => {
  const minutes = Math.round(s / 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};
const time = (t) =>
  new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dateTime = (t) =>
  new Date(t).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const initialForm = {
  origin: "",
  destination: "",
  departure: localDate(initial),
  load: "",
  spacing: 25,
};
const params = new URLSearchParams(location.search);
if (params.has("mode")) {
  const url = new URL(location.href);
  url.searchParams.delete("mode");
  history.replaceState(null, "", url);
}
function Risk({ score }) {
  return (
    <span className={`risk risk-${score}`}>
      <span className="risk-mark" aria-hidden="true" />
      {LEVELS[score]}
    </span>
  );
}
function App() {
  const [form, setForm] = useState(initialForm),
    [data, setData] = useState(null),
    [selected, setSelected] = useState(null),
    [checkpoint, setCheckpoint] = useState(null),
    [hour, setHour] = useState(
      Math.min(48, Math.max(0, Number(params.get("hour")) || 0)),
    ),
    [heatVisible, setHeatVisible] = useState(true),
    [checkpointsVisible, setCheckpointsVisible] = useState(true),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [showRules, setShowRules] = useState(false),
    [dirty, setDirty] = useState(false);
  const chooseRoute = useCallback((id) => {
      setSelected(id);
      setCheckpoint(null);
    }, []),
    chooseCheckpoint = useCallback((p) => setCheckpoint(p), []);
  const route = data?.routes.find((r) => r.id === selected) || data?.routes[0],
    recommended = data?.routes.find((r) => r.id === data.recommended_id);
  const update = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
  };
  function setQuery(key, value) {
    const url = new URL(location.href);
    url.searchParams.set(key, value);
    history.replaceState(null, "", url);
  }
  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    setCheckpoint(null);
    try {
      const payload = {
        ...form,
        load: Number(form.load),
        spacing: Number(form.spacing),
        departure: new Date(form.departure).toISOString(),
      };
      if (
        new Date(payload.departure) < new Date(Date.now() - 300000) ||
        new Date(payload.departure) > new Date(Date.now() + 48 * 3600000)
      )
        throw new Error("Choose a departure within the next 48 hours.");
      const result = await requestTrip(payload);
      setData(result);
      setSelected(result.recommended_id || result.routes[0].id);
      setDirty(false);
    } catch (e) {
      setError(
        e.name === "TimeoutError"
          ? "Planning took longer than expected. Please try again."
          : e.message,
      );
    } finally {
      setLoading(false);
    }
  }
  function exportTrip() {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `weather-route-${new Date(data.departure).toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  const rows = route?.checkpoints || [];
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/" aria-label="WeatherRoute home">
          <Route size={27} strokeWidth={2.5} />
          <span>
            Weather<span className="brand-light">Route</span>
          </span>
        </a>
        <span className="product-label">Truck route planner</span>
        <div className="header-actions">
          <button
            className="text-button"
            onClick={() => setShowRules((v) => !v)}
          >
            <Info size={16} />
            Risk rules
          </button>
        </div>
      </header>
      <main>
        <RoadHero />
        {showRules && (
          <section
            className="rules-panel"
            id="risk-rules"
            aria-label="Risk rules"
          >
            <div className="section-heading">
              <h2>How weather risk is calculated</h2>
              <button className="secondary" onClick={() => setShowRules(false)}>
                Close rules
              </button>
            </div>
            <p>
              The highest wind, rain or snow category becomes checkpoint risk.
              Shared rain/snow boundaries take the higher category.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Condition</th>
                    {LEVELS.map((l) => (
                      <th key={l}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>Wind (mph)</th>
                    <td>&lt;25</td>
                    <td>25 to &lt;35</td>
                    <td>35 to &lt;45</td>
                    <td>45 to &lt;55</td>
                    <td>≥55</td>
                  </tr>
                  <tr>
                    <th>Rain (in/hr)</th>
                    <td>&lt;0.10</td>
                    <td>0.10 to &lt;0.25</td>
                    <td>0.25 to &lt;0.50</td>
                    <td>0.50 to 1.00</td>
                    <td>&gt;1.00</td>
                  </tr>
                  <tr>
                    <th>Snow (in/hr)</th>
                    <td>&lt;0.5</td>
                    <td>0.5 to &lt;1.0</td>
                    <td>1.0 to &lt;2.0</td>
                    <td>2.0 to 3.0</td>
                    <td>&gt;3.0</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              Wind ≥55 mph: No Travel for all loads. Wind 45 to &lt;55 mph with
              load &gt;30,000 lb: No Travel. Wind 35 to &lt;45 mph with load
              &gt;40,000 lb: Severe.
            </p>
            <p>
              A segment takes the higher risk of its two checkpoints. No Travel
              routes are excluded; remaining routes are ranked by Severe miles,
              High miles, distance-weighted average risk, then duration.
            </p>
          </section>
        )}
        <div className="planner-heading">
          <div>
            <h2>Plan your next trip</h2>
            <p>Every route. Every checkpoint. Weather in view.</p>
          </div>
          <span>
            <ShieldCheck size={17} />
            Load-aware planning
          </span>
        </div>
        <div className="workspace" id="trip-planner">
          <aside className="trip-panel">
            <div className="panel-title">
              <h2>Your trip</h2>
              <Navigation size={18} />
            </div>
            <form onSubmit={submit}>
              <div className="locations">
                <label htmlFor="origin">
                  <span className="location-letter">A</span>Origin
                </label>
                <input
                  id="origin"
                  value={form.origin}
                  onChange={(e) => update("origin", e.target.value)}
                  disabled={loading}
                  required
                  placeholder="Enter a city"
                  maxLength={120}
                />
                <div className="location-connector" aria-hidden="true" />
                <label htmlFor="destination">
                  <span className="location-letter destination-letter">B</span>
                  Destination
                </label>
                <input
                  id="destination"
                  value={form.destination}
                  onChange={(e) => update("destination", e.target.value)}
                  disabled={loading}
                  required
                  placeholder="Enter a city"
                  maxLength={120}
                />
                <button
                  className="swap icon-button"
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      origin: f.destination,
                      destination: f.origin,
                    }));
                    setDirty(true);
                  }}
                  aria-label="Swap origin and destination"
                >
                  <ArrowDownUp size={15} />
                </button>
              </div>
              <label htmlFor="departure">
                Departure <span className="muted">(your local time)</span>
              </label>
              <input
                id="departure"
                type="datetime-local"
                value={form.departure}
                onChange={(e) => update("departure", e.target.value)}
                required
                disabled={loading}
              />
              <label htmlFor="load">Load weight</label>
              <div className="unit-input">
                <input
                  id="load"
                  placeholder="Enter load weight"
                  type="number"
                  min="0"
                  max="100000"
                  step="1"
                  value={form.load}
                  onChange={(e) => update("load", e.target.value)}
                  required
                  disabled={loading}
                />
                <span>lb</span>
              </div>
              <fieldset disabled={loading}>
                <legend>Weather checkpoints</legend>
                <div className="segmented">
                  {[10, 25, 50].map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={Number(form.spacing) === s}
                      className={Number(form.spacing) === s ? "active" : ""}
                      onClick={() => update("spacing", s)}
                    >
                      {s} mi
                    </button>
                  ))}
                </div>
              </fieldset>
              <p className="helper">
                Sample weather at each estimated arrival.
              </p>
              <button className="primary" type="submit" disabled={loading}>
                <Route size={18} />
                {loading ? "Comparing routes…" : "Compare routes"}
              </button>
              {dirty && !loading && (
                <p className="pending" role="status">
                  Inputs changed. Compare to update results.
                </p>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
            </form>
            <div className="trip-note">
              <ShieldCheck size={20} />
              <p>
                Load matters.
                <br />
                <span>Heavy loads can increase wind risk.</span>
              </p>
            </div>
          </aside>
          <section
            className={`map-panel ${loading ? "is-loading" : ""}`}
            aria-label="Route map"
            aria-busy={loading}
          >
            <div className="map-toolbar">
              <h2>
                <MapPin size={17} />
                Route overview
              </h2>
              <div className="map-toggles">
                <label>
                  <input
                    type="checkbox"
                    checked={checkpointsVisible}
                    onChange={(e) => setCheckpointsVisible(e.target.checked)}
                  />
                  Checkpoints
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={heatVisible}
                    onChange={(e) => setHeatVisible(e.target.checked)}
                  />
                  <Layers size={15} />
                  Weather heatmap
                </label>
              </div>
            </div>
            <TripMap
              data={data}
              selected={selected}
              onSelect={chooseRoute}
              checkpoint={checkpoint}
              onCheckpoint={chooseCheckpoint}
              hour={hour}
              heatVisible={heatVisible}
              checkpointsVisible={checkpointsVisible}
            />
            {loading && (
              <div className="loading-overlay" role="status">
                <div className="planning-loader" aria-hidden="true">
                  <Truck size={27} />
                  <span />
                </div>
                <strong>Checking roads and weather</strong>
                <span>
                  Sampling forecasts at arrival times. This may take a minute.
                </span>
              </div>
            )}
            <div className="forecast-bar">
              <div className="forecast-heading">
                <span>
                  <Clock size={16} />
                  Corridor forecast
                </span>
                <strong>
                  {data
                    ? dateTime(
                        new Date(
                          new Date(data.forecast_start).getTime() + hour * 36e5,
                        ),
                      )
                    : "Plan a trip to view weather"}
                </strong>
                <span className="forecast-offset">+{hour}h</span>
              </div>
              <input
                aria-label="Forecast hours ahead"
                type="range"
                min="0"
                max="48"
                step="1"
                value={hour}
                disabled={!data}
                onChange={(e) => {
                  setHour(Number(e.target.value));
                  setQuery("hour", e.target.value);
                }}
              />
              <div className="slider-labels">
                <span>Now</span>
                <span>+12h</span>
                <span>+24h</span>
                <span>+36h</span>
                <span>+48h</span>
              </div>
            </div>
            <div className="map-legend">
              {LEVELS.map((_, i) => (
                <Risk key={i} score={i} />
              ))}
              <span>Colors show load-adjusted weather risk</span>
            </div>
          </section>
        </div>
        <section
          className="results"
          aria-label="Route comparison"
          aria-live="polite"
        >
          <div className="section-heading">
            <div>
              <h2>{data ? "Three ways to get there" : "Find your route"}</h2>
              <p>
                {data
                  ? "Compare risk exposure and estimated driving time."
                  : "Enter your cities and departure to compare three route options."}
              </p>
            </div>
            {data && (
              <button className="secondary" onClick={exportTrip}>
                <Download size={16} />
                Export trip
              </button>
            )}
          </div>
          {data && (
            <>
              <div
                className={`recommendation ${!recommended ? "blocked" : ""}`}
              >
                <ShieldCheck size={20} />
                <div>
                  <strong>
                    {recommended
                      ? `${recommended.name} is recommended`
                      : "No route is recommended"}
                  </strong>
                  <span>
                    {recommended
                      ? "Ranked by fewest Severe miles, then High miles, average risk and time."
                      : "All routes contain No Travel conditions. Change your departure and compare again."}
                  </span>
                </div>
              </div>
              <div className="route-grid" key={data.generated_at}>
                {data.routes.map((r, i) => {
                  const s = r.summary;
                  return (
                    <button
                      className={`route-card ${selected === r.id ? "selected" : ""}`}
                      key={r.id}
                      onClick={() => chooseRoute(r.id)}
                      aria-pressed={selected === r.id}
                    >
                      <div className="route-card-top">
                        <span className="route-index">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="route-name">{r.name}</span>
                        {r.id === data.recommended_id ? (
                          <span className="recommended-label">
                            <Check size={14} />
                            Recommended
                          </span>
                        ) : !s.eligible ? (
                          <span className="blocked-label">No Travel</span>
                        ) : null}
                      </div>
                      <p>{r.via || "Road route from routing provider"}</p>
                      <div className="route-measures">
                        <strong>{duration(s.duration_seconds)}</strong>
                        <span>
                          {Math.round(s.distance_miles).toLocaleString()} mi
                        </span>
                        <Risk score={s.max_risk} />
                      </div>
                      <div
                        className="exposure-bar"
                        role="img"
                        aria-label={LEVELS.map(
                          (l) => `${l}: ${s.risk_miles[l].toFixed(1)} miles`,
                        ).join(", ")}
                      >
                        {LEVELS.map((l, j) => (
                          <span
                            className={`exposure-${j}`}
                            key={l}
                            style={{
                              flexGrow: s.risk_miles[l] / s.distance_miles,
                            }}
                          />
                        ))}
                      </div>
                      <div className="route-exposure">
                        <span>{Math.round(s.risk_miles.Severe)} mi severe</span>
                        <span>{Math.round(s.risk_miles.High)} mi high</span>
                        <span>Avg {s.average_risk.toFixed(2)}/4</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
        {route && (
          <section className="checkpoints-section">
            <div className="section-heading">
              <div>
                <h2>Weather along {route.name.toLowerCase()}</h2>
                <p>
                  {rows.length} checkpoints, every {data.spacing} miles plus
                  destination. Times shown in your local timezone.
                </p>
              </div>
              <span className="eta-label">
                <Clock size={16} />
                Arrival {dateTime(rows.at(-1).eta)}
              </span>
            </div>
            <div className="checkpoint-layout">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Checkpoint</th>
                      <th>Arrival</th>
                      <th>Wind</th>
                      <th>Rain</th>
                      <th>Snow</th>
                      <th>Risk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p, i) => (
                      <tr
                        key={p.id}
                        className={checkpoint?.id === p.id ? "focused-row" : ""}
                      >
                        <td>
                          <button
                            className="checkpoint-button"
                            onClick={() => setCheckpoint(p)}
                          >
                            {i === 0
                              ? "Origin"
                              : i === rows.length - 1
                                ? "Destination"
                                : `Mile ${p.mile.toFixed(0)}`}
                          </button>
                        </td>
                        <td title={dateTime(p.eta)}>{time(p.eta)}</td>
                        <td>
                          {p.weather.wind.toFixed(1)} <span>mph</span>
                        </td>
                        <td>
                          {p.weather.rain.toFixed(2)} <span>in/h</span>
                        </td>
                        <td>
                          {p.weather.snow.toFixed(2)} <span>in/h</span>
                        </td>
                        <td>
                          <Risk score={p.risk.score} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <aside
                className="checkpoint-detail"
                key={checkpoint?.id || "empty"}
              >
                <h3>
                  {checkpoint
                    ? `Mile ${checkpoint.mile.toFixed(1)}`
                    : "Checkpoint details"}
                </h3>
                {checkpoint ? (
                  <>
                    <Risk score={checkpoint.risk.score} />
                    <p>{checkpoint.risk.reason}</p>
                    <dl>
                      <dt>Estimated arrival</dt>
                      <dd>{dateTime(checkpoint.eta)}</dd>
                      <dt>Temperature</dt>
                      <dd>{checkpoint.weather.temperature.toFixed(0)} °F</dd>
                      <dt>Coordinates</dt>
                      <dd>
                        {checkpoint.latitude.toFixed(3)},{" "}
                        {checkpoint.longitude.toFixed(3)}
                      </dd>
                    </dl>
                    <button
                      className="text-button"
                      onClick={() => setCheckpoint(null)}
                    >
                      Clear selection
                    </button>
                  </>
                ) : (
                  <>
                    <MapPin size={30} />
                    <p>
                      Select a checkpoint on the map or in the table to inspect
                      its weather and risk.
                    </p>
                    <span className="muted">
                      Checkpoint risk uses arrival-time weather. The slider
                      changes the corridor heatmap only.
                    </span>
                  </>
                )}
              </aside>
            </div>
          </section>
        )}
        <footer>
          <span>
            {data?.notice ||
              "OSRM routes use a driving profile. Verify truck restrictions before travel."}
          </span>
        </footer>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
