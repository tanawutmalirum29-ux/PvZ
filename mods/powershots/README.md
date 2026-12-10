# Power Shots — mod #1

Power Shots increases the damage of each actual projectile fired **by the same shooter plant** to `2^n`, counting its own projectiles (n = 1, 2, 3, ...). One plant does not increase another plant's counter. A Repeater's two projectiles are two shots. Shot counts are saved with the plant using a registered entity extension.

For example: shot 1 = 2, 2 = 4, 3 = 8, 4 = 16, 5 = 32, 10 = 1,024, 20 = 1,048,576. To protect the numeric engine, values **saturate at 2^52** after shot 52; the shot count still continues.

## 10,000 armored zombies
`/level powershots:bucket-gauntlet`

This challenge builds **200 groups × 50 buckethead zombies = 10,000**. It starts with five peashooters (one per row), gives 9,990 sun, and restricts incoming groups using a 160-living-zombie cap to avoid spawning all 10,000 simultaneously. Waves can pause when the lawn is crowded, so the total duration depends on how quickly zombies are eliminated. It does **not** create 10k live actors at once.

## Installation in the Cocos game
```sh
npm ci
npm run mod:pack -- mods/powershots
npm run mod:test -- dist/mods/powershots
```
Import `dist/mods/powershots.zip` through **Install Mods** in the web build (or Options → Mods → Import), Apply and restart. Use `/level powershots:bucket-gauntlet` in the debug console. Disable the Mod to restore normal projectile damage.

The Mod contains only gameplay data and scripts, not EA/PopCap assets. The upstream game still needs legitimately licensed original resources or fully independent replacements.

The Cloudflare deployment uses the actual compiled Cocos game when a rights-cleared release is supplied. If the actual Cocos release is missing, Cloudflare deployment fails explicitly instead of showing an unrelated game, redirect, or placeholder. See [CLOUDFLARE.md](../../CLOUDFLARE.md).
