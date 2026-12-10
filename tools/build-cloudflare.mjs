/**
 * Deploy only this repository's authentic Cocos game build.
 *
 * When no compiled game exists, publish a transparent informational page.
 * Do not substitute another game and do not send players to a different
 * developer's site.
 *
 * To publish the full game, build the Cocos release at build/web-mobile
 * from content you are licensed to distribute before running Wrangler.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const project = 'https://github.com/tanawutmalirum29-ux/PvZ'
const source = resolve(process.env.PVZ_COCOS_WEB_BUILD || 'build/web-mobile')
const output = resolve(process.env.PVZ_CLOUDFLARE_OUTPUT || 'dist/cloudflare')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const run = args => execFileSync(npm, args, { stdio: 'inherit' })
const directoryExists = path => existsSync(path) && statSync(path).isDirectory()

function assertRealGameBuild(path) {
    const required = [
        'index.html', 'index.js', 'application.js', 'src/import-map.json',
        'src/settings.json', 'assets/main/index.js', 'assets/main/config.json',
        'assets/resources/config.json', 'cocos-js/cc.js',
    ]
    for (const file of required) {
        if (!existsSync(join(path, file))) {
            throw new Error(`Incomplete Cocos release build: missing ${file}. Build content and run build:web:release; refusing to publish an incomplete game.`)
        }
    }
    const html = readFileSync(join(path, 'index.html'), 'utf8')
    if (!html.includes('GameCanvas') || !html.includes('System.import(') ||
        html.includes('PVZ CONTENT LAB') || html.includes('10,000 Armored Invaders')) {
        throw new Error('The web build is not the real Cocos game entrypoint.')
    }
}

const realGameReady = directoryExists(source)
if (realGameReady) {
    assertRealGameBuild(source)
    console.log('[Cloudflare] Staging this repository\'s Cocos PvZ web build.')
    run(['run', 'package:pages', '--', source, output])
    assertRealGameBuild(output)
    writeFileSync(join(output, 'DEPLOYMENT_MODE.txt'), 'real-cocos\n')
} else {
    // Replaces an older redirected website with a clear deployment status;
    // this page contains no game simulation or links to another game host.
    rmSync(output, { recursive: true, force: true })
    mkdirSync(output, { recursive: true })
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>PvZ — Game build not available</title>
<style>
html{font:16px/1.65 system-ui,Arial,sans-serif;background:#101b24;color:#eff8f2}
body{max-width:620px;margin:10vh auto;padding:24px}
h1{font-size:clamp(25px,5vw,38px)}
p{color:#bdd0c8}a{color:#8bebbc}
.card{background:#1b2f39;border:1px solid #476558;border-radius:14px;padding:24px}
</style></head><body><div class="card">
<h1>Game build not available yet</h1>
<p>This address belongs to the PvZ project. A playable Cocos web release
has not been supplied to this deployment. No substitute game is displayed
and no visitor is redirected to a different game host.</p>
<p><a href="${project}">Project source and progress</a></p>
<p><a href="/mods/powershots.zip">Download Power Shots ZIP Mod</a>
(for installation in a compatible Cocos build).</p>
</div></body></html>`
    writeFileSync(join(output, 'index.html'), html)
    writeFileSync(join(output, 'DEPLOYMENT_MODE.txt'), 'assets-required\n')
    console.warn('[Cloudflare] Cocos release missing. Publishing project status only (no redirect, no substitute game).')
}

// A downloadable ZIP for the real Cocos Mod manager, not a fake JSON Mod.
run(['run', 'mod:pack', '--', 'mods/powershots'])
const modZip = resolve('dist/mods/powershots.zip')
if (!existsSync(modZip)) throw new Error('Power Shots ZIP is missing')
mkdirSync(join(output, 'mods'), { recursive: true })
copyFileSync(modZip, join(output, 'mods/powershots.zip'))
console.log(`[Cloudflare] Ready at ${output}: ${realGameReady ? 'real Cocos game' : 'informational status page'}; /mods/powershots.zip`)
