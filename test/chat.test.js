"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createLiveGame } = require("../scripts/lib/live-game.js");

function load(options) {
  const env = createLiveGame(options);
  env.celestialData([{ name: "Alpha" }, { name: "Beta" }]);
  return { env, chat: env.module("chat.js") };
}

describe("chat.send", () => {
  it("speaks in the given channel as the AI, with the planet's name last", async () => {
    const { env, chat } = load();

    chat.send("team", "Ally", "colonise", 1);
    chat.send("global", "Ally", "kill");
    await env.advance(10);

    assert.deepEqual(
      env.said().map((line) => [line.panel, line.to, line.from, line.key]),
      [
        [7, "team", "Ally", "colonise"],
        [7, "global", "Ally", "kill"],
      ]
    );
    assert.equal(env.said()[0].text, "Getting established on Beta");
    assert.equal(env.said()[1].planet, undefined);
    assert.deepEqual(env.errors, []);
  });

  it("fills a placeholder from the replacements it is given", async () => {
    const { env, chat } = load();

    chat.send("team", "Ally", "enemyCommanderSighted", 0, { enemy: "Foe" });
    await env.advance(10);

    assert.equal(env.said()[0].text, "Foe's commander spotted on Alpha");
  });

  it("keeps looking for the chat panel until it registers", async () => {
    const { env, chat } = load({ chatPanelId: null });

    await env.advance(350);
    env.registerChatPanel(12);
    await env.advance(100);
    chat.send("team", "Ally", "alone", 0);
    await env.advance(10);

    assert.deepEqual(
      env.said().map((line) => [line.panel, line.text]),
      [[12, "We own Alpha"]]
    );
  });
});

describe("messages", () => {
  it("names the enemy in every commander line and nowhere else", () => {
    const { env } = load();
    const messages = env.module("messages.js");
    const named = ["enemyCommanderSighted", "enemyCommanderMoved"];

    Object.keys(messages).forEach((key) => {
      assert.ok(messages[key].length > 0, key + " is empty");
      messages[key].forEach((line) => {
        assert.equal(
          line.includes("__"),
          named.includes(key),
          key + ": " + line
        );
        if (named.includes(key)) {
          assert.match(line, /__enemy__/);
        }
      });
    });
  });
});
