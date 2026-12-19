"use strict";

// Runs shipped scene scripts the way a PA scene does. Each context is one scene's
// global scope: a top-level var or function becomes a global, so a load guard
// works as it does in game. The context gets a fake clock, then lodash 3.9.3 and
// knockout 3.5.1 (the versions PA ships, in boot.json's order), PA's session and
// local extenders, and RequireJS's define and require. Objects a script builds
// belong to the context's realm, so pass them through plain() before
// assert.deepEqual.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const COUI_PREFIX = "coui://";

function thirdParty(name) {
  const file = require.resolve(name);
  return new vm.Script(fs.readFileSync(file, "utf8"), { filename: file });
}

const lodash = thirdParty("lodash");
const knockout = thirdParty("knockout");

const amdLoaders = new WeakMap();
const sessionKeysSeen = new WeakMap();

function modinfo() {
  return JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "modinfo.json"), "utf8")
  );
}

function couiToFsPath(entry) {
  if (!entry.startsWith(COUI_PREFIX)) {
    throw new Error("scene-loader: not a coui:// entry: " + entry);
  }
  return path.resolve(REPO_ROOT, entry.slice(COUI_PREFIX.length));
}

// PA keeps only the first console argument per line, and so does this.
function fakeConsole() {
  const lines = { log: [], error: [], warn: [] };
  return {
    lines: lines,
    log: (first) => lines.log.push(String(first)),
    error: (first) => lines.error.push(String(first)),
    warn: (first) => lines.warn.push(String(first)),
  };
}

// setTimeout and setInterval on a clock that moves only when a test says so.
// advance() fires due timers one at a time, in time order, and lets promise
// jobs settle after each, as the browser's event loop does.
function createClock(start) {
  const timers = [];
  let nextId = 1;
  let order = 0;

  const schedule = (fn, ms, args, repeat) => {
    const delay = Math.max(Number(ms) || 0, 0);
    const timer = {
      id: nextId++,
      at: clock.now + delay,
      delay: delay,
      order: order++,
      fn: fn,
      args: args,
      repeat: repeat,
    };
    timers.push(timer);
    return timer.id;
  };

  const cancel = (id) => {
    const index = timers.findIndex((timer) => timer.id === id);
    if (index !== -1) {
      timers.splice(index, 1);
    }
  };

  const nextDue = (end) => {
    let next;
    for (const timer of timers) {
      if (
        timer.at <= end &&
        (!next ||
          timer.at < next.at ||
          (timer.at === next.at && timer.order < next.order))
      ) {
        next = timer;
      }
    }
    return next;
  };

  const settle = () => new Promise((resolve) => setImmediate(resolve));

  const clock = {
    now: start === undefined ? 1700000000000 : start,
    setTimeout: (fn, ms, ...args) => schedule(fn, ms, args, false),
    setInterval: (fn, ms, ...args) => schedule(fn, ms, args, true),
    clearTimeout: cancel,
    clearInterval: cancel,
    pending: () => timers.length,
    advance: async (ms) => {
      const end = clock.now + ms;
      let fired = 0;
      await settle();
      for (;;) {
        const timer = nextDue(end);
        if (!timer) {
          break;
        }
        fired++;
        if (fired > 100000) {
          throw new Error("scene-loader: timers keep firing");
        }
        clock.now = timer.at;
        if (timer.repeat) {
          timer.at += Math.max(timer.delay, 1);
          timer.order = order++;
        } else {
          cancel(timer.id);
        }
        timer.fn(...timer.args);
        await settle();
      }
      clock.now = end;
    },
  };
  return clock;
}

// Web Storage: items are own properties, so storage[key] reads one as
// ko_utility.js does.
function fakeStorage(items) {
  const storage = Object.create({
    getItem(key) {
      return Object.hasOwn(this, key) ? this[key] : null;
    },
    setItem(key, value) {
      this[key] = String(value);
    },
    removeItem(key) {
      delete this[key];
    },
  });
  Object.assign(storage, items);
  return storage;
}

// ko_utility.js:5-50 makeStorageExtender, with helpers.js:228-270 encode and
// decode. Legacy "type:value" strings are not modelled: decode gives undefined.
function storageExtender(ctx, storage, keys) {
  const json = vm.runInContext("JSON", ctx);
  const decode = (text) => {
    try {
      return json.parse(text);
    } catch {
      return undefined;
    }
  };

  return function (target, option) {
    if (keys) {
      keys.add(option);
    }

    target.save = function (newValue) {
      if (newValue === undefined) {
        newValue = target.peek();
      }
      const encoded = json.stringify(newValue);
      if (encoded === undefined) {
        storage.removeItem(option);
        return;
      }
      storage.setItem(option, encoded);
    };

    target.subscribe(function (newValue) {
      target.save(newValue);
    });

    if (storage[option]) {
      const value = decode(storage[option]);
      if (value !== undefined) {
        target(value);
      }
    }

    return target;
  };
}

// RequireJS 2.1.11 as a scene uses it: one module registry per context, each
// factory run once, and a require() callback never run at once.
function installAmd(ctx) {
  const modules = new Map();
  const loading = new Set();
  let definition;

  ctx.define = function (deps, factory) {
    definition =
      factory === undefined ? { deps: [], factory: deps } : { deps, factory };
  };

  const load = (id) => {
    const file = couiToFsPath(id);
    if (modules.has(file)) {
      return modules.get(file);
    }
    if (loading.has(file)) {
      throw new Error("scene-loader: circular dependency on " + id);
    }

    loading.add(file);
    definition = undefined;
    vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
    const defined = definition;
    if (!defined) {
      throw new Error("scene-loader: " + id + " did not call define()");
    }
    const value =
      typeof defined.factory === "function"
        ? defined.factory.apply(undefined, defined.deps.map(load))
        : defined.factory;
    loading.delete(file);
    modules.set(file, value);
    return value;
  };

  // require.js:1405 and 1754: the callback waits for a 4 ms setTimeout even
  // when every module is already loaded.
  ctx.require = function (deps, callback) {
    if (!Array.isArray(deps)) {
      throw new TypeError(
        "scene-loader: only require([ids], callback) is faked"
      );
    }
    ctx.setTimeout(function () {
      const values = deps.map(load);
      if (callback) {
        callback.apply(undefined, values);
      }
    }, 4);
  };

  amdLoaders.set(ctx, load);
}

// `stubs` are the engine globals the test supplies (model, api, loc...). A stub
// given as undefined is left absent. `options.random` replaces Math.random, and
// `options.sessionStorage` lets two contexts share storage, as a reload does.
function createContext(stubs, options) {
  const settings = options || {};
  const clock = settings.clock || createClock();
  const ctx = {
    console: fakeConsole(),
    loc: (text) => text,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    setInterval: clock.setInterval,
    clearInterval: clock.clearInterval,
    sessionStorage: settings.sessionStorage || fakeStorage(),
    localStorage: settings.localStorage || fakeStorage(),
  };
  Object.keys(stubs || {}).forEach((name) => {
    if (stubs[name] === undefined) {
      delete ctx[name];
    } else {
      ctx[name] = stubs[name];
    }
  });
  ctx.window = ctx;
  vm.createContext(ctx);

  // lodash reads Math.random and setTimeout once, when it loads.
  vm.runInContext("Date", ctx).now = () => clock.now;
  if (settings.random) {
    vm.runInContext("Math", ctx).random = settings.random;
  }

  lodash.runInContext(ctx);
  knockout.runInContext(ctx);

  const keys = new Set();
  sessionKeysSeen.set(ctx, keys);
  ctx.ko.extenders.local = storageExtender(ctx, ctx.localStorage);
  ctx.ko.extenders.session = storageExtender(ctx, ctx.sessionStorage, keys);

  installAmd(ctx);
  return ctx;
}

function loadFile(ctx, entry) {
  const fsPath = entry.startsWith(COUI_PREFIX)
    ? couiToFsPath(entry)
    : path.join(REPO_ROOT, entry);
  vm.runInContext(fs.readFileSync(fsPath, "utf8"), ctx, { filename: fsPath });
  return ctx;
}

// The scene's scripts in modinfo.json order. Stylesheets are skipped.
function loadScene(ctx, scene) {
  const files = modinfo().scenes[scene];
  if (!files) {
    throw new Error("scene-loader: modinfo.json has no scene " + scene);
  }
  files
    .filter((entry) => entry.endsWith(".js"))
    .forEach((entry) => loadFile(ctx, entry));
  return ctx;
}

function amdModule(ctx, id) {
  return amdLoaders.get(ctx)(id);
}

function sessionKeys(ctx) {
  return Array.from(sessionKeysSeen.get(ctx));
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

module.exports = {
  REPO_ROOT,
  amdModule,
  createClock,
  createContext,
  fakeConsole,
  fakeStorage,
  loadFile,
  loadScene,
  modinfo,
  plain,
  sessionKeys,
};
