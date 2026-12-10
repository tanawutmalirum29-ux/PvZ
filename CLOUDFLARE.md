# PvZ — Cloudflare Worker Deployment

This repository is the source of **our own Cocos 4 PvZ Mod project**. It is not a proxy or redirect to another developer's website.

## What the current build can do

- **Source and Mods:** Gameplay source, the genuine Cocos ZIP Mod `Power Shots`, and the 10,000 buckethead challenge are maintained here.
- **The playable Cocos build:** Not in Git. To use the actual Cocos graphics, animation, audio and menus, the build environment must have a compatible Cocos 4 toolchain and the game's required resources with **distribution rights**.
- **Cloudflare fallback:** If `build/web-mobile` is absent, `npm run build:cloudflare` creates a plain **build-status page** at this project's Worker, plus `/mods/powershots.zip`. It never launches another game, never draws a substitute game, and never redirects players away.

A green CI check confirms the deployment package is generated correctly; it does **not** mean a complete playable Cocos game has been built.

## Cloudflare Workers Builds

| Setting | Value |
| --- | --- |
| GitHub repository | `tanawutmalirum29-ux/PvZ` |
| Production branch | `main` |
| Build command | Leave blank (the Wrangler config runs the build) |
| Deploy command | `npx wrangler deploy` |
| Worker name | `pvz` |
| Static assets directory | `dist/cloudflare` |

The repository's `wrangler.jsonc` has `build.command = "npm run build:cloudflare"`, so Wrangler creates `dist/cloudflare` **before** uploading. This prevents the previous "assets.directory does not exist" failure, even when Workers Builds runs only the deploy command.

GitHub repository changes will reach the live Worker only when your Cloudflare Workers Builds Git connection deploys `main` successfully. Cloudflare account settings and deployment rights are separate from GitHub.

## Compile and host our actual game

The code alone is not a runnable Cocos build. Prepare a build machine with the compatible Cocos CLI/engine, Node 22, Python 3.10+, Pillow, NumPy and ffmpeg. The exact technical toolchain setup is documented in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). Cocos web output must be built **from this repo**, including the current Mods and the in-game Install Mods control.

On a build machine where resource files and tooling are available:

```sh
npm ci
npm run build:content -- --pak /path/to/main.pak --exe /path/to/PlantsVsZombies.exe
npm run build:web:release
npm run build:cloudflare
cat dist/cloudflare/DEPLOYMENT_MODE.txt
# Expected: real-cocos
npx wrangler deploy
```

The resource import command is for files you are lawfully allowed to use. **Owning a game copy does not by itself authorize publishing its copyrighted images, animations, characters, sounds or music to the public.** For a public Worker release, obtain appropriate distribution permission or substitute resources you own or have licensed; do not commit `main.pak` or an original game's executable to the public repository.

`npm run build:cloudflare` uses the existing Cocos `package:pages` pipeline to stage the genuine compiled release and split its large resource ZIP into Cloudflare-compatible pieces.

### Verification

```sh
npm run test:cloudflare
npm run test:server
npm run mod:pack -- mods/powershots
npm run mod:test -- dist/mods/powershots
```

- `DEPLOYMENT_MODE.txt = real-cocos`: compiled original Cocos engine and gameplay assets are staged.
- `DEPLOYMENT_MODE.txt = assets-required`: only a build-status page is staged (no game, no redirection).
- A missing or incomplete Cocos release may not be represented as a playable game.

## Mod #1: Power Shots

The real ZIP Mod lives in [mods/powershots/](mods/powershots/). Every shooter plant counts its own projectile launches; shot number `n` deals `2^n` damage (capped at `2^52` for safe numeric state). The trial level defines 200 waves of 50 buckethead zombies (10,000 total), with a limit on active zombies.

When the compiled Cocos game is running, use **Install Mods** or **Options → Mods → Import** to install `powershots.zip`, enable it, Apply, restart and launch:

```text
/level powershots:bucket-gauntlet
```

If only the status page is deployed, the ZIP remains downloadable at `/mods/powershots.zip` but cannot be played there until the real game build has been supplied.

See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for source-code licensing and attribution.
