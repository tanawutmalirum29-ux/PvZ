/**
 * Cloudflare deploy must never copy the unrelated stand-in web game.
 *
 * A present Cocos release is validated and packaged with the upstream Pages
 * packager (which splits the large base resource ZIP for Cloudflare limits).
 * Without a release, the only safe temporary output is a clearly identified
 * link/302 to the upstream playable PvZ Remake. No substitute game is built.
 *
 * Usage after building with legally distributable resources:
 *   npm run build:web:release
 *   npm run build:cloudflare
 *   npx wrangler deploy
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const originalGame = 'https://plants-vs-zombies.cc/'
const source = resolve(process.env.PVZ_COCOS_WEB_BUILD || 'build/web-mobile')
const output = resolve(process.env.PVZ_CLOUDFLARE_OUTPUT || 'dist/cloudflare')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function run(args) {
    execFileSync(npm, args, { stdio: 'inherit' })
}

function directoryExists(path) {
    return existsSync(path) && statSync(path).isDirectory()
}

function assertRealGameBuild(path) {
    const required = [
        'index.html', 'index.js', 'application.js', 'src/import-map.json',
        'src/settings.json', 'assets/main/index.js', 'assets/main/config.json',
        'assets/resources/config.json', 'cocos-js/cc.js',
    ]
    for (const file of required) {
        if (!existsSync(join(path, file))) {
            throw new Error(`Incomplete Cocos release build: missing ${file}. Run build:content and build:web:release first. Refusing to publish a placeholder game.`)
        }
    }
    const html = readFileSync(join(path, 'index.html'), 'utf8')
    if (!html.includes('GameCanvas') || !html.includes('System.import(') ||
        html.includes('PVZ CONTENT LAB') || html.includes('10,000 Armored Invaders')) {
        throw new Error('The web build is not the actual Cocos PvZ Remake entrypoint. Refusing to publish it.')
    }
}

const realGameReady = directoryExists(source)
if (realGameReady) {
    // Never silently fall back to a redirect when someone attempted a Cocos
    // build. A broken build is a deployment failure, not another game.
    assertRealGameBuild(source)
    console.log('[Cloudflare] Staging the genuine Cocos PvZ Remake web release.')
    run(['run', 'package:pages', '--', source, output])
    assertRealGameBuild(output)
    writeFileSync(join(output, 'DEPLOYMENT_MODE.txt'), 'real-cocos\n')
} else {
    rmSync(output, { recursive: true, force: true })
    mkdirSync(output, { recursive: true })
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Open the actual PvZ Remake</title>
<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${originalGame}"></head>
<body><p>This site is not a PvZ Remake build yet. Opening the <a href="${originalGame}">upstream playable PvZ Remake</a>.
The full Cocos game cannot be hosted here until the genuine release and distributable resources are available.</p>
<p><a href="/mods/powershots.zip">Download the Power Shots ZIP Mod</a> and import it into the real game's Mod Manager.</p></body></html>`
    writeFileSync(join(output, 'index.html'), html)
    writeFileSync(join(output, '_redirects'), `/ ${originalGame} 302\n/index.html ${originalGame} 302\n`)
    writeFileSync(join(output, 'DEPLOYMENT_MODE.txt'), 'upstream-redirect\n')
    console.warn('[Cloudflare] No Cocos release found. Publishing an explicit 302 to the upstream real game, NEVER a drawn replacement.')
}

// A stable ZIP download for the Cocos game's own Mod manager. The packer is
// deterministic for the current source, and no copyrighted art is included.
run(['run', 'mod:pack', '--', 'mods/powershots'])
const modZip = resolve('dist/mods/powershots.zip')
if (!existsSync(modZip)) throw new Error('Power Shots Mod pack failed: ZIP is missing')
mkdirSync(join(output, 'mods'), { recursive: true })
copyFileSync(modZip, join(output, 'mods/powershots.zip'))
console.log(`[Cloudflare] Ready: ${output} (${realGameReady ? 'real Cocos game' : 'upstream redirect only'}). Stable Mod: /mods/powershots.zip`)
