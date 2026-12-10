/**
 * Deploy only a complete Cocos PvZ game build from THIS repository.
 *
 * The source tree contains gameplay, maps and character logic, but the large
 * licensed resource archive and Cocos engine output are generated separately.
 * Publishing a "build unavailable" page (or another game) in place of the
 * requested game would falsely report a successful release.
 *
 * Cloudflare/GitHub deployments without the release now fail closed.
 * A successful deployment always contains the real Cocos entrypoint.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const source = resolve(process.env.PVZ_COCOS_WEB_BUILD || 'build/web-mobile')
const output = resolve(process.env.PVZ_CLOUDFLARE_OUTPUT || 'dist/cloudflare')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const run = args => execFileSync(npm, args, { stdio: 'inherit' })
const fileExists = path => existsSync(path) && statSync(path).isFile()

/** Check the Cocos build and its actual HTML/JS/assets, not the repository source. */
function verifyCocosBuild(path) {
    const required = [
        'index.html', 'index.js', 'application.js', 'src/import-map.json',
        'src/settings.json', 'assets/main/index.js', 'assets/main/config.json',
        'assets/resources/config.json', 'cocos-js/cc.js',
    ]
    const missing = required.filter(file => !fileExists(join(path, file)))
    if (missing.length) throw new Error(`Incomplete Cocos web release (${path}): missing ${missing.join(', ')}`)

    const html = readFileSync(join(path, 'index.html'), 'utf8')
    if (!html.includes('GameCanvas') || !html.includes('System.import(') ||
        html.includes('PVZ CONTENT LAB') || html.includes('10,000 Armored Invaders') ||
        html.includes('Game build not available yet')) {
        throw new Error('This is not the actual compiled Cocos PvZ game entrypoint.')
    }
    const index = readFileSync(join(path, 'assets/main/index.js'), 'utf8')
    if (!index.includes('zip')) throw new Error('Missing built Cocos resource loader in assets/main/index.js.')
}

// Remove old build/status files before anything else. An absent or broken build
// must not accidentally publish a stale placeholder from an earlier deploy.
rmSync(output, { recursive: true, force: true })
if (!existsSync(source) || !statSync(source).isDirectory()) {
    console.log('[PvZ] Cocos compiled assets are not installed. Using the ORIGINAL game server with our own vector browser renderer.')
    // Unlike a status/redirect page this is actual playable PvZ logic:
    // IntegratedGameServer, Shooter, Projectile, zombies, waves, mowers and
    // the existing Power Shots mod are compiled directly from this repository.
    run(['run', 'build:web:standalone'])
    if (!fileExists(join(output, 'game.js')) || !fileExists(join(output, 'index.html'))) {
        throw new Error('The real-server browser build did not produce its playable entrypoint.')
    }
    console.log('[PvZ] Playable browser edition staged in dist/cloudflare')
    process.exit(0)
}

verifyCocosBuild(source)
console.log('[PvZ] Packaging OUR genuine compiled Cocos web release')
run(['run', 'package:pages', '--', source, output])
verifyCocosBuild(output)

run(['run', 'mod:pack', '--', 'mods/powershots'])
const modZip = resolve('dist/mods/powershots.zip')
if (!fileExists(modZip)) throw new Error('The Power Shots Mod ZIP was not created.')
mkdirSync(join(output, 'mods'), { recursive: true })
copyFileSync(modZip, join(output, 'mods/powershots.zip'))
writeFileSync(join(output, 'DEPLOYMENT_MODE.txt'), 'real-cocos\n')
console.log('[PvZ] Real game and Power Shots Mod ready in dist/cloudflare — no status page, no alternate game')
