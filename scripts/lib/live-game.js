"use strict";

// A fake live_game scene for AI Chat: the model observables, world view, and
// panel messaging the mod reads, shaped as stock live_game.js builds them, on a
// fake clock with a fixed Math.random.

const vm = require("node:vm");

const {
  amdModule,
  createClock,
  createContext,
  fakeStorage,
  loadScene,
} = require("./scene-loader.js");

const MOD = "coui://ui/mods/com.pa.quitch.ai-chat/";
const CHAT_PANEL_SRC = "coui://ui/main/game/live_game/live_game_chat.html";

// coherent.js:34-246, the promise engine.call returns. A handler added after it
// settles runs on a setTimeout, so a cached unit lookup answers on a timer.
function Emitter() {
  this.events = {};
}
Emitter.prototype.on = function (name, code, context) {
  if (this.events[name] === undefined) {
    this.events[name] = [];
  }
  this.events[name].push({
    code: code,
    context: context || this,
  });
};
Emitter.prototype.trigger = function (name, value) {
  (this.events[name] || []).forEach((handler) => {
    handler.code.call(handler.context, value);
  });
};
Emitter.prototype.merge = function (other) {
  for (const name in other.events) {
    this.events[name] = (this.events[name] || []).concat(other.events[name]);
  }
};

function coherentPromise(setTimeout) {
  const callAsync = (code, context, value) =>
    setTimeout(() => code.call(context, value));

  function CoherentPromise() {
    this.emitter = new Emitter();
    this.state = "pending";
    this.result = null;
  }
  CoherentPromise.prototype.resolve = function (result) {
    this.state = "fulfilled";
    this.result = result;
    this.emitter.trigger("fulfilled", result);
  };
  CoherentPromise.prototype.reject = function (result) {
    this.state = "broken";
    this.result = result;
    this.emitter.trigger("broken", result);
  };
  CoherentPromise.prototype.success = function (code, context) {
    if (this.state !== "fulfilled") {
      this.emitter.on("fulfilled", code, context);
    } else {
      callAsync(code, context || this, this.result);
    }
    return this;
  };
  CoherentPromise.prototype.otherwise = function (code, context) {
    if (this.state !== "broken") {
      this.emitter.on("broken", code, context);
    } else {
      callAsync(code, context || this, this.result);
    }
    return this;
  };
  CoherentPromise.prototype.always = function (code, context) {
    this.success(code, context);
    this.otherwise(code, context);
    return this;
  };
  CoherentPromise.prototype.merge = function (other) {
    if (this.state === "pending") {
      this.emitter.merge(other.emitter);
      return;
    }
    (other.emitter.events[this.state] || []).forEach((handler) => {
      handler.code.call(handler.context, this.result);
    });
  };
  CoherentPromise.prototype.makeChain = function (handler, promise, ok) {
    return function (result) {
      try {
        const handlerResult = handler.code.call(handler.context, result);
        if (handlerResult instanceof CoherentPromise) {
          handlerResult.merge(promise);
        } else if (this.state === ok) {
          promise.resolve(handlerResult);
        } else {
          promise.reject(handlerResult);
        }
      } catch (error) {
        promise.reject(error);
      }
    };
  };
  CoherentPromise.prototype.then = function (callback, errback) {
    const promise = new CoherentPromise();
    const self = this;
    const fallback = () => self;
    this.success(
      this.makeChain(
        { code: callback || fallback, context: this },
        promise,
        "fulfilled"
      ),
      this
    );
    this.otherwise(
      this.makeChain(
        { code: errback || fallback, context: this },
        promise,
        "broken"
      ),
      this
    );
    return promise;
  };
  return CoherentPromise;
}

// localization.js:26 loc() of a "!LOC:" string in English, then i18next
// 1.7.1's applyReplacement (i18next-1.7.1.js:858-877): String.replace with the
// value as given, so "$" patterns in it expand.
function englishLoc(text, args) {
  if (typeof text !== "string") {
    return text;
  }
  let result = text.startsWith("!LOC:") ? text.slice(5).trim() : text;
  Object.keys(args || {}).forEach((key) => {
    result = result.replace(new RegExp("__" + key + "__", "g"), args[key]);
  });
  return result;
}

// One spec path per unit, as getArmyUnits answers: { spec: [unit ids] }.
function unitMap(counts) {
  const units = {};
  let id = 1;
  Object.keys(counts).forEach((spec) => {
    units[spec] = Array.from({ length: counts[spec] }, () => id++);
  });
  return units;
}

// Armies as the server lists them in army_state (playing_shared.js:303-397):
// ai is 1 or 0, commanders are spec paths, and diplomaticState holds every
// other army's relation by id. Teammates are allied_eco and the rest hostile
// unless `relations` names another state for an army.
function armies(specs) {
  const ids = specs.map((spec, index) => spec.id || 100 + index);
  return specs.map((spec, index) => {
    const slug = "imperial_" + spec.name.toLowerCase();
    const diplomaticState = {};
    specs.forEach((other, otherIndex) => {
      if (otherIndex === index) {
        return;
      }
      const relations = spec.relations || {};
      const state =
        relations[other.name] ||
        (other.team === spec.team ? "allied_eco" : "hostile");
      diplomaticState[ids[otherIndex]] = {
        state: state,
        allianceRequest: false,
      };
    });
    return {
      id: ids[index],
      name: spec.name,
      ai: spec.ai ? 1 : 0,
      defeated: spec.defeated,
      landing: spec.landing,
      commanders: spec.commanders || [
        "/pa/units/commanders/" + slug + "/" + slug + ".json",
      ],
      diplomaticState: diplomaticState,
    };
  });
}

// options: clock, sessionStorage (share one to model a reload), reload (the
// page was reloaded), assignedArmyId, random (Math.random's value, or a
// function), chatPanelId (null leaves the chat panel unregistered).
function createLiveGame(options) {
  const settings = options || {};
  const clock = settings.clock || createClock();
  const sessionStorage = settings.sessionStorage || fakeStorage();
  let random = settings.random === undefined ? 0 : settings.random;
  let lastLoc;
  const posts = [];
  const world = {
    units: new Map(),
    lookups: [],
    failures: 0,
  };

  const ctx = createContext(
    {
      loc: (text, args) => {
        lastLoc = { text: text, args: args };
        return englishLoc(text, args);
      },
      performance: {
        navigation: {
          type: settings.reload ? 1 : 0,
          TYPE_NAVIGATE: 0,
          TYPE_RELOAD: 1,
          TYPE_BACK_FORWARD: 2,
        },
      },
      handlers: {},
    },
    {
      clock: clock,
      sessionStorage: sessionStorage,
      random: () => (typeof random === "function" ? random() : random),
    }
  );
  const ko = ctx.ko;
  const json = vm.runInContext("JSON", ctx);
  const fromServer = (value) => json.parse(JSON.stringify(value));
  const CoherentPromise = coherentPromise(clock.setTimeout);

  const worldView = {
    // worldview.js:16-25: engine.call answers later, and then() parses it.
    getArmyUnits: (armyIndex, planetIndex) => {
      world.lookups.push([armyIndex, planetIndex]);
      const call = new CoherentPromise();
      const fail = world.failures > 0;
      if (fail) {
        world.failures--;
      }
      clock.setTimeout(() => {
        if (fail) {
          call.reject([{ first: "NoResult", second: "getArmyUnits" }]);
        } else {
          const units = world.units.get(armyIndex + ":" + planetIndex) || {};
          call.resolve(JSON.stringify(units));
        }
      }, 0);
      return call.then((raw) => json.parse(raw));
    },
    // helpers.js:290 engine.asyncCall: a jQuery 2 promise, whose callbacks run
    // at once if it has already resolved.
    whenPlanetsReady: () => {
      const callbacks = [];
      let ready = false;
      clock.setTimeout(() => {
        ready = true;
        callbacks.forEach((callback) => callback());
      }, 0);
      return {
        then(callback) {
          if (ready) {
            callback();
          } else {
            callbacks.push(callback);
          }
          return this;
        },
      };
    },
  };

  ctx.api = {
    getWorldView: () => worldView,
    panelsById: {},
    Panel: {
      pageId: 0,
      parentId: 0,
      // panel.js:460-465: the payload crosses as JSON.
      message: (target, name, payload) => {
        const text = JSON.stringify(payload);
        posts.push({
          target: target,
          name: name,
          payload: text === undefined ? undefined : json.parse(text),
          loc: lastLoc,
          random: random,
        });
      },
    },
  };

  if (settings.chatPanelId !== null) {
    const id = settings.chatPanelId === undefined ? 7 : settings.chatPanelId;
    ctx.api.panelsById[id] = { id: id, src: CHAT_PANEL_SRC };
  }

  ctx.model = {
    assignedArmyId: ko.observable(settings.assignedArmyId),
    players: ko.observableArray(),
    planetListState: ko.observable({ planets: [] }),
  };

  const messages = () => amdModule(ctx, MOD + "live_game/messages.js");

  const env = {
    ctx: ctx,
    clock: clock,
    sessionStorage: sessionStorage,
    world: world,
    posts: posts,
    model: ctx.model,
    handlers: ctx.handlers,
    errors: ctx.console.lines.error,

    setRandom: (value) => {
      random = value;
    },

    load: () => loadScene(ctx, "live_game"),

    module: (file) => amdModule(ctx, MOD + "live_game/" + file),

    // The chat panel registering, as api.Panel's create does (panel.js:237-238).
    registerChatPanel: (id) => {
      ctx.api.panelsById[id] = { id: id, src: CHAT_PANEL_SRC };
    },

    // live_game.js:4860-4913: stock's defaults, then two notifications, the
    // first before processDiplomaticState. stateToPlayer stays blank, as it
    // does for good after the player's defeat.
    armyState: (armies) => {
      const parsed = fromServer(armies);
      parsed.forEach((army) => {
        army.defeated = !!army.defeated;
        army.disconnected = !!army.disconnected;
        army.landing = !!army.landing;
        army.stateToPlayer = "";
        army.commanders = army.commanders || [];
      });
      ctx.model.players(parsed);
      ctx.model.players.notifySubscribers();
    },

    // live_game.js:159-304 and 4764-4779: ko.toJS of each CelestialViewModel,
    // then the sun, which is not a planet.
    celestialData: (planets) => {
      const list = planets.map((planet, index) => ({
        isSun: false,
        index: index,
        name: planet.name,
        biome: planet.biome || "earth",
        dead: planet.dead,
        has_terrain: planet.biome !== "gas",
        thrust_active: planet.target,
        target_index: planet.target_index,
        starting_planet: !!planet.starting_planet,
      }));
      list.push({
        isSun: true,
        index: planets.length,
        has_terrain: true,
        starting_planet: false,
      });
      ctx.model.planetListState({ planets: fromServer(list) });
    },

    setUnits: (armyIndex, planetIndex, counts) => {
      world.units.set(armyIndex + ":" + planetIndex, unitMap(counts));
    },

    failLookups: (count) => {
      world.failures = count;
    },

    // Every chat line the mod posted, with the messages.js category its text
    // came from and the planet name chat.js appended.
    said: () =>
      posts
        .filter((post) => post.name === "chat_message")
        .map((post) => {
          const raw = post.loc.text;
          const base = String(englishLoc(raw, post.loc.args));
          const all = messages();
          // a line can sit in two categories; a fixed Math.random tells which
          // one _.sample took it from
          const keys = Object.keys(all).filter((key) =>
            typeof post.random === "number"
              ? all[key][Math.floor(post.random * all[key].length)] === raw
              : all[key].includes(raw)
          );
          return {
            panel: post.target,
            to: post.payload.type,
            from: post.payload.player_name,
            key: keys.join("|"),
            planet: post.payload.message.slice(base.length + 1) || undefined,
            text: post.payload.message,
          };
        }),

    advance: (ms) => clock.advance(ms),
  };
  return env;
}

module.exports = {
  CHAT_PANEL_SRC,
  MOD,
  armies,
  coherentPromise,
  createLiveGame,
  englishLoc,
};
