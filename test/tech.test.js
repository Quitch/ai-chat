"use strict";

const { afterEach, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createLiveGame } = require("../scripts/lib/live-game.js");

const TANK = "/pa/units/land/tank_light_laser/tank_light_laser.json";
const ADV_FACTORY =
  "/pa/units/land/vehicle_factory_adv/vehicle_factory_adv.json";
const BUGS_ADV_HIVE = "/pa/units/land/bug_advanced_hive/bug_advanced_hive.json";
const LEGION_HEAVY_TURRET =
  "/pa/units/land/l_t1_turret_adv/l_t1_turret_adv.json";
const ORBITAL = "/pa/units/orbital/orbital_fighter/orbital_fighter.json";
const CATALYST = "/pa/units/land/control_module/control_module.json";
const NUKE = "/pa/units/land/nuke_launcher/nuke_launcher.json";
const ANTI_NUKE = "/pa/units/land/anti_nuke_launcher/anti_nuke_launcher.json";
const LEGION_ANTI_NUKE =
  "/pa/units/land/l_anti_nuke_launcher/l_anti_nuke_launcher.json";
const TITAN = "/pa/units/land/titan_vehicle/titan_vehicle.json";
const UNIT_CANNON = "/pa/units/land/unit_cannon/unit_cannon.json";

let env;
let tech;

beforeEach(() => {
  env = createLiveGame();
  env.celestialData([{ name: "Alpha" }, { name: "Beta" }]);
  tech = env.module("tech.js");
});

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

async function check(alpha, beta) {
  env.setUnits(2, 0, alpha);
  env.setUnits(2, 1, beta || {});
  tech.check([2], { name: "Ally" }, 0);
  await env.advance(8000);
}

function keys() {
  return env.said().map((line) => line.key);
}

describe("tech.check", () => {
  it("records what an ally has built, once it finds the army, and says nothing", async () => {
    await check({});
    await check({ [TANK]: 5, [ADV_FACTORY]: 1 });
    await check({ [TANK]: 5, [ADV_FACTORY]: 1 });
    assert.deepEqual(keys(), []);

    await check({ [TANK]: 5 }, { [ORBITAL]: 1 });
    assert.deepEqual(keys(), ["allyOrbitalTech"]);
  });

  it("announces each milestone once", async () => {
    await check({ [TANK]: 5 });

    await check({ [BUGS_ADV_HIVE]: 1 }, { [NUKE]: 1 });
    await check({ [CATALYST]: 1, [TITAN]: 1 });
    await check({ [UNIT_CANNON]: 1, [ORBITAL]: 1 }, { [NUKE]: 1 });
    await check({ [ADV_FACTORY]: 1 }, { [CATALYST]: 1 });

    assert.deepEqual(keys(), [
      "allyAdvTech",
      "allyNuke",
      "allyCatalystTech",
      "allyTitan",
      "allyOrbitalTech",
      "allyUnitCannon",
    ]);
  });

  it("stops asking once every milestone is announced", async () => {
    await check({ [TANK]: 5 });
    await check({
      [ADV_FACTORY]: 1,
      [ORBITAL]: 1,
      [CATALYST]: 1,
      [NUKE]: 1,
      [TITAN]: 1,
      [UNIT_CANNON]: 1,
    });
    const asked = env.world.lookups.length;

    await check({ [TANK]: 5 });
    assert.equal(env.world.lookups.length, asked);
    assert.equal(keys().length, 6);
  });

  it("is not fooled by names that only look like a milestone", async () => {
    await check({ [TANK]: 5 });
    await check({
      [LEGION_HEAVY_TURRET]: 1,
      [ANTI_NUKE]: 1,
      [LEGION_ANTI_NUKE]: 1,
    });
    assert.deepEqual(keys(), []);
  });
});
