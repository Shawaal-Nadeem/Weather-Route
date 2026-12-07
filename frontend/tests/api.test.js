import test from "node:test";
import assert from "node:assert/strict";
import { requestTrip } from "../src/api.js";
import { createTripFixture } from "./fixtures/trip.js";

const payload = {
  origin: "Chicago",
  destination: "Nashville",
  load: 34000,
  spacing: 25,
  departure: new Date(Date.now() + 3600000).toISOString(),
};
test("trip API accepts a complete response", async () => {
  const data = createTripFixture(payload);
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "/api/plan");
      assert.equal(options.method, "POST");
      assert.equal(JSON.parse(options.body).origin, "Chicago");
      return new Response(JSON.stringify(data));
    };
    assert.equal((await requestTrip(payload)).routes.length, 3);
  } finally {
    globalThis.fetch = original;
  }
});
test("service HTML and malformed successful responses show a retry message", async () => {
  const original = globalThis.fetch;
  try {
    for (const body of [
      "<html>Unavailable</html>",
      JSON.stringify({ routes: [] }),
    ]) {
      globalThis.fetch = async () => new Response(body);
      await assert.rejects(requestTrip(payload), /temporarily unavailable/);
    }
  } finally {
    globalThis.fetch = original;
  }
});
test("provider and network failures remain errors, without fabricated data", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: "No city found" }), { status: 400 });
    await assert.rejects(requestTrip(payload), /No city found/);
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    await assert.rejects(requestTrip(payload), /Unable to connect/);
  } finally {
    globalThis.fetch = original;
  }
});
