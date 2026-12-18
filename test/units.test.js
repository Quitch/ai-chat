"use strict";

const { afterEach, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { plain } = require("../scripts/lib/scene-loader.js");
const { createLiveGame } = require("../scripts/lib/live-game.js");

const TANK = "/pa/units/land/tank_light_laser/tank_light_laser.json";
const BOT = "/pa/units/land/assault_bot/assault_bot.json";
const FAB_BOT = "/pa/units/land/fabrication_bot/fabrication_bot.json";
const HELIOS = "/pa/units/orbital/titan_orbital/titan_orbital.json";
const FACTORY = "/pa/units/land/vehicle_factory/vehicle_factory.json";
const COMMANDER = "/pa/units/commanders/imperial_able/imperial_able.json";

let env;
let units;

beforeEach(() => {
  env = createLiveGame();
  env.celestialData([{ name: "Alpha" }, { name: "Beta" }, { name: "Gamma" }]);
  units = env.module("units.js");
});

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

async function settle(promise) {
  await env.advance(0);
  return plain(await promise);
}

describe("unit lookups", () => {
  it("asks the engine once per army and planet in five seconds", async () => {
    env.setUnits(0, 0, { [TANK]: 2 });

    assert.deepEqual(await settle(units.countAll([0])), [[2], [0], [0]]);
    await env.advance(4999);
    env.setUnits(0, 0, { [TANK]: 9 });
    assert.deepEqual(await settle(units.countAll([0])), [[2], [0], [0]]);
    assert.equal(env.world.lookups.length, 3);

    await env.advance(1);
    assert.deepEqual(await settle(units.countAll([0])), [[9], [0], [0]]);
    assert.equal(env.world.lookups.length, 6);
  });

  it("answers for a dead planet with no units and does not ask", async () => {
    env.celestialData([
      { name: "Alpha" },
      { name: "Beta", dead: true },
      { name: "Gamma" },
    ]);
    env.setUnits(0, 1, { [TANK]: 4 });

    assert.deepEqual(await settle(units.countAll([0])), [[0], [0], [0]]);
    assert.deepEqual(plain(env.world.lookups), [
      [0, 0],
      [0, 2],
    ]);
  });

  it("asks again after a failure, and logs one failure in five seconds", async () => {
    env.setUnits(0, 0, { [TANK]: 1 });
    env.failLookups(2);

    units.countAll([0]);
    await env.advance(0);
    assert.equal(env.errors.length, 2);
    assert.equal(env.errors[1], "AI Chat: unit lookup failed for 0:0");

    assert.deepEqual(await settle(units.countAll([0])), [[1], [0], [0]]);
    assert.equal(env.world.lookups.length, 5);

    env.failLookups(1);
    await env.advance(5000);
    units.countAll([0]);
    await env.advance(0);
    assert.equal(env.errors.length, 4);
    assert.equal(env.errors[3], "AI Chat: unit lookup failed for 0:0");
    env.errors.length = 0;
  });

  it("logs a failed check once in five seconds", async () => {
    const failure = new Error("lookup failed");

    units.reportCheckFailure(failure);
    units.reportCheckFailure(failure);
    assert.equal(env.errors.length, 2);
    assert.match(env.errors[1], /^AI Chat: Error: lookup failed/);

    await env.advance(5000);
    units.reportCheckFailure("no units");
    assert.deepEqual(env.errors.slice(2), ["no units", "AI Chat: no units"]);
    env.errors.length = 0;
  });

  it("counts the living planets, not the sun or the dead", () => {
    assert.equal(units.livingPlanetCount(), 3);
    env.celestialData([
      { name: "Alpha" },
      { name: "Beta", dead: true },
      { name: "Gamma" },
    ]);
    assert.equal(units.livingPlanetCount(), 2);
  });
});

describe("countAll", () => {
  it("counts each army's units per planet, in the order asked", async () => {
    env.setUnits(2, 0, { [TANK]: 3, [BOT]: 1 });
    env.setUnits(0, 0, { [BOT]: 5 });
    env.setUnits(0, 2, { [FACTORY]: 1 });

    assert.deepEqual(await settle(units.countAll([2, 0])), [
      [4, 5],
      [0, 0],
      [0, 1],
    ]);
  });
});

describe("countDesired", () => {
  it("counts matching units once each and skips excluded ones", async () => {
    env.setUnits(1, 0, { [TANK]: 3, [FAB_BOT]: 2, [FACTORY]: 1 });
    env.setUnits(1, 1, { [HELIOS]: 1, [BOT]: 2 });

    const counts = units.countDesired(
      1,
      ["tank", "bot", "orbital_", "titan_orbital"],
      ["fabrication", "factory"]
    );

    assert.deepEqual(await settle(counts), [3, 3, 0]);
  });
});

describe("findUnitPlanets", () => {
  it("lists the planets a matching unit is on, in planet order", async () => {
    env.setUnits(1, 2, { [COMMANDER]: 1 });
    env.setUnits(1, 0, { [TANK]: 1, [COMMANDER]: 1 });
    env.setUnits(1, 1, { [TANK]: 1 });

    assert.deepEqual(await settle(units.findUnitPlanets(1, COMMANDER)), [0, 2]);
    assert.deepEqual(
      await settle(units.findUnitPlanets(1, ["nothing", "tank_light"])),
      [0, 1]
    );
  });
});

describe("checkForDesired", () => {
  it("needs the given number of different desired units on a planet", async () => {
    env.setUnits(0, 0, { [FAB_BOT]: 6 });
    env.setUnits(0, 1, { [FAB_BOT]: 1, [COMMANDER]: 1 });

    const result = units.checkForDesired(0, ["fabrication", "commander"], 2);

    assert.deepEqual(await settle(result), [[1], []]);
  });

  it("rejects a planet with an excluded unit, wherever it is listed", async () => {
    env.setUnits(0, 0, { [FAB_BOT]: 1, [COMMANDER]: 1, [FACTORY]: 1 });
    env.setUnits(0, 1, { [FACTORY]: 1, [FAB_BOT]: 1, [COMMANDER]: 1 });
    env.setUnits(0, 2, { [FAB_BOT]: 1, [COMMANDER]: 1 });

    const result = units.checkForDesired(0, ["fabrication", "commander"], 2, [
      "factory",
    ]);

    assert.deepEqual(await settle(result), [[2], [0, 1]]);
  });

  it("does not count an ignored unit towards a match", async () => {
    const puma = "/pa/units/commanders/ft_commander/ft_commander.json";
    env.setUnits(0, 0, { [puma]: 1, [FAB_BOT]: 1 });
    env.setUnits(0, 1, { [COMMANDER]: 1, [FAB_BOT]: 1 });

    const result = units.checkForDesired(
      0,
      ["fabrication", "commander"],
      2,
      undefined,
      ["ft_commander"]
    );

    assert.deepEqual(await settle(result), [[1], []]);
  });

  it("answers several sets from one walk of the lookups", async () => {
    env.setUnits(0, 1, { [TANK]: 1 });
    env.setUnits(0, 2, { [BOT]: 1 });

    const result = units.checkForDesiredSets(0, [
      { desiredUnits: "tank", desiredUnitCount: 1 },
      { desiredUnits: ["bot", "tank"], desiredUnitCount: 1 },
    ]);

    assert.deepEqual(await settle(result), [
      [[1], []],
      [[1, 2], []],
    ]);
    assert.equal(env.world.lookups.length, 3);
  });
});
