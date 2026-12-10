# Creator Chaos — original challenge scenarios

This data-only Mod adds **three standalone challenge levels** to the PvZ Remake engine. It does not include third-party artwork, audio or executable game assets, and does not modify the original adventure progression.

| ID for debug console | Recording idea |
| --- | --- |
| `creatorchaos:pea-horde` | Five peashooters against a 46-zombie escalating horde |
| `creatorchaos:wallnut-fortress` | Five wallnuts are the frontline against 42 zombies |
| `creatorchaos:armored-stampede` | Ten starting shooters versus 46 heavily armored and pole-vaulting zombies |

> Counts above describe the explicit zombie wave entries in the JSON; actual spawn timing is determined by the engine. The scenarios are experiments and still need in-game balance testing.

## Build and install

From the repository root:

```sh
npm ci
npm run mod:pack -- mods/creatorchaos
npm run mod:test -- dist/mods/creatorchaos
```

Import `dist/mods/creatorchaos.zip` from **Options → Mods → Import**, enable it, Apply, and restart. On desktop press `/` to open Debug Console (or double-tap bottom-right on mobile).

```text
/level creatorchaos:pea-horde
/level creatorchaos:wallnut-fortress
/level creatorchaos:armored-stampede
/gamespeed 2
/restart
```

## Editing scenarios

Change `assets/gameplay/levels.json` to adjust starting sun, initial plants, seed slots, zombie types or waves. Each new level must also have a corresponding entry in `assets/presentation/levels.json`. Repack and import after editing.

This Mod contains only definitions referring to the licensed base-game resources. The PvZ Remake engine still requires legally sourced content or fully independently created replacements. Do not commit or upload copyrighted `main.pak`, executables or third-party art/audio.

Code licensing and source attribution: see [LICENSE](../../LICENSE) and [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).
