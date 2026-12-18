"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  createClock,
  createContext,
  loadScene,
  plain,
} = require("../scripts/lib/scene-loader.js");

// A child panel of live_game, posting to its parent (panel.js:460-465).
function panel(scene, model) {
  const posts = [];
  const clock = createClock();
  const ctx = createContext(
    {
      api: {
        Panel: {
          parentId: 0,
          message: (target, name, payload) =>
            posts.push([target, name, plain(payload ?? null)]),
        },
      },
    },
    { clock: clock }
  );
  ctx.model = model(ctx.ko);
  loadScene(ctx, scene);
  return { ctx, clock, posts };
}

describe("live_game_chat", () => {
  const chatScene = () =>
    panel("live_game_chat", (ko) => ({ chatLog: ko.observableArray() }));

  it("asks for a report when the player types report in team chat", () => {
    const { ctx, posts } = chatScene();

    ["report", "Report!", "REPORT", "report?"].forEach((message) => {
      ctx.model.chatLog.push({ type: "team", message: message });
    });

    assert.deepEqual(posts, [
      [0, "reportIn", null],
      [0, "reportIn", null],
      [0, "reportIn", null],
      [0, "reportIn", null],
    ]);
  });

  it("ignores report in global chat and any other team line", () => {
    const { ctx, posts } = chatScene();

    ctx.model.chatLog.push({ type: "global", message: "report" });
    ["reports", "status report", "rapport", ""].forEach((message) => {
      ctx.model.chatLog.push({ type: "team", message: message });
    });

    assert.deepEqual(posts, []);
  });

  it("asks once per line when the scene loads twice", () => {
    const { ctx, posts } = chatScene();
    loadScene(ctx, "live_game_chat");

    ctx.model.chatLog.push({ type: "team", message: "report" });

    assert.equal(posts.length, 1);
    assert.deepEqual(ctx.console.lines.error, []);
  });

  it("logs what stops it, and does not throw", () => {
    const { ctx } = panel("live_game_chat", () => ({}));

    assert.match(ctx.console.lines.error[1], /^AI Chat: TypeError/);
  });
});

describe("live_game_unit_alert", () => {
  const alertScene = () => {
    const scene = panel("live_game_unit_alert", (ko) => ({
      defeatedArmyAlerts: ko.observableArray([]),
    }));
    const { ctx } = scene;
    // live_game_unit_alert.js:676-686 processArmyDefeated: the alert is
    // pushed onto the same array, and shifted off it six seconds later.
    scene.defeat = (payload) => {
      const alerts = ctx.model.defeatedArmyAlerts();
      alerts.push(payload);
      ctx.model.defeatedArmyAlerts(alerts);
      ctx._.delay(() => {
        const array = ctx.model.defeatedArmyAlerts();
        array.shift();
        ctx.model.defeatedArmyAlerts(array);
      }, 6000);
    };
    return scene;
  };

  it("passes each defeat to live_game once, with its killer", async () => {
    const { clock, defeat, posts } = alertScene();
    const red = { index: 2, name: "Red" };
    const blue = { index: 3, name: "Blue" };

    defeat({ defeated: red, killer: blue });
    await clock.advance(1000);
    defeat({ defeated: blue });
    await clock.advance(10000);

    assert.deepEqual(posts, [
      [0, "kills", [red, blue]],
      [0, "kills", [blue, null]],
    ]);
  });

  it("still passes on a defeat after the earlier alerts expire", async () => {
    const { clock, defeat, posts } = alertScene();
    const red = { index: 2, name: "Red" };

    defeat({ defeated: red });
    await clock.advance(7000);
    defeat({ defeated: red });
    await clock.advance(7000);

    assert.equal(posts.length, 2);
  });

  it("passes each defeat once when the scene loads twice", async () => {
    const { clock, ctx, defeat, posts } = alertScene();
    loadScene(ctx, "live_game_unit_alert");

    defeat({ defeated: { index: 2, name: "Red" } });
    await clock.advance(7000);

    assert.equal(posts.length, 1);
    assert.deepEqual(ctx.console.lines.error, []);
  });

  it("logs what stops it, and does not throw", () => {
    const { ctx } = panel("live_game_unit_alert", () => ({}));

    assert.match(ctx.console.lines.error[1], /^AI Chat: TypeError/);
  });
});
