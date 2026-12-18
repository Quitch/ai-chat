"use strict";

const { afterEach, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createLiveGame } = require("../scripts/lib/live-game.js");

const TANK = "/pa/units/land/tank_light_laser/tank_light_laser.json";
const FAB_BOT = "/pa/units/land/fabrication_bot/fabrication_bot.json";
const LEGION_SHIP = "/pa/units/sea/l_sea_tank/l_sea_tank.json";
const BUGS_MINE = "/pa/units/land/bug_mine/bug_mine.json";
const EXILES_CAN = "/pa/units/land/can/can.json";

let env;
let invasion;

beforeEach(() => {
  env = createLiveGame();
  env.celestialData([{ name: "Alpha" }, { name: "Beta" }]);
  invasion = env.module("invasion.js");
});

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

async function check(alpha, beta) {
  env.setUnits(5, 0, alpha);
  env.setUnits(5, 1, beta);
  invasion.check([5], { name: "Ally" }, 0);
  await env.advance(8000);
}

function lines() {
  return env.said().map((line) => [line.key, line.planet]);
}

describe("invasion.check", () => {
  it("records the first count that finds units and says nothing", async () => {
    await check({}, {});
    await check({ [TANK]: 30 }, { [TANK]: 30 });
    assert.deepEqual(lines(), []);

    await check({ [TANK]: 30 }, { [TANK]: 46 });
    assert.deepEqual(lines(), [["invasion", "Beta"]]);
  });

  it("announces a force half again as large and over twenty", async () => {
    await check({ [TANK]: 5 }, { [TANK]: 10 });

    await check({ [TANK]: 5 }, { [TANK]: 15 });
    await check({ [TANK]: 20 }, { [TANK]: 15 });
    assert.deepEqual(lines(), []);

    await check({ [TANK]: 31 }, { [TANK]: 15 });
    assert.deepEqual(lines(), [["invasion", "Alpha"]]);
  });

  it("does not call a move to its only planet an invasion", async () => {
    await check({ [TANK]: 10 }, {});
    await check({}, { [TANK]: 40 });
    assert.deepEqual(lines(), []);
  });

  it("announces a collapse to under 40% of a force over twenty", async () => {
    await check({ [TANK]: 30 }, { [TANK]: 20 });
    await check({ [TANK]: 11 }, { [TANK]: 1 });
    assert.deepEqual(lines(), [["armyCollapse", "Alpha"]]);
  });

  it("leaves a planet lost outright to the colony check", async () => {
    await check({ [TANK]: 30 }, { [TANK]: 30 });
    await check({ [TANK]: 12 }, {});
    assert.deepEqual(lines(), []);
  });

  it("counts only mobile land and orbital units", async () => {
    await check({ [TANK]: 10 }, { [TANK]: 1 });

    await check(
      { [TANK]: 10 },
      { [TANK]: 1, [FAB_BOT]: 30, [LEGION_SHIP]: 30, [BUGS_MINE]: 30 }
    );
    assert.deepEqual(lines(), []);

    await check({ [TANK]: 10 }, { [EXILES_CAN]: 25 });
    assert.deepEqual(lines(), [["invasion", "Beta"]]);
  });
});
