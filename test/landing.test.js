"use strict";

const { afterEach, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createLiveGame } = require("../scripts/lib/live-game.js");

const ABLE = "/pa/units/commanders/imperial_able/imperial_able.json";
const BAKER = "/pa/units/commanders/imperial_baker/imperial_baker.json";

let env;
let landing;

beforeEach(() => {
  env = createLiveGame();
  env.celestialData([{ name: "Alpha" }, { name: "Beta" }, { name: "Gamma" }]);
  landing = env.module("landing.js");
});

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

function lines() {
  return env.said().map((line) => [line.from, line.key, line.planet]);
}

describe("landing.location", () => {
  it("announces the planet each ally's commanders landed on", async () => {
    env.setUnits(1, 2, { [ABLE]: 1 });
    env.setUnits(3, 0, { [BAKER]: 1 });
    env.setUnits(3, 1, { [ABLE]: 1 });

    landing.location(
      [1, 3],
      [
        { name: "Solo", commanders: [ABLE] },
        { name: "Pair", commanders: [ABLE, BAKER] },
      ]
    );
    await env.advance(10);

    assert.deepEqual(lines(), [
      ["Solo", "landing", "Gamma"],
      ["Pair", "landing", "Alpha"],
      ["Pair", "landing", "Beta"],
    ]);
  });

  it("looks again every six seconds until the commander shows", async () => {
    landing.location([1], [{ name: "Solo", commanders: [ABLE] }]);
    await env.advance(12010);
    assert.deepEqual(lines(), []);
    assert.equal(env.world.lookups.length, 9);

    env.setUnits(1, 1, { [ABLE]: 1 });
    await env.advance(6000);
    await env.advance(60000);
    assert.deepEqual(lines(), [["Solo", "landing", "Beta"]]);
    assert.equal(env.world.lookups.length, 12);
  });

  it("gives up after ten looks", async () => {
    landing.location([1], [{ name: "Solo", commanders: [ABLE] }]);
    await env.advance(54010);
    assert.equal(env.world.lookups.length, 30);

    env.setUnits(1, 1, { [ABLE]: 1 });
    await env.advance(60000);
    assert.deepEqual(lines(), []);
    assert.equal(env.world.lookups.length, 30);
  });
});
