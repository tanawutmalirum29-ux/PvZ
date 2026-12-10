# Cloudflare Pages — PVZ Content Lab

This repository has two **different** runtimes:

1. **Browser Content Lab** (`web/`) — a playable original-art, independent five-lane shooter simulation with a safe `Install Mods` JSON importer. It has the first Mod `Power Shots`, per-turret `2^n` damage and 200 groups of 50 armored invaders (10,000 total).
2. **Cocos PvZ Remake** (`assets/`, `mods/`) — the original open-source remake from cheng1559, plus a **separate, real Cocos ZIP Mod** at `mods/powershots/`. The full Cocos browser build requires resource files from a legally licensed copy or independently created/licensed replacements; these files are **not** included and are **not** published by the Cloudflare build.

## Deploy the immediately playable Content Lab

Connect this GitHub repository to [Cloudflare Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages). Choose the repo `tanawutmalirum29-ux/PvZ` and set:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework | None |
| Build command | `npm run build:cloudflare` |
| Build output directory | `dist/cloudflare` |
| Root | repository root |

Cloudflare Pages then builds the original-art browser lab when new commits land on `main`. You will get a `*.pages.dev` URL **after you connect and deploy it**. No Cloudflare credentials, project or domain are currently configured in this repository.

To verify locally:

```sh
npm ci
npm run build:cloudflare
node --test web/simulation.test.mjs
```

The built site is static and has no remote API or JS dependencies. For local serving, run `python3 -m http.server 8080 --directory dist/cloudflare`, then open `http://localhost:8080`.

## Mod installation in the browser lab

Click **Install Power Shots** to load the hosted `web/mods/powershots.json`, or click **Import .json Mod** to install a supported configuration. Installed configuration is stored locally in the browser; it does not execute uploaded scripts. The game continues to simulate all 200 groups safely, with up to 160 active armored invaders at any one time and no 10k-at-once render.

**Do not feed a Cocos ZIP into the browser lab's JSON installer.** It is a different runtime.

## Cocos mod (when the game has licensed assets)

```sh
npm run mod:pack -- mods/powershots
npm run mod:test -- dist/mods/powershots
```

Cocos release web builds use `npm run build:web:release` with the upstream Cocos 4 toolchain and assets prepared according to the [upstream build guide](https://github.com/cheng1559/pvz-remake). The Cocos HTML build template includes an **Install Mods** button that opens the game's native Mod manager. The ZIP produced by the above commands is the one to install in the Cocos game.

**Do not publish PopCap/EA images, audio, characters or original executables unless you hold the relevant distribution rights.** The original-art browser lab deploy intentionally contains none of them.
