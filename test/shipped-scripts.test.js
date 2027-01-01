"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { REPO_ROOT } = require("../scripts/lib/scene-loader.js");

// The coverage report lists only the files a test loads, so a shipped script
// no test loads would never count against the 80% floor.
const TESTED = [
  "ui/mods/com.pa.quitch.ai-chat/live_game/chat.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/colony.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/commander.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/communication.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/invasion.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/landing.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/messages.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/report.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/superweapons.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/tech.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/threats.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game/units.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game_chat/report.js",
  "ui/mods/com.pa.quitch.ai-chat/live_game_unit_alert/kills.js",
];

function shippedScripts() {
  return fs
    .readdirSync(path.join(REPO_ROOT, "ui"), { recursive: true })
    .filter((file) => file.endsWith(".js"))
    .map((file) => path.posix.join("ui", file.split(path.sep).join("/")))
    .sort();
}

describe("shipped scripts", () => {
  it("are all ones the suite tests", () => {
    assert.deepEqual(shippedScripts(), TESTED);
  });
});
