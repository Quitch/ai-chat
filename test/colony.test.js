"use strict";

const { afterEach, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createLiveGame } = require("../scripts/lib/live-game.js");

const FABBER = "/pa/units/land/fabrication_vehicle/fabrication_vehicle.json";
const TELEPORTER = "/pa/units/land/teleporter/teleporter.json";
const LANDER = "/pa/units/orbital/orbital_lander/orbital_lander.json";
const ORBITAL_FABBER =
  "/pa/units/orbital/orbital_fabrication_bot/orbital_fabrication_bot.json";
const COMMANDER = "/pa/units/commanders/imperial_ally/imperial_ally.json";
const FACTORY = "/pa/units/land/vehicle_factory/vehicle_factory.json";
const PUMA = "/pa/units/commanders/ft_commander/ft_commander.json";
const LEGION_FABBER = "/pa/units/land/l_fabrication_bot/l_fabrication_bot.json";
const LEGION_SWARM_HIVE = "/pa/units/land/l_swarm_hive/l_swarm_hive.json";
const BUGS_SWARM_HIVE = "/pa/units/land/bug_swarm_hive/bug_swarm_hive.json";

const ALLY = { name: "Ally" };

let env;
let colony;

beforeEach(() => {
  env = createLiveGame();
  env.celestialData([{ name: "Alpha" }, { name: "Beta" }, { name: "Gamma" }]);
  colony = env.module("colony.js");
});

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

// Checks come at least eight seconds apart, past the lookup cache.
async function check(allyIndex) {
  colony.check([3, 4], allyIndex === 1 ? { name: "Other" } : ALLY, allyIndex);
  await env.advance(8000);
}

function lines() {
  return env.said().map((line) => [line.from, line.key, line.planet]);
}

describe("colony.check", () => {
  it("records what an ally holds on its first check and says nothing", async () => {
    await check(0);
    env.setUnits(3, 0, { [COMMANDER]: 1, [FABBER]: 2 });
    env.setUnits(3, 1, { [FABBER]: 1, [TELEPORTER]: 1 });
    await check(0);
    assert.deepEqual(lines(), []);

    env.setUnits(3, 2, { [FABBER]: 1, [TELEPORTER]: 1 });
    await check(0);
    assert.deepEqual(lines(), [["Ally", "colonise", "Gamma"]]);
  });

  it("announces a planet once, when a fabber and one more listed unit are on it", async () => {
    env.setUnits(3, 0, { [COMMANDER]: 1 });
    await check(0);

    env.setUnits(3, 1, { [FABBER]: 3 });
    await check(0);
    assert.deepEqual(lines(), []);

    env.setUnits(3, 1, { [FABBER]: 3, [LANDER]: 1 });
    await check(0);
    await check(0);
    assert.deepEqual(lines(), [["Ally", "colonise", "Beta"]]);
  });

  it("never announces a planet it had a factory on", async () => {
    env.setUnits(3, 0, { [COMMANDER]: 1 });
    await check(0);

    env.setUnits(3, 1, { [FABBER]: 1, [COMMANDER]: 1, [FACTORY]: 1 });
    await check(0);
    env.setUnits(3, 1, { [FABBER]: 1, [COMMANDER]: 1 });
    await check(0);
    env.setUnits(3, 2, { [FABBER]: 1, [COMMANDER]: 1 });
    await check(0);

    assert.deepEqual(lines(), [["Ally", "colonise", "Gamma"]]);
  });

  it("announces a planet lost when only an orbital fabber is left over it", async () => {
    env.setUnits(3, 0, { [COMMANDER]: 1 });
    env.setUnits(3, 1, { [FABBER]: 1 });
    await check(0);

    env.setUnits(3, 1, { [ORBITAL_FABBER]: 2 });
    await check(0);
    env.setUnits(3, 1, { [FABBER]: 1, [TELEPORTER]: 1 });
    await check(0);

    assert.deepEqual(lines(), [
      ["Ally", "planetLost", "Beta"],
      ["Ally", "colonise", "Beta"],
    ]);
  });

  it("reads faction units by their own names", async () => {
    env.setUnits(3, 0, { [COMMANDER]: 1 });
    await check(0);

    env.setUnits(3, 1, { [PUMA]: 1, [FABBER]: 1 });
    env.setUnits(3, 2, {
      [LEGION_FABBER]: 1,
      [LEGION_SWARM_HIVE]: 1,
      [LANDER]: 1,
    });
    await check(0);
    assert.deepEqual(lines(), [["Ally", "colonise", "Gamma"]]);

    env.setUnits(3, 1, { [FABBER]: 1, [TELEPORTER]: 1, [BUGS_SWARM_HIVE]: 1 });
    await check(0);
    assert.equal(lines().length, 1);
  });

  it("keeps each ally's planets apart", async () => {
    env.setUnits(3, 0, { [COMMANDER]: 1 });
    env.setUnits(4, 1, { [COMMANDER]: 1 });
    await check(0);
    await check(1);

    env.setUnits(4, 0, { [FABBER]: 1, [TELEPORTER]: 1 });
    await check(0);
    await check(1);

    assert.deepEqual(lines(), [["Other", "colonise", "Alpha"]]);
  });
});
