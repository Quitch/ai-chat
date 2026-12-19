# Third-party notices

This mod's own work is licensed under the MIT License in [`LICENSE`](LICENSE). The test harness files listed below adapt code from Planetary Annihilation, RequireJS, and i18next, which the MIT License does not cover. Each source's section gives the terms that apply. The harness is not part of the release zip: it is used only to test the mod.

## Planetary Annihilation

These files are derived from Planetary Annihilation code, created by Uber Entertainment and owned by Planetary Annihilation Inc. since 2018. The base-game content in them remains under its owner's terms, and the MIT License covers only this mod's changes to it.

- `scripts/lib/live-game.js` adapts:
  - the promise and `Emitter` from `ui/main/shared/js/coherent.js`
  - `getArmyUnits` from `ui/main/shared/js/api/worldview.js`
  - `engine.asyncCall` from `ui/main/shared/js/helpers.js`, for `whenPlanetsReady`
  - `message` and the panel registration in `create` from `ui/main/shared/js/api/panel.js`
  - the `army_state` handler and the planet list built from `CelestialViewModel` in `ui/main/game/live_game/live_game.js`
  - `loc` from `ui/main/shared/js/localization.js`
  - the shape of the army list in `server-script/states/playing_shared.js`
- `scripts/lib/scene-loader.js` adapts:
  - the session and local storage extenders from `ui/main/shared/js/ko_utility.js`
  - `encode` and `decode` from `ui/main/shared/js/helpers.js`
- `test/panels.test.js` adapts `processArmyDefeated` from `ui/main/game/live_game/live_game_unit_alert.js`.

## RequireJS

[RequireJS](https://github.com/requirejs/requirejs) 2.1.11, Copyright (c) 2010-2014, The Dojo Foundation All Rights Reserved. Available under the MIT or new BSD license; this mod uses it under the MIT License.

- `scripts/lib/scene-loader.js`: `installAmd` follows how RequireJS loads modules and when it runs a `require()` callback.

## i18next

[i18next](https://www.i18next.com/) v1.7.1, Copyright (c) 2013 Jan Mühlemann (jamuhl). Distributed under the MIT License.

- `scripts/lib/live-game.js`: `englishLoc` follows `applyReplacement`.

## Licence texts

### RequireJS 2.1.11: MIT License

```text
Copyright (c) 2010-2014, The Dojo Foundation All Rights Reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### i18next 1.7.1: MIT License

```text
Copyright (c) 2013 Jan Mühlemann (jamuhl)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
