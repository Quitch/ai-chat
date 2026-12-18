"use strict";

const { afterEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { fakeStorage } = require("../scripts/lib/scene-loader.js");
const { createLiveGame } = require("../scripts/lib/live-game.js");

const ABLE = "/pa/units/commanders/imperial_able/imperial_able.json";
const BAKER = "/pa/units/commanders/imperial_baker/imperial_baker.json";

let env;

function load(sessionStorage) {
  env = createLiveGame({ sessionStorage: sessionStorage });
  env.celestialData([{ name: "Alpha" }, { name: "Beta" }, { name: "Gamma" }]);
  return env.module("commander.js");
}

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

function lines() {
  return env.said().map((line) => [line.from, line.key, line.planet]);
}

describe("commander.check", () => {
  it("announces each planet the commander arrives on, after the first sighting", async () => {
    const commander = load();
    const ally = { name: "Ally", commanders: [ABLE] };
    const check = async (planets) => {
      [0, 1, 2].forEach((planet) =>
        env.setUnits(4, planet, planets.includes(planet) ? { [ABLE]: 1 } : {})
      );
      commander.check([4], ally, 0);
      await env.advance(8000);
    };

    await check([0]);
    await check([0]);
    assert.deepEqual(lines(), []);

    await check([1]);
    await check([]);
    await check([1]);
    await check([2]);
    assert.deepEqual(lines(), [
      ["Ally", "commanderMoved", "Beta"],
      ["Ally", "commanderMoved", "Gamma"],
    ]);
  });

  it("follows each commander of a shared army", async () => {
    const commander = load();
    const ally = { name: "Pair", commanders: [ABLE, BAKER] };

    env.setUnits(4, 0, { [ABLE]: 1 });
    env.setUnits(4, 1, { [BAKER]: 1 });
    commander.check([4], ally, 0);
    await env.advance(8000);
    env.setUnits(4, 1, {});
    env.setUnits(4, 2, { [BAKER]: 1 });
    commander.check([4], ally, 0);
    await env.advance(8000);

    assert.deepEqual(lines(), [["Pair", "commanderMoved", "Gamma"]]);
  });

  it("records an ally whose entry a reload restored as null", async () => {
    const commander = load(
      fakeStorage({ aic_commander_planet: JSON.stringify([null, [0]]) })
    );

    env.setUnits(3, 2, { [ABLE]: 1 });
    env.setUnits(4, 1, { [BAKER]: 1 });
    commander.check([3, 4], { name: "First", commanders: [ABLE] }, 0);
    commander.check([3, 4], { name: "Second", commanders: [BAKER] }, 1);
    await env.advance(8000);

    assert.deepEqual(lines(), [["Second", "commanderMoved", "Beta"]]);
    assert.deepEqual(JSON.parse(env.sessionStorage.aic_commander_planet), [
      [2],
      [1],
    ]);
  });
});
