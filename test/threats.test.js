"use strict";

const { afterEach, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { armies, createLiveGame } = require("../scripts/lib/live-game.js");

const TANK = "/pa/units/land/tank_light_laser/tank_light_laser.json";
const NUKE = "/pa/units/land/nuke_launcher/nuke_launcher.json";
const ANTI_NUKE = "/pa/units/land/anti_nuke_launcher/anti_nuke_launcher.json";
const LEGION_ANTI_NUKE =
  "/pa/units/land/l_anti_nuke_launcher/l_anti_nuke_launcher.json";
const EXILES_NUKE = "/pa/units/land/missile_facility/missile_facility.json";
const BUGS_NUKE = "/pa/units/land/bug_nuke/bug_nuke.json";
const UNIT_CANNON = "/pa/units/land/unit_cannon/unit_cannon.json";
const HALLEY = "/pa/units/land/delta_v_engine/delta_v_engine.json";
const CATALYST = "/pa/units/land/control_module/control_module.json";
const ATLAS = "/pa/units/land/titan_bot/titan_bot.json";
const SXX = "/pa/units/orbital/orbital_laser/orbital_laser.json";
const OMEGA = "/pa/units/orbital/orbital_battleship/orbital_battleship.json";
const HELIOS = "/pa/units/orbital/titan_orbital/titan_orbital.json";
const FIGHTER = "/pa/units/orbital/orbital_fighter/orbital_fighter.json";
const RED_COMMANDER = "/pa/units/commanders/imperial_red/imperial_red.json";
const BLUE_ONE = "/pa/units/commanders/imperial_one/imperial_one.json";
const BLUE_TWO = "/pa/units/commanders/imperial_two/imperial_two.json";

const PLAYER = 0;
const RED = 2;
const BLUE = 3;
const TEAM = [0, 1];
const ENEMIES = [RED, BLUE];

let env;
let report;
let threats;

function players(overrides) {
  const specs = [
    { name: "Player", team: 1 },
    { name: "Ally", team: 1, ai: true },
    { name: "Red", team: 2, ai: true },
    { name: "Blue", team: 2, ai: true, commanders: [BLUE_ONE, BLUE_TWO] },
  ];
  env.armyState(
    armies(specs.map((spec, index) => Object.assign(spec, overrides?.[index])))
  );
}

function planets(overrides) {
  const list = [
    { name: "Alpha" },
    { name: "Beta" },
    { name: "Gamma", biome: "gas" },
  ];
  env.celestialData(
    list.map((planet, index) => Object.assign(planet, overrides?.[index]))
  );
}

beforeEach(() => {
  env = createLiveGame();
  planets();
  players();
  report = env.module("report.js");
  threats = env.module("threats.js");
});

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

// One tick of communication.js's interval: the situation report, then threats.
async function tick() {
  const allies = [env.model.players()[1]];
  report.status(false, TEAM, ENEMIES, allies);
  threats.check(ENEMIES, allies, TEAM);
  await env.advance(10000);
}

function lines(...keys) {
  return env
    .said()
    .filter((line) => keys.includes(line.key))
    .map((line) => [line.key, line.planet]);
}

describe("enemy superweapons", () => {
  it("warns once about each one an enemy army has, per planet", async () => {
    env.setUnits(PLAYER, 0, { [TANK]: 10 });
    env.setUnits(RED, 0, { [NUKE]: 1 });
    env.setUnits(BLUE, 0, { [NUKE]: 1 });
    env.setUnits(RED, 1, {
      [UNIT_CANNON]: 1,
      [HALLEY]: 1,
      [CATALYST]: 1,
      [ATLAS]: 1,
    });
    await tick();
    await tick();
    env.setUnits(RED, 2, { [NUKE]: 1 });
    await tick();

    const keys = [
      "enemyNuke",
      "enemyUnitCannon",
      "enemyHalley",
      "enemyCatalyst",
      "enemyTitan",
    ];
    assert.deepEqual(lines(...keys), [
      ["enemyNuke", "Alpha"],
      ["enemyUnitCannon", "Beta"],
      ["enemyHalley", "Beta"],
      ["enemyCatalyst", "Beta"],
      ["enemyTitan", "Beta"],
      ["enemyNuke", "Alpha"],
      ["enemyNuke", "Gamma"],
    ]);
    assert.ok(env.said().every((line) => line.from === "Ally"));
  });

  it("knows each faction's nuke, and that an anti-nuke is not one", async () => {
    env.setUnits(RED, 0, { [ANTI_NUKE]: 1, [LEGION_ANTI_NUKE]: 1 });
    env.setUnits(BLUE, 0, { [EXILES_NUKE]: 1 });
    env.setUnits(BLUE, 1, { [BUGS_NUKE]: 1 });
    await tick();

    assert.deepEqual(lines("enemyNuke"), [
      ["enemyNuke", "Alpha"],
      ["enemyNuke", "Beta"],
    ]);
  });
});

describe("moving planets", () => {
  it("warns when a planet starts moving, but not about a smashed one", async () => {
    players({ 2: { defeated: true }, 3: { defeated: true } });
    planets({ 1: { target: true, target_index: 2 } });
    await tick();
    await tick();
    planets();
    await tick();
    planets({ 1: { target: true, target_index: 2 } });
    await tick();
    planets({ 0: { dead: true, target: true, target_index: 1 } });
    await tick();

    assert.deepEqual(lines("planetMoving", "planetTargeted"), [
      ["planetMoving", "Beta"],
      ["planetMoving", "Beta"],
    ]);
  });

  it("warns that a planet is incoming only where the team has units", async () => {
    env.setUnits(PLAYER, 0, { [TANK]: 10 });
    planets({ 1: { target: true, target_index: 0 } });
    await tick();
    await tick();
    planets({ 1: { target: true, target_index: 2 } });
    await tick();
    planets({ 1: { target: true, target_index: 0 } });
    await tick();
    planets({ 1: { target: true, target_index: 0, dead: true } });
    await tick();
    planets({ 2: { target: true, target_index: 0 } });
    await tick();

    assert.deepEqual(lines("planetTargeted"), [
      ["planetTargeted", "Alpha"],
      ["planetTargeted", "Alpha"],
      ["planetTargeted", "Alpha"],
    ]);
  });
});

describe("enemy orbital", () => {
  it("warns once while a platform that can hit the ground stays (#51)", async () => {
    env.setUnits(PLAYER, 0, { [TANK]: 10 });
    await tick();
    env.setUnits(RED, 0, { [SXX]: 1 });
    await tick();
    await tick();
    env.setUnits(RED, 0, { [SXX]: 1, [TANK]: 20 });
    await tick();
    env.setUnits(RED, 0, { [SXX]: 1 });
    await tick();
    await tick();
    env.setUnits(RED, 0, {});
    await tick();
    env.setUnits(BLUE, 0, { [OMEGA]: 1 });
    await tick();

    assert.deepEqual(lines("enemyOrbital"), [
      ["enemyOrbital", "Alpha"],
      ["enemyOrbital", "Alpha"],
    ]);
  });

  it("warns once for a planet that two armies are over", async () => {
    env.setUnits(PLAYER, 0, { [TANK]: 10 });
    await tick();
    env.setUnits(RED, 0, { [OMEGA]: 1 });
    env.setUnits(BLUE, 0, { [HELIOS]: 1 });
    await tick();

    assert.deepEqual(lines("enemyOrbital"), [["enemyOrbital", "Alpha"]]);
  });

  it("over a gas giant, warns of a fleet of eight", async () => {
    env.setUnits(PLAYER, 2, { [TANK]: 40 });
    await tick();
    for (const fighters of [7, 8, 3, 0, 8]) {
      env.setUnits(RED, 2, fighters ? { [FIGHTER]: fighters } : {});
      await tick();
    }

    assert.deepEqual(lines("enemyOrbital"), [
      ["enemyOrbital", "Gamma"],
      ["enemyOrbital", "Gamma"],
    ]);
  });

  it("stays quiet where it would tell the player nothing", async () => {
    env.setUnits(PLAYER, 0, { [TANK]: 40 });
    env.setUnits(PLAYER, 1, { [TANK]: 10 });
    env.setUnits(RED, 1, { [TANK]: 20 });
    await tick();
    env.setUnits(RED, 0, { [FIGHTER]: 10 });
    env.setUnits(RED, 1, { [TANK]: 20, [SXX]: 1 });
    env.setUnits(BLUE, 2, { [FIGHTER]: 8 });
    await tick();

    assert.deepEqual(lines("enemyOrbital"), []);
  });
});

describe("enemy commanders", () => {
  it("names the planet an enemy commander is first seen on, and where it moves", async () => {
    for (const planet of [0, 0, undefined, 1]) {
      [0, 1, 2].forEach((index) =>
        env.setUnits(RED, index, index === planet ? { [RED_COMMANDER]: 1 } : {})
      );
      await tick();
    }

    assert.deepEqual(
      env
        .said()
        .filter((line) => line.key.startsWith("enemyCommander"))
        .map((line) => line.text),
      ["Red's commander spotted on Alpha", "Red's commander has moved to Beta"]
    );
  });

  it("reports a shared army's commanders as sightings", async () => {
    env.setUnits(BLUE, 0, { [BLUE_ONE]: 1 });
    await tick();
    env.setUnits(BLUE, 1, { [BLUE_TWO]: 1 });
    await tick();
    env.setUnits(BLUE, 0, {});
    env.setUnits(BLUE, 2, { [BLUE_ONE]: 1 });
    await tick();

    assert.deepEqual(lines("enemyCommanderSighted", "enemyCommanderMoved"), [
      ["enemyCommanderSighted", "Alpha"],
      ["enemyCommanderSighted", "Beta"],
      ["enemyCommanderSighted", "Gamma"],
    ]);
  });

  it("keeps a $ in the enemy's name", async () => {
    players({ 2: { name: "R$&d", commanders: [RED_COMMANDER] } });
    env.setUnits(RED, 0, { [RED_COMMANDER]: 1 });
    await tick();

    assert.deepEqual(
      env
        .said()
        .filter((line) => line.key === "enemyCommanderSighted")
        .map((line) => line.text),
      ["R$&d's commander spotted on Alpha"]
    );
  });

  it("says nothing of commanders when one planet is left", async () => {
    planets({ 1: { dead: true }, 2: { dead: true } });
    env.setUnits(RED, 0, { [RED_COMMANDER]: 1 });
    await tick();

    assert.deepEqual(lines("enemyCommanderSighted"), []);
  });
});

describe("threats.check", () => {
  it("does nothing once every AI ally is defeated", async () => {
    players({ 1: { defeated: true } });
    planets({ 1: { target: true, target_index: 0 } });
    env.setUnits(RED, 0, { [NUKE]: 1 });
    await tick();

    assert.deepEqual(env.said(), []);
    assert.equal(env.world.lookups.length, 0);
  });
});
