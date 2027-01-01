# CHANGELOG

## Unreleased

- Requires Mod Changelogs, which Community Mods installs with this mod

## v1.5.2 - 2026-12-18

- Fix AI allies falling silent once you are defeated on PA build 124753 and later

## v1.5.1 - 2026-11-28

- Fix an ally not reporting its lost planets once it has no colony or factory left
- Fix an ally reporting a planet lost while it still holds it and later announcing it colonised again
- Fix allies announcing enemy contact on a planet again each time enemy units come and go
- Fix allies repeating old news when you load a saved game or rejoin one
- Fix allies not reporting new colonies, invasions or their commander's moves in a loaded game
- Fix allies still reporting colonies, invasions and commander locations once every other planet has been destroyed
- Fix allies repeating the enemy fleet warning for the same fleet, and warning once per enemy army when several share a planet

## v1.5.0 - 2026-10-28

- Allies tell you which planet an enemy commander is on when they first spot it, and again if it moves. For an enemy army with more than one commander, allies report each planet the first time they spot one of its commanders there
- Allies react when you are defeated or when a human on your team destroys an enemy, and an enemy AI reacts when an AI it is allied with is defeated
- Allies warn you when a moving planet is heading for a planet where your team has units
- Fix an ally never announcing where it landed when the game fails to answer a unit lookup
- Fix allies warning that a planet is moving after it has been destroyed
- Fix a defeated AI taunting you when you surrender
- Fix allies not reporting a lost planet once every planet they hold has a factory
- Fix AI allies falling silent once you are defeated
- Fix allies staying silent about things they had already reported in a loaded game, when you start or load another game after it
- Fix situation reports and planet warnings ignoring the units of human allies
- Fix allies not answering a request for a situation report when the game briefly fails to answer a unit lookup

## v1.4.1 - 2026-10-17

- Fix an ally invasion message that read badly with the planet name after it
- Fix one lost-planet message appearing twice as often as the others
- Fix kill and defeat messages naming an AI in a shared army "army N" instead of its name

## v1.4.0 - 2026-08-06

- Improve performance by reducing how often the game is asked for unit information
- Fix allies falling silent for a time when the game fails to answer a unit lookup

## v1.3.0 - 2026-08-03

- Allies warn you about enemy nukes, unit cannons, Halleys, Catalysts and Titans they have scouted
- Allies tell you when they move their commander to another planet
- Allies tell you when they complete a nuclear launcher, Titan or unit cannon
- Allies warn you when a planet starts moving under its own engines
- Allies warn you when an enemy fleet threatens a planet your team still holds
- Allies warn you when the enemy reaches a planet your team holds
- Allies call for help when their army on a planet is being destroyed
- Support the Exiles faction
- Fix issues with Legion Expansion unit detection
- Fix vehicles (not tanks) and scouts not counting towards an ally's army size
- Fix factories counting towards an ally's army size
- Fix Bugs allies never reporting Catalyst construction
- Fix a Bugs orbital factory counting as a colony
- Fix allies staying silent about their landing location on slow-loading systems

## v1.2.2 - 2026-07-31

- Report when building a Catalyst
- Fix situation reports counting an enemy army as friendly
- Fix planets held outright reporting as okay rather than owned
- Fix checks using stale army indices after a player leaves
- Fix defeated allies continuing to issue situation reports
- Fix situation reports being duplicated when you have multiple AI allies
- Fix allies with multiple commanders not reporting their landing location
- Fix an orbital fabber alone triggering a colonisation message
- Fix Bugs gas giant colonisation never being reported
- Fix fabbers counting towards the size of an invasion force
- Fix duplicate messages when several players are defeated at once

## v1.2.1 - 2023-08-23

- Fix invalid operations in array reductions
- Fix allies not reporting their landing locations

## v1.2 - 2023-06-21

- Improved support for Bugs faction

## v1.1 - 2023-06-10

- Fixed AI not reporting tech and status changes on single planet maps

## v1.0.1 - 2023-06-04

- Fixed AIs not communicating landing locations

## v1.0 - 2023-06-03

- AI won't reset its message state on UI refresh
- Allies automatically report significant changes in planetary status
- AIs comment on their kills and defeat
- Fixed allies being blind to some enemy AIs when reporting status
- Count non-AI enemies towards assessments

## v0.7 - 2023-05-01

- Allies inform you when they start heading into T2
- Allies inform you when they start building orbital for the first time
- Variance added to AI checks to prevent all messages arriving at once

## v0.6 - 2023-04-29

- Correctly identifies Commanders and Colonels as fabbers for the purpose of colonisation checks
- Fix invasion notifications always triggering for the home planet when the AI expanded to another planet
- Improvements to how the AI detects its own invasions

## v0.5 - 2023-04-28

- Allied reports now inform you when your team is the sole presence on a planet
- Situation reports won't be issued by defeated allies
- Situation reports are more pessimistic
- Allies report when they're driven off a planet
- Fixed ally reports not reporting losing situations as intended

## v0.4 - 2023-04-27

- Allies will report the situation for your team per-planet upon request, simply send "report" in team chat
- AI more likely to call out its invasions
- AI calls out when it establishes a presence on a gas giant

## v0.3 - 2023-04-24

- Allies inform you when they're invading a planet

## v0.2 - 2023-04-20

- Fixed issue with AI allies not telling you where they landed in some circumstances
- Support an AI ally with multiple commanders landing on multiple worlds
- Allies inform you when they're colonising a new planet

## v0.1 - 2023-04-16

- AI allies will notify you which planet they landed on on multi-planet maps
