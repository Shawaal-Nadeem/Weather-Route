const API = (import.meta.env?.VITE_API_BASE_URL || "").replace(/\/$/, "");
const SERVICE_ERROR =
  "Route planning is temporarily unavailable. Please try again shortly.";

function hasTripData(data) {
  return (
    data &&
    Array.isArray(data.routes) &&
    data.routes.length === 3 &&
    data.routes.every(
      (route) =>
        typeof route.id === "string" &&
        route.geometry?.type === "LineString" &&
        Array.isArray(route.geometry.coordinates) &&
        route.geometry.coordinates.length >= 2 &&
        Array.isArray(route.checkpoints) &&
        route.checkpoints.length >= 2 &&
        route.summary &&
        Number.isFinite(route.summary.duration_seconds) &&
        Number.isFinite(route.summary.distance_miles),
    ) &&
    Array.isArray(data.heatmap) &&
    data.heatmap.length === 49 &&
    data.heatmap.every(Array.isArray) &&
    Number.isFinite(Date.parse(data.forecast_start))
  );
}

export async function requestTrip(payload) {
  let response;
  try {
    response = await fetch(`${API}/api/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(180000),
    });
  } catch (error) {
    if (error.name === "TimeoutError") throw error;
    throw new Error("Unable to connect. Check your connection and try again.");
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(SERVICE_ERROR);
  }
  if (!response.ok)
    throw new Error(
      typeof data?.error === "string" ? data.error : SERVICE_ERROR,
    );
  if (!hasTripData(data)) throw new Error(SERVICE_ERROR);
  return data;
}
