import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed } from "lucide-react";
import { LEVELS } from "./riskLevels";

function HeatLayer() {
  return L.Layer.extend({
    onAdd(map) {
      this._map = map;
      this.canvas = L.DomUtil.create("canvas", "corridor-heat");
      this.canvas.setAttribute("aria-hidden", "true");
      map.getPane("heatmapPane").appendChild(this.canvas);
      map.on("moveend zoomend resize", this.draw, this);
      this.draw();
    },
    onRemove(map) {
      map.off("moveend zoomend resize", this.draw, this);
      this.canvas.remove();
    },
    setFrame(points, colors) {
      this.points = points;
      this.colors = colors;
      this.draw();
    },
    draw() {
      if (!this._map) return;
      const size = this._map.getSize(),
        pos = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this.canvas, pos);
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = size.x * dpr;
      this.canvas.height = size.y * dpr;
      this.canvas.style.width = size.x + "px";
      this.canvas.style.height = size.y + "px";
      const ctx = this.canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      (this.points || []).forEach((p) => {
        const xy = this._map.latLngToContainerPoint([p.latitude, p.longitude]);
        const radius = Math.min(100, Math.max(22, this._map.getZoom() * 7));
        const gradient = ctx.createRadialGradient(
          xy.x,
          xy.y,
          0,
          xy.x,
          xy.y,
          radius,
        );
        gradient.addColorStop(0, this.colors[p.score] + "26");
        gradient.addColorStop(1, this.colors[p.score] + "00");
        ctx.fillStyle = gradient;
        ctx.fillRect(xy.x - radius, xy.y - radius, radius * 2, radius * 2);
      });
    },
  });
}
export default function TripMap({
  data,
  selected,
  onSelect,
  checkpoint,
  onCheckpoint,
  hour,
  heatVisible,
  checkpointsVisible,
}) {
  const el = useRef(),
    map = useRef(),
    layers = useRef(),
    heat = useRef(),
    colors = useRef([]);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    colors.current = LEVELS.map((_, i) =>
      style.getPropertyValue(`--risk-${i}`).trim(),
    );
    const m = L.map(el.current, {
      zoomControl: false,
      preferCanvas: true,
      scrollWheelZoom: true,
    }).setView([39, -86.5], 6);
    map.current = m;
    m.createPane("heatmapPane").style.zIndex = "350";
    L.control.zoom({ position: "topright" }).addTo(m);
    const tiles = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      },
    ).addTo(m);
    tiles.on("tileerror", () => setTileError(true));
    tiles.on("load", () => setTileError(false));
    layers.current = L.layerGroup().addTo(m);
    heat.current = new (HeatLayer())();
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(el.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    if (data)
      map.current.fitBounds(
        L.latLngBounds(
          data.routes.flatMap((r) =>
            r.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
          ),
        ),
        { padding: [45, 45], animate: false },
      );
  }, [data]);
  useEffect(() => {
    if (!map.current) return;
    layers.current.clearLayers();
    if (!data) return;
    const ordered = [...data.routes].sort(
      (a, b) => (a.id === selected ? 1 : 0) - (b.id === selected ? 1 : 0),
    );
    ordered.forEach((r) => {
      const active = r.id === selected,
        coords = r.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
      L.polyline(coords, {
        color: getComputedStyle(document.documentElement)
          .getPropertyValue("--map-outline")
          .trim(),
        weight: active ? 9 : 6,
        opacity: 1,
      }).addTo(layers.current);
      const line = L.polyline(coords, {
        color: active
          ? getComputedStyle(document.documentElement)
              .getPropertyValue("--color-accent")
              .trim()
          : getComputedStyle(document.documentElement)
              .getPropertyValue("--map-alternate")
              .trim(),
        weight: active ? 5 : 3,
        opacity: active ? 1 : 0.8,
        dashArray: active ? null : "7 6",
      }).addTo(layers.current);
      const text = document.createElement("span");
      text.textContent = `${r.name}: ${Math.round(r.summary.distance_miles)} mi, ${LEVELS[r.summary.max_risk]}`;
      line.bindTooltip(text);
      line.on("click", () => onSelect(r.id));
      if (checkpointsVisible)
        r.checkpoints.forEach((p) => {
          const focus = checkpoint?.id === p.id;
          const marker = L.circleMarker([p.latitude, p.longitude], {
            radius: focus ? 9 : active ? 5 : 3,
            fillColor: colors.current[p.risk.score],
            color: getComputedStyle(document.documentElement)
              .getPropertyValue("--map-outline")
              .trim(),
            weight: focus ? 3 : 1.5,
            fillOpacity: 1,
          }).addTo(layers.current);
          const t = document.createElement("span");
          t.textContent = `Mile ${Math.round(p.mile)}: ${p.risk.level} — ${new Date(p.eta).toLocaleString()}`;
          marker.bindTooltip(t);
          marker.on("click", () => {
            onSelect(r.id);
            onCheckpoint(p);
          });
        });
    });
    const route = data.routes.find((r) => r.id === selected) || data.routes[0];
    [route.geometry.coordinates[0], route.geometry.coordinates.at(-1)].forEach(
      ([lon, lat], i) =>
        L.marker([lat, lon], {
          icon: L.divIcon({
            className: "endpoint",
            html: i ? "B" : "A",
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          }),
        }).addTo(layers.current),
    );
  }, [data, selected, checkpoint, checkpointsVisible, onSelect, onCheckpoint]);
  useEffect(() => {
    if (!heat.current) return;
    if (heatVisible && data) {
      heat.current.addTo(map.current);
      heat.current.setFrame(data.heatmap[hour], colors.current);
    } else heat.current.remove();
  }, [data, hour, heatVisible]);
  function recenter() {
    if (data)
      map.current.fitBounds(
        L.latLngBounds(
          data.routes.flatMap((r) =>
            r.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
          ),
        ),
        { padding: [45, 45] },
      );
  }
  return (
    <div className="map-wrap">
      <div
        ref={el}
        className="map"
        aria-label="Interactive map showing route alternatives, weather risk and checkpoints"
      />
      <button
        className="map-fit icon-button"
        onClick={recenter}
        aria-label="Fit all routes"
        title="Fit all routes"
      >
        <LocateFixed size={19} />
      </button>
      {tileError && (
        <div className="map-warning" role="status">
          Map tiles unavailable. Route overlays remain visible.
        </div>
      )}
      {!data && (
        <div className="map-empty">
          <strong>Your next trip, in view.</strong>
          <span>Plan a trip to compare routes and weather.</span>
        </div>
      )}
    </div>
  );
}
