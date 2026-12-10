# Deploy the real PvZ Remake to Cloudflare Workers

The repository contains **one real game**, the TypeScript/Cocos 4 PvZ Remake derived from [cheng1559/pvz-remake](https://github.com/cheng1559/pvz-remake). The prior independently drawn `web/` simulation was a mistake; it has been removed.

## What is online right now?

- The code, a Power Shots gameplay ZIP Mod and its buckethead challenge are in this repository.
- **A full Cocos build is not in Git.** The upstream remake converts art/animation/audio/text from a properly obtained original game's `main.pak` and `PlantsVsZombies.exe`; this repo intentionally lacks those binaries and the resulting `assets/resources/base.zip`.
- Unless a complete Cocos release is available, `npm run build:cloudflare` generates only an **explicit redirect** to the upstream developer's actual playable remake at [plants-vs-zombies.cc](https://plants-vs-zombies.cc/), plus a downloadable Power Shots ZIP Mod at `/mods/powershots.zip`. It never builds another game or republishes images scraped from a third-party site.
- This redirect lets visitors play the **real upstream game**, but it is **not our own self-hosted game**, and the Mod is **not preinstalled** in its separate origin. Download the ZIP and install via the real game's **Options → Mods → Import → Apply**, then restart and enter `/level powershots:bucket-gauntlet` in its debug console.

## Deployment settings for your existing `pvz.*.workers.dev` Worker

This project includes `wrangler.jsonc` for a static-asset Worker named `pvz`.

| Workers Builds setting | Value |
| --- | --- |
| Git repository | `tanawutmalirum29-ux/PvZ` |
| Production branch | `main` |
| Build command | `npm run build:cloudflare` |
| Deploy command | `npx wrangler deploy` |
| Assets directory | `dist/cloudflare` from `wrangler.jsonc` |

**The exact error from 2026-12-10 (`assets.directory ... dist/cloudflare does not exist`) is prevented at the repository level:** `wrangler.jsonc` now includes `build.command = "npm run build:cloudflare"`. As a result, even if Workers Builds has an **empty Build command** and goes straight to `npx wrangler deploy`, Wrangler runs the build before looking for the static-asset directory. Leave the Workers Builds **Build command blank** if you want to avoid doing the same build twice; keep **Deploy command `npx wrangler deploy`**. If you instead set the Workers Builds Build command, the Wrangler custom build command can be removed or both builds will run.

The build succeeds in fallback mode without Cocos resources, but **only stages a redirect to the actual upstream PvZ Remake plus the Power Shots ZIP**. A successful deployment does not mean the full Cocos game has been hosted on your Worker.

Cloudflare Workers Builds Git/CI settings are stored in Cloudflare, not GitHub. Check **Cloudflare Dashboard → Workers & Pages → pvz → Settings → Build**. We cannot update a Worker deployment just by changing GitHub if that Cloudflare Git connection is not configured to deploy `main`.

## How to host the genuine Cocos game at your Worker address

1. Use the **exact Cocos CLI/engine forks** specified in upstream [Development and Builds](https://github.com/cheng1559/pvz-remake#-development-and-builds). The standalone `npm ci` does **not** install the `cocos` builder. The build machine needs the upstream Cocos 4 toolchain, Python/Pillow/NumPy/ffmpeg and Node 22.
2. On your own build machine, with resource files you have the **right to use**, import resources:
   
   ```sh
   npm ci
   npm run build:content -- --pak /path/to/main.pak --exe /path/to/PlantsVsZombies.exe
   npm run build:web:release
   ```
3. Inspect the real output at `build/web-mobile/` (it must contain `index.html`, `index.js`, `application.js`, `assets/main/index.js`, `assets/resources/config.json`, Cocos JS and the built base-resource ZIP). After confirming that you **have rights to publish all assets you are about to upload**:
   
   ```sh
   npm run build:cloudflare
   # Expected log: Staging the genuine Cocos PvZ Remake web release.
   # dist/cloudflare/DEPLOYMENT_MODE.txt must say real-cocos
   npx wrangler deploy
   ```

This uses the upstream `npm run package:pages` packager, which splits the large original resource archive into Cloudflare-compatible parts. It keeps all original Cocos gameplay, graphics, menus and Mod functionality instead of drawing its own simulation.

**Rights are not interchangeable:** a lawful personal copy of a game does not by itself grant public redistribution rights for the game's copyrighted sprites, sounds or binary resources. For a public self-hosted build, provide an independently owned/licensed art pack or obtain the necessary distribution permissions. Never upload `main.pak`, `PlantsVsZombies.exe` or their extracted proprietary content to a public GitHub repo.

## Mod #1 remains inside the real engine

The real Cocos game uses `mods/powershots/`, not JSON mock mods. The Mod's shooter events count each projectile by plant and set damage to `2^n` (n begins at 1), capped at `2^52` to keep finite exact integers. Its challenge is **200 × 50 buckethead zombies** with a limit on simultaneous active zombies. Install the packed `powershots.zip` using the built-in Cocos Mod manager. The real game's web template already exposes an **Install Mods** button.

## CI checks

GitHub Actions tests the Mod and the Cloudflare builder. It deliberately uses the redirect mode because the copyrighted game resources are not stored in Git. **A green GitHub Action is not evidence that the full PvZ game or its graphics has been deployed.**

The verified real-game packaging workflow is tested separately by `tests/tools/pages.test.ts`, including the large-ZIP splitter. The final real website should be checked visually and with `npm run verify:pages -- https://<your-deployed-origin> dist/cloudflare` after a rights-cleared release.
