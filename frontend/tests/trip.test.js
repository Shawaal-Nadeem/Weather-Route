import test from "node:test";
import assert from "node:assert/strict";
import { classify, createTripFixture, LEVELS } from "./fixtures/trip.js";
test("load rules and exact thresholds", () => {
  for (const [wind, load, expected] of [
    [25, 0, 1],
    [35, 40000, 2],
    [35, 40001, 3],
    [45, 30000, 3],
    [45, 30001, 4],
    [55, 0, 4],
  ])
    assert.equal(classify(wind, 0, 0, load).score, expected);
  for (const [rain, expected] of [
    [0.1, 1],
    [0.25, 2],
    [0.5, 3],
    [1, 3],
    [1.001, 4],
  ])
    assert.equal(classify(0, rain, 0, 0).score, expected);
  for (const [snow, expected] of [
    [0.5, 1],
    [1, 2],
    [2, 3],
    [3, 3],
    [3.001, 4],
  ])
    assert.equal(classify(0, 0, snow, 0).score, expected);
});
test("trip fixture preserves distance, checkpoint interval, ETA and exclusions", () => {
  for (const spacing of [10, 25, 50]) {
    const data = createTripFixture({
      departure: new Date(Date.now() + 3600000).toISOString(),
      load: 34000,
      spacing,
    });
    assert.equal(data.routes.length, 3);
    assert.equal(data.heatmap.length, 49);
    for (const r of data.routes) {
      const c = r.checkpoints,
        s = r.summary;
      assert.equal(c[0].mile, 0);
      assert.equal(c.at(-1).mile, s.distance_miles);
      assert.ok(
        Math.abs(
          LEVELS.reduce((a, l) => a + s.risk_miles[l], 0) - s.distance_miles,
        ) < 1e-8,
      );
      for (let i = 1; i < c.length - 1; i++)
        assert.equal(c[i].mile, spacing * i);
      assert.ok(new Date(c.at(-1).eta) > new Date(c[0].eta));
    }
    assert.ok(
      data.routes.find((r) => r.id === data.recommended_id).summary.eligible,
    );
  }
});
