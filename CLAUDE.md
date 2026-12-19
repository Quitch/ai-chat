# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

AI Chat is a **client-side mod** for Planetary Annihilation: TITANS that makes AI players talk in the in-game chat — landing announcements, colonisation, invasions, tech milestones, per-planet situation reports on demand, and taunts on a kill. It ships to the Steam Workshop as a ZIP; there is no build step and no bundler. The game loads the JS directly at launch.

The checkout lives in the PA user data directory (`client_mods/ai-chat`). The game install is a second workspace folder and has its own `CLAUDE.md` covering base-game layout, shadowing, and the Coherent UI engine — read it before looking anything up in `pa/`, `pa_ex1/`, or stock `ui/main/`.

Note `modinfo.json` declares identifier `com.pa.quitch.ai-chat-dev` / display name "AI Chat DEV" so this working copy coexists with the Workshop install, but the `ui/` tree and every `coui://` path inside it use the release identifier `com.pa.quitch.ai-chat`. That mismatch is intentional — do not "fix" it.

## Commands

No build.

```sh
npm ci                            # install pinned tooling (once, or after deps change)
npm run verify                    # lint, format check, and tests with an 80% line floor
npm test                          # tests only
npx prettier --write .            # format
npx markdownlint "**/*.md" --ignore node_modules   # docs; markdownlint is not a local dep
```

`.github/workflows/ci.yml` runs `npm run verify` on every push to `develop` and `main` and on every pull request, so any lint, format, or test error you see is yours. ESLint's config is in [eslint.config.mjs](eslint.config.mjs). [.prettierrc](.prettierrc) sets `endOfLine: "auto"`, so the CRLF working tree that `.gitattributes` (`* text=auto`) produces on Windows is not reported as drift.

## Testing

[scripts/lib/scene-loader.js](scripts/lib/scene-loader.js) runs the shipped files unchanged, as their scenes do. Each test gets its own global scope, so a load guard behaves as in game. The scope holds lodash 3.9.3 and knockout 3.5.1 (the versions PA ships), PA's `session` extender over a fake `sessionStorage`, RequireJS's `define` and `require` (one module registry per scene, and a callback always waits for a 4 ms timer), and a fake clock that moves only on `advance(ms)`. Objects the scripts build belong to that scope's realm: pass them through `plain()` before `assert.deepEqual`.

[scripts/lib/live-game.js](scripts/lib/live-game.js) fakes the `live_game` scene from stock's code, with `Math.random` fixed (0 unless a test sets it). `armyState()` sets `model.players` as stock's `army_state` handler does: twice, with `stateToPlayer` blank. `celestialData()` sets `model.planetListState` with the sun last. `api.getWorldView().getArmyUnits` answers through a port of Coherent's promise, and `said()` reads back every chat line with the `messages.js` category it came from. `failLookups(n)` makes the engine reject as `engine._OnError` does. A Coherent promise passes that rejection only one `then()` deep, so it reaches `units.js`'s `otherwise` handler but never a caller's `Promise.all`.

`communication.test.js` drives the scene through `army_state`, the tick, and the panel handlers; each other test file covers one module. The coverage report counts only the files a test loads, so `shipped-scripts.test.js` lists every `ui/**/*.js` file and fails when a new one is not on its list: add the script there with its tests. When a fake adapts code from another source, list it in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) in the same commit. Check in game as well when a change touches what the fakes copy (engine calls, panel messages, or the shape of stock's model): enable the mod and start a game against AI allies.

## The Chrome 40 constraint

The game's Coherent UI runs Chromium 40. `var` only — **no `const`/`let`**, no arrow functions, no template literals, no `class`, no `Object.assign`/`Array.from`, no `String.prototype.startsWith`/`endsWith`. `for...of`, `Promise`, `Set`, `Map` and generators do work. `_` (lodash 3.9.3), `$`, `ko`, `model`, `api`, `loc` and `handlers` are globals.

[eslint.config.mjs](eslint.config.mjs) is the authoritative answer to "may I use X?" and each rule carries the Chrome version and the reasoning behind it. `es-x/restrict-to-es5` bans everything post-ES5; the whitelist block re-enables only what Chrome 40 shipped. If a feature is not in that whitelist, it is not available. Read the comments there before adding an exception.

The `eslint-plugin-lodash` `v3` rules apply to shipped code only, because `_` is a PA runtime global the Node tooling does not have. Every non-`prefer-*` rule is on. Of the `prefer-*` rules only `prefer-get`, `prefer-includes`, and `prefer-startswith` are kept, since there the lodash method stands in for a post-ES5 feature Chrome 40 lacks; the other fourteen are off as style preferences over ES5 equivalents. ESLint is held at **9.x**: `eslint-plugin-lodash` calls `context.getSourceCode`, which ESLint 10 removed. `eslint-plugin-es-x` is held at 9.x for the same reason (its 10.x needs ESLint >= 10.6).

## Architecture

### Entry points and module loading

`modinfo.json` `scenes` registers one script per game scene. Those three files ([live_game/communication.js](ui/mods/com.pa.quitch.ai-chat/live_game/communication.js), [live_game_chat/report.js](ui/mods/com.pa.quitch.ai-chat/live_game_chat/report.js), [live_game_unit_alert/kills.js](ui/mods/com.pa.quitch.ai-chat/live_game_unit_alert/kills.js)) are **plain scripts, not AMD modules**, and each follows the same shape: a `var <name>Loaded` global guard, a function wrapping everything in `try…catch` that logs both `e` and `"AI Chat: " + (e.stack || e.message || e)`. The guard matters because a scene can re-run its scripts on UI reload — without it, intervals and subscriptions would stack up. Every other file is an AMD `define()` module pulled in by absolute `coui://ui/mods/com.pa.quitch.ai-chat/…` path. Scene scripts share one JS namespace with stock UI code, so top-level names must stay distinctive.

### Cross-panel messaging

Scenes are separate panels and cannot see each other's state directly. Both directions go through `api.Panel.message`:

- **Child → parent**: `live_game_chat` and `live_game_unit_alert` each subscribe to a knockout model they can see (`model.chatLog`, `model.defeatedArmyAlerts`), decide almost nothing, and forward to `api.Panel.message(api.Panel.parentId, "<name>", payload)`. `live_game/communication.js` receives them as `handlers.<name>` (`handlers.reportIn`, `handlers.kills`) and owns all the logic.
- **Parent → chat panel**: [live_game/chat.js](ui/mods/com.pa.quitch.ai-chat/live_game/chat.js) is the only thing that speaks. It resolves the chat panel's id via `_.find(api.panelsById, {src: ".../live_game_chat.html"})`, starting in a `_.defer` and retrying every 100 ms until the panel is registered (it is not at script-eval time), then posts `chat_message` with `type` of `"team"` or `"global"` and the AI's name as `player_name`.

Adding a new trigger that lives in another scene means: a new scene entry in `modinfo.json`, a new guarded script that forwards, and a matching `handlers.<name>` in `communication.js`.

### Polling and one-shot checks

There is no event for "the AI built a thing", so `initialiseChecks` in `communication.js` runs everything off a **single** `setInterval`, whose period comes from `generateInterval()` — 10s jittered ±20%. Each tick calls `report.status` and `threats.check` directly, then `_.delay`s each ally's own checks (colony, invasion, commander, tech) by `allyIndex * (allyCheckSpread / allyCount)`. That spread does two jobs: it staggers the allies so they do not all speak at once, and it keeps every ally check inside the lifetime of the unit lookups `report.status` just performed, so an ally's checks cost no further engine calls. `allyCheckSpread` must therefore stay below `lookupLifetime` in [live_game/units.js](ui/mods/com.pa.quitch.ai-chat/live_game/units.js). Colony, invasion and commander checks only run when there is more than one living planet (`units.livingPlanetCount()`, read on each tick).

A pending `_.delay` cannot be cancelled, so allies are scheduled **by name** and re-resolved when the checks fire (`_.findIndex(aiAllies, {name: allyName})`), because `aiAllies` is rebuilt from `model.players` in the gap. That lookup is how a newly defeated ally is dropped — the captured `ally` object is a stale snapshot and never sees its own defeat.

Checks that should fire **once** (tech milestones) are not cancelled; they self-suppress. `outstandingMilestones` in [live_game/tech.js](ui/mods/com.pa.quitch.ai-chat/live_game/tech.js) filters on `milestone.reported()[allyIndex]` and `check` returns early once nothing is outstanding.

### Persistent state across UI reloads

Anything that must survive a UI refresh mid-game is a knockout observable extended with `session`:

```js
ko.observableArray().extend({ session: "aic_colonised_planets" });
```

The session key **is** the identity — modules re-declare the same observable with the same key rather than passing state around, so `aic_ally_t2_check` in `tech.js` and in `communication.js` share one stored value. Each observable reads storage only when it is created and writes it on every change, so two of them do not share the value held in memory. All keys use the `aic_` prefix. Three consequences:

- Mutating an element in place (`arr()[i] = x`) does not notify; every such write is followed by `arr.valueHasMutated()`.
- Session state outlives the game, so `clearSessionState()` in `communication.js` resets every key. It runs when the scene loads for a game whose `invite_uuid` (the id stock gives each game this client starts, copied from the host on a join) differs from `aic_game_id`, or on any scene load other than a reload when that id is empty (a direct connect). It also runs from `detectNewGame()` when the player is landing again after a processed landing, because co-op Galactic War joins each battle with the previous battle's `invite_uuid`. The server never returns a page to landing (it enters landing only from a lobby, whose page differs), so `detectNewGame` can only fire on a fresh page, and it does nothing once the checks have started. Stock keeps the player's army in landing state for the whole of a loaded save, so after one the landing check never fires again; the game id is what resets the next game. Both resets run before the check modules create their observables; a reset after that would clear storage, and the modules would write their old values back. **A new session key must be added to `sessionArrayKeys` or `clearSessionState`**, or stale state leaks into the next match.
- A loaded save, a rejoin, or a restarted client joins a game in progress with no session state. So a check that has no stored entry records what it sees and announces nothing: colony, invasion and tech per ally, commander per ally, and contact while `report.js` has no planet status. The first lookups of a loaded save come back before the planet list arrives, so colony, invasion and tech wait for a result with units in it before they record. Threat warnings are deliberately left to repeat after a load.

### Unit detection

[live_game/units.js](ui/mods/com.pa.quitch.ai-chat/live_game/units.js) is the sole wrapper over `api.getWorldView().getArmyUnits(armyIndex, planetIndex)` and caches each army-and-planet lookup for `lookupLifetime` (5 s). It exposes `countAll` (per planet, per army), `countDesired` (count of matching units per planet), `findUnitPlanets` (the planets a matching unit is on), `checkForDesired` (returns `[matchedPlanets, rejectedPlanets]` given desired units, a minimum distinct-match count, and optional excluded and ignored units), and `checkForDesiredSets` (several `checkForDesired` sets over one walk of the lookups). Everything is **substring matching against unit spec paths** via `_.includes` — `"_adv"`, `"orbital_"`, `"control_module"`. Feature modules pass literal fragments; there is no unit registry.

Two recurring gotchas:

- `model.planetListState().planets` has a trailing entry that is not a planet, so planet counts are always `planets.length - 1`. Every loop over planets repeats this. A destroyed planet keeps its index, marked `dead`, so the count never drops; `getArmyUnits` answers for a dead planet with no units and does not ask the engine.
- Faction mods name things differently, so most desired-unit lists carry parallel entries marked with a `// Bugs`, `// Legion` or `// Exiles` comment. Bugs and Legion prefix their spec paths (`bug_`, `l_`), so one fragment usually covers a whole category (`"land/bug_"`, `"_fab"`, `"_hive"`). Exiles has no prefix and reuses generic directory names (`land/can`, `land/tin`, `land/tripod`), so each unit needs its own fragment anchored to its directory (`"land/can/"`) — an unanchored word would collide with the other factions. New unit checks need the equivalent for all three.

The player's army is `model.assignedArmyId()`, not `model.armyId()`. Since PA build 124753, `armyId` and `model.player()` follow the army the client controls, which it loses at its defeat, while `assignedArmyId` survives the defeat and a reload and clears when the game ends.

Army indices are not player indices: `identifyFriendAndFoe` builds `aiAllyArmyIndex` / `enemyArmyIndex` by `_.findIndex(model.players(), …)` and those arrays are threaded through every check. `communication.js` rebuilds them on each `model.players` change, because diplomatic state and defeat change there. The order itself is stable: a player who leaves stays at their index, marked `defeated` and `disconnected` (verified in a four-army local game, 2026-10-17). Each stock `army_state` notifies `model.players` subscribers twice, first with every `stateToPlayer` blank and then filled in. Relations are read from `diplomaticState` instead, which both passes carry, and which stock keeps after the player's defeat, when it blanks `stateToPlayer` for good. So both passes see the allies, and one-off work started from the subscriber must be marked done before anything asynchronous, or it runs twice.

### Situation reports

[live_game/report.js](ui/mods/com.pa.quitch.ai-chat/live_game/report.js) totals units per planet, splits ally from enemy, and buckets each planet into `absent` / `alone` / `winning` / `losing` / `ok` by ratio (deliberately pessimistic: 4× to claim winning, 1.5× to admit losing, because the AI has imperfect information). The same function serves both the on-demand path (`playerRequested === true`, triggered by typing "report" in team chat) and the automatic one, where `checkIfWorthReporting` suppresses everything except an `ok` → `winning`/`losing` transition that differs from the last important status. That two-observable dance (`aic_planet_statuses` plus `aic_important_planet_statuses`) exists to stop a planet flip-flopping into chat spam — preserve it when touching the reporting rules.

### Messages

[live_game/messages.js](ui/mods/com.pa.quitch.ai-chat/live_game/messages.js) is a flat map of type key → array of strings; `chat.send(audience, aiName, type, planetIndex)` picks one with `_.sample`, runs it through `loc()`, and **appends the planet name**. So every entry in a planet-scoped category must be phrased to read correctly with a planet name tacked on the end ("Settling the planet of", "Purging"). Categories without a planet (`kill`, `defeat`, `playerDefeated`, `teamKill`, `enemyAllyLost`, `allyAdvTech`, `allyOrbitalTech`, `allyCatalystTech`, `allyNuke`, `allyTitan`, `allyUnitCannon`) are complete sentences. An optional fifth argument is passed to `loc()` as its replacements, so `__enemy__` in a string becomes `{ enemy: name }`'s value (`enemyCommanderSighted`, `enemyCommanderMoved`); every string in such a category must use the same placeholder. Strings are prefixed `!LOC:` for the localisation system; emoticons are not.

Adding a message type means an entry in `messages.js` plus a `chat.send(…, "<key>")` call — the key is the only link between them, and a typo fails silently as an empty message.

## Conventions

[CONTRIBUTING.md](CONTRIBUTING.md) holds the full list. The ones that bite:

- Two-space indent, camelCase, all lint warnings resolved before commit. SonarLint complexity limits are waived for the function wrapping a file's `try…catch`.
- No file shadowing unless unavoidable — this mod deliberately adds only its own files under `ui/mods/`.
- A pull request changes only what the request needs; clean-up and reformatting go in separate commits.
- Commit summaries are imperative and concise ("Report Catalyst construction"), with detail in the body.
- Update the `## Unreleased` section of [CHANGELOG.md](CHANGELOG.md) in the same commit as a user-visible change.

## Releasing

The version appears in two places and they must agree: `version` in [modinfo.json](modinfo.json) and the heading in [CHANGELOG.md](CHANGELOG.md). Also bump `date` (and `build`, the PA build the release was tested against) in `modinfo.json`. [.gitattributes](.gitattributes) `export-ignore` entries keep dev files out of the distributed archive — anything new that is tooling-only belongs on that list.
