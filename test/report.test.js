"use strict";

const { afterEach, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { armies, createLiveGame } = require("../scripts/lib/live-game.js");

const TANK = "/pa/units/land/tank_light_laser/tank_light_laser.json";

const TEAM = [0, 1];
const ENEMIES = [2, 3];

let env;
let report;

function players(defeated) {
  env.armyState(
    armies([
      { name: "Player", team: 1 },
      { name: "Ally", team: 1, ai: true, defeated: defeated === "Ally" },
      { name: "Red", team: 2, ai: true },
      { name: "Blue", team: 2, ai: true, defeated: defeated === "Blue" },
    ])
  );
}

beforeEach(() => {
  env = createLiveGame();
  env.celestialData(
    ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"].map((name) => ({ name }))
  );
  players();
  report = env.module("report.js");
});

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

// counts[planet] = [player, ally, red, blue]
function setForces(counts) {
  counts.forEach((perArmy, planet) => {
    perArmy.forEach((count, army) => {
      env.setUnits(army, planet, count ? { [TANK]: count } : {});
    });
  });
}

async function status(playerRequested) {
  const allies = [env.model.players()[1]];
  report.status(playerRequested, TEAM, ENEMIES, allies);
  await env.advance(8000);
}

function lines() {
  return env.said().map((line) => [line.from, line.key, line.planet]);
}

describe("report.status on request", () => {
  it("reports each planet the team is on by the ratio of forces", async () => {
    setForces([
      [6, 4, 0, 0],
      [20, 20, 6, 4],
      [10, 5, 5, 5],
      [16, 0, 0, 10],
      [0, 0, 5, 0],
    ]);

    await status(true);

    assert.deepEqual(lines(), [
      ["Ally", "alone", "Alpha"],
      ["Ally", "winning", "Beta"],
      ["Ally", "losing", "Gamma"],
      ["Ally", "ok", "Delta"],
    ]);
    assert.ok(env.said().every((line) => line.to === "team"));
  });

  it("leaves defeated armies out of the count", async () => {
    players("Blue");
    setForces([[10, 0, 0, 40]]);

    await status(true);

    assert.deepEqual(lines(), [["Ally", "alone", "Alpha"]]);
  });

  it("says nothing once every AI ally is defeated", async () => {
    players("Ally");
    setForces([[10, 0, 0, 0]]);

    await status(true);

    assert.deepEqual(lines(), []);
    assert.equal(env.world.lookups.length, 0);
  });
});

describe("report.status by itself", () => {
  it("speaks only when a planet tips from ok to winning or losing", async () => {
    const steps = [
      [20, 0, 10, 0],
      [40, 0, 10, 0],
      [20, 0, 10, 0],
      [40, 0, 10, 0],
      [20, 0, 10, 0],
      [10, 0, 10, 0],
      [20, 0, 10, 0],
      [10, 0, 10, 0],
    ];
    for (const step of steps) {
      setForces([step]);
      await status(false);
    }

    assert.deepEqual(lines(), [
      ["Ally", "winning", "Alpha"],
      ["Ally", "losing", "Alpha"],
    ]);
  });

  it("does not speak when a planet it held alone comes under attack", async () => {
    setForces([[20, 0, 0, 0]]);
    await status(false);
    setForces([[20, 0, 0, 30]]);
    await status(false);

    assert.deepEqual(
      lines().filter((line) => line[1] !== "enemyContact"),
      []
    );
  });

  it("announces first contact on a planet once, but not on its first report", async () => {
    setForces([
      [10, 0, 0, 0],
      [10, 0, 5, 0],
    ]);
    await status(false);
    assert.deepEqual(lines(), []);

    setForces([
      [10, 0, 3, 0],
      [10, 0, 5, 0],
    ]);
    await status(false);
    setForces([
      [10, 0, 0, 0],
      [10, 0, 5, 0],
    ]);
    await status(false);
    setForces([
      [10, 0, 3, 0],
      [10, 0, 5, 0],
    ]);
    await status(false);

    assert.deepEqual(lines(), [["Ally", "enemyContact", "Alpha"]]);
  });
});

describe("report.secure", () => {
  it("holds a planet the team is alone on, winning, or level on", async () => {
    setForces([
      [10, 0, 0, 0],
      [40, 0, 10, 0],
      [16, 0, 10, 0],
      [10, 0, 10, 0],
      [0, 0, 10, 0],
    ]);
    assert.equal(report.secure(0), false);

    await status(false);

    assert.deepEqual(
      [0, 1, 2, 3, 4].map((planet) => report.secure(planet)),
      [true, true, true, false, false]
    );
  });
});
