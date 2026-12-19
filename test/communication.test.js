"use strict";

const { afterEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  createContext,
  fakeStorage,
  loadScene,
  sessionKeys,
} = require("../scripts/lib/scene-loader.js");
const { armies, createLiveGame } = require("../scripts/lib/live-game.js");

const TANK = "/pa/units/land/tank_light_laser/tank_light_laser.json";
const ADV_FACTORY =
  "/pa/units/land/vehicle_factory_adv/vehicle_factory_adv.json";
const FABBER = "/pa/units/land/fabrication_vehicle/fabrication_vehicle.json";
const TECH_KEYS = [
  "aic_ally_t2_check",
  "aic_ally_orbital_check",
  "aic_ally_catalyst_check",
  "aic_ally_nuke_check",
  "aic_ally_titan_check",
  "aic_ally_unit_cannon_check",
];

const commander = (name) =>
  "/pa/units/commanders/imperial_" + name + "/imperial_" + name + ".json";

const TEAM_GAME = [
  { name: "Player", team: 1 },
  { name: "Ally", team: 1, ai: true },
  { name: "Red", team: 2, ai: true },
  { name: "Blue", team: 2, ai: true },
];

let env;

afterEach(() => {
  assert.deepEqual(env.errors, []);
});

function roster(changes, specs) {
  return armies(
    (specs || TEAM_GAME).map((spec, index) =>
      Object.assign({}, spec, changes?.[index])
    )
  );
}

// The scene loads before the first army_state, as it does in game.
function start(options) {
  const settings = options || {};
  env = createLiveGame({
    assignedArmyId: 100,
    sessionStorage: settings.storage,
    reload: settings.reload,
    random: settings.random,
  });
  env.celestialData(
    (settings.planets || ["Alpha", "Beta"]).map((planet) =>
      typeof planet === "string" ? { name: planet } : planet
    )
  );
  env.load();
  if (settings.players !== null) {
    env.armyState(settings.players || roster());
  }
  return env;
}

// A session left behind by an earlier load of this game.
function session(game, values) {
  const items = { invite_uuid: JSON.stringify(game) };
  if (game) {
    items.aic_game_id = JSON.stringify(game);
  }
  Object.keys(values || {}).forEach((key) => {
    items[key] = JSON.stringify(values[key]);
  });
  return fakeStorage(items);
}

function lines() {
  return env.said().map((line) => [line.from, line.key, line.planet]);
}

describe("loading", () => {
  it("runs once per scene", async () => {
    start({ players: null, planets: starting(2) });
    env.load();
    env.setUnits(1, 1, { [commander("ally")]: 1 });
    env.armyState(roster());
    await env.advance(100);

    assert.deepEqual(lines(), [["Ally", "landing", "Beta"]]);
  });

  it("logs what stops it, and does not throw", () => {
    env = createLiveGame();
    delete env.ctx.model;

    env.load();

    assert.equal(env.errors.length, 2);
    assert.match(
      env.errors[1],
      /^AI Chat: ReferenceError: model is not defined/
    );
    env.errors.length = 0;
  });
});

describe("the team", () => {
  it("counts a human ally's units with the team's, but lets only AIs speak (#35)", async () => {
    const specs = TEAM_GAME.concat([{ name: "Friend", team: 1 }]);
    start({ players: roster(null, specs) });
    env.setUnits(4, 0, { [TANK]: 40 });
    env.setUnits(2, 0, { [TANK]: 10 });

    env.handlers.reportIn();
    await env.advance(100);

    assert.deepEqual(lines(), [["Ally", "winning", "Alpha"]]);
  });

  it("stays the player's team after the player's defeat (#67)", async () => {
    start();
    env.armyState(roster({ 0: { defeated: true } }));
    env.setUnits(1, 1, { [TANK]: 5 });

    env.handlers.reportIn();
    await env.advance(100);

    assert.deepEqual(lines(), [["Ally", "alone", "Beta"]]);
  });

  it("answers a report typed in team chat", async () => {
    start();
    env.setUnits(1, 0, { [TANK]: 5 });
    const chat = createContext({
      api: {
        Panel: {
          parentId: 0,
          message: (target, name) => env.handlers[name](),
        },
      },
    });
    chat.model = { chatLog: chat.ko.observableArray() };
    loadScene(chat, "live_game_chat");

    chat.model.chatLog.push({ type: "team", message: "Report!" });
    await env.advance(100);

    assert.deepEqual(lines(), [["Ally", "alone", "Alpha"]]);
    assert.deepEqual(chat.console.lines.error, []);
  });
});

function starting(count) {
  return ["Alpha", "Beta", "Gamma"].map((name, index) => ({
    name: name,
    starting_planet: index < count,
  }));
}

describe("the landing", () => {
  it("says where each AI ally landed, once, when there were starting planets to choose", async () => {
    const specs = TEAM_GAME.concat([{ name: "Second", team: 1, ai: true }]);
    const landing = { 0: { landing: true } };
    start({ planets: starting(2), players: roster(landing, specs) });
    env.setUnits(1, 1, { [commander("ally")]: 1 });
    env.setUnits(4, 0, { [commander("second")]: 1 });
    await env.advance(100);
    assert.deepEqual(lines(), []);

    env.armyState(roster(null, specs));
    env.armyState(roster(null, specs));
    await env.advance(100);

    assert.deepEqual(lines(), [
      ["Ally", "landing", "Beta"],
      ["Second", "landing", "Alpha"],
    ]);
  });

  it("says nothing of a landing on the only starting planet", async () => {
    start({ planets: starting(1) });
    env.setUnits(1, 0, { [commander("ally")]: 1 });
    await env.advance(100);

    assert.deepEqual(lines(), []);
  });

  it("does not repeat the landing after a reload", async () => {
    start({ planets: starting(2), storage: session("game-1") });
    env.setUnits(1, 1, { [commander("ally")]: 1 });
    await env.advance(100);
    assert.equal(lines().length, 1);

    const storage = env.sessionStorage;
    start({ planets: starting(2), storage: storage, reload: true });
    env.setUnits(1, 1, { [commander("ally")]: 1 });
    await env.advance(100);

    assert.deepEqual(lines(), []);
  });
});

describe("session state", () => {
  // Every aic_ key the mod's modules create, from a game that loads them all.
  async function everyKey() {
    start({ planets: starting(2) });
    env.setUnits(1, 1, { [commander("ally")]: 1 });
    await env.advance(30000);
    const keys = sessionKeys(env.ctx).filter(
      (key) => key.startsWith("aic_") && key !== "aic_game_id"
    );
    assert.ok(keys.length >= 19, keys.join());
    return keys;
  }

  function stale(keys) {
    const values = {};
    keys.forEach((key) => {
      values[key] = key.includes("landing") ? true : [[0]];
    });
    return values;
  }

  function cleared(keys) {
    return keys.filter(
      (key) => !["[]", "false"].includes(env.sessionStorage[key])
    );
  }

  it("starts every key afresh for a new game", async () => {
    const keys = await everyKey();
    const storage = session("old-game", stale(keys));
    storage.invite_uuid = JSON.stringify("new-game");

    start({ storage: storage, players: null });

    assert.deepEqual(cleared(keys), []);
    assert.equal(env.sessionStorage.aic_game_id, JSON.stringify("new-game"));
  });

  it("keeps the state through a reload or rejoin of the same game", async () => {
    const keys = await everyKey();

    start({ storage: session("game-1", stale(keys)), players: null });

    assert.deepEqual(cleared(keys), keys);
  });

  it("with no game id, keeps the state only through a reload", async () => {
    const keys = await everyKey();

    start({ storage: session("", stale(keys)), reload: true, players: null });
    assert.deepEqual(cleared(keys), keys);

    start({ storage: session("", stale(keys)), players: null });
    assert.deepEqual(cleared(keys), []);
  });

  it("starts afresh when the player lands again after a landing (co-op GW)", () => {
    const storage = session("gw", {
      aic_processed_landing: true,
      aic_colonised_planets: [[0]],
    });
    start({ storage: storage, players: roster({ 0: { landing: true } }) });

    assert.equal(env.sessionStorage.aic_processed_landing, "false");
    assert.equal(env.sessionStorage.aic_colonised_planets, "[]");

    env.armyState(roster());
    assert.equal(env.sessionStorage.aic_processed_landing, "true");
  });

  it("never starts afresh once the checks have started", async () => {
    start({ storage: session("gw") });
    await env.advance(100);
    assert.equal(env.sessionStorage.aic_processed_landing, "true");

    env.armyState(roster({ 0: { landing: true } }));

    assert.equal(env.sessionStorage.aic_processed_landing, "true");
  });
});

describe("the checks", () => {
  const TWO_ALLIES = TEAM_GAME.concat([{ name: "Second", team: 1, ai: true }]);

  function haveBuilt(army, spec) {
    env.setUnits(army, 0, { [TANK]: 5, [spec || TANK]: 1 });
  }

  it("run on a 10 s interval jittered by 20%", async () => {
    start({ random: 0 });
    await env.advance(8003);
    assert.equal(env.world.lookups.length, 0);
    await env.advance(1);
    assert.ok(env.world.lookups.length > 0);

    start({ random: 0.999 });
    await env.advance(11999);
    assert.equal(env.world.lookups.length, 0);
    await env.advance(1);
    assert.ok(env.world.lookups.length > 0);
  });

  it("give each ally its turn, spread over four seconds", async () => {
    start({ random: 0.5, players: roster(null, TWO_ALLIES) });
    haveBuilt(1);
    haveBuilt(4);
    await env.advance(20000);

    haveBuilt(1, ADV_FACTORY);
    haveBuilt(4, ADV_FACTORY);
    await env.advance(104);
    assert.deepEqual(lines(), [["Ally", "allyAdvTech", undefined]]);
    await env.advance(2000);
    assert.deepEqual(lines(), [
      ["Ally", "allyAdvTech", undefined],
      ["Second", "allyAdvTech", undefined],
    ]);
  });

  it("drop an ally defeated before its turn", async () => {
    start({ random: 0.5, players: roster(null, TWO_ALLIES) });
    haveBuilt(1);
    haveBuilt(4);
    await env.advance(20000);

    haveBuilt(1, ADV_FACTORY);
    haveBuilt(4, ADV_FACTORY);
    await env.advance(1000);
    env.armyState(roster({ 4: { defeated: true } }, TWO_ALLIES));
    await env.advance(9000);

    assert.deepEqual(lines(), [["Ally", "allyAdvTech", undefined]]);
  });

  it("skip the planet checks when one living planet is left (#53)", async () => {
    const tech = {};
    TECH_KEYS.forEach((key) => {
      tech[key] = [false];
    });
    const record = Object.assign({ aic_colonised_planets: [[0, 1]] }, tech);
    const planets = (betaDead) => [
      { name: "Alpha" },
      { name: "Beta", dead: betaDead },
      { name: "Gamma", dead: true },
    ];

    start({ storage: session("g", record), planets: planets(true) });
    env.setUnits(1, 0, { [FABBER]: 1, [ADV_FACTORY]: 1 });
    await env.advance(12100);
    assert.deepEqual(lines(), [["Ally", "allyAdvTech", undefined]]);

    start({ storage: session("g", record), planets: planets(false) });
    env.setUnits(1, 0, { [FABBER]: 1, [ADV_FACTORY]: 1 });
    await env.advance(12100);
    assert.deepEqual(lines(), [
      ["Ally", "planetLost", "Beta"],
      ["Ally", "allyAdvTech", undefined],
    ]);
  });
});

describe("kill reactions", () => {
  const MIXED = [
    { name: "Player", team: 1 },
    { name: "Ally", team: 1, ai: true },
    { name: "Friend", team: 1 },
    { name: "Red", team: 2, ai: true },
    { name: "Blue", team: 2, ai: true },
    { name: "Human", team: 2 },
  ];

  // live_game_unit_alert's kills.js sends [defeated, killer] across as JSON.
  async function alert(defeated, killer, changes) {
    if (changes) {
      env.armyState(roster(changes, MIXED));
    }
    env.handlers.kills(
      JSON.parse(
        JSON.stringify([
          { index: defeated },
          killer === undefined ? undefined : { index: killer },
        ])
      )
    );
    await env.advance(100);
  }

  function reactions() {
    return env.said().map((line) => [line.to, line.from, line.key]);
  }

  it("has an AI that kills taunt, and an AI ally that falls say so", async () => {
    start({ players: roster(null, MIXED) });

    await alert(1, 3, { 1: { defeated: true } });

    assert.deepEqual(reactions(), [
      ["global", "Red", "kill"],
      ["team", "Ally", "defeat"],
    ]);
  });

  it("has an AI ally answer the player's defeat, after the game clears the army id", async () => {
    start({ players: roster(null, MIXED) });
    env.model.assignedArmyId(undefined);

    await alert(0, 4, { 0: { defeated: true } });

    assert.deepEqual(reactions(), [
      ["global", "Blue", "kill"],
      ["team", "Ally", "playerDefeated"],
    ]);
  });

  it("knows the player's army when the server assigns it after the scene loads", async () => {
    env = createLiveGame();
    env.celestialData([{ name: "Alpha" }, { name: "Beta" }]);
    env.load();
    env.model.assignedArmyId(100);
    env.armyState(roster(null, MIXED));

    await alert(0, undefined, { 0: { defeated: true } });

    assert.deepEqual(reactions(), [["team", "Ally", "playerDefeated"]]);
  });

  it("keeps an already defeated AI quiet when it is named as the killer (#31)", async () => {
    start({ players: roster({ 3: { defeated: true } }, MIXED) });

    await alert(0, 3, { 0: { defeated: true }, 3: { defeated: true } });

    assert.deepEqual(reactions(), [["team", "Ally", "playerDefeated"]]);
  });

  it("cheers a human teammate's kill, and an enemy AI mourns its ally", async () => {
    start({ players: roster(null, MIXED) });

    await alert(3, 2, { 3: { defeated: true } });
    await alert(5, 0, { 3: { defeated: true }, 5: { defeated: true } });

    assert.deepEqual(reactions(), [
      ["team", "Ally", "teamKill"],
      ["global", "Blue", "enemyAllyLost"],
      ["team", "Ally", "teamKill"],
    ]);
  });

  it("stays quiet when nobody is left to speak", async () => {
    const changes = { 1: { defeated: true }, 4: { defeated: true } };
    start({ players: roster(changes, MIXED) });

    const fallen = Object.assign({ 3: { defeated: true } }, changes);
    await alert(3, 0, fallen);
    await alert(0, undefined, Object.assign({ 0: { defeated: true } }, fallen));

    assert.deepEqual(reactions(), []);
  });
});
