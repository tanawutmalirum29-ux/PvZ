import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { randomBytes } from 'node:crypto'

const root = process.cwd()
function build(src, out) {
    return spawnSync(process.execPath, ['tools/build-cloudflare.mjs'], {
        cwd: root, encoding: 'utf8',
        env: { ...process.env, PVZ_COCOS_WEB_BUILD: src, PVZ_CLOUDFLARE_OUTPUT: out },
    })
}

test('missing real Cocos assets fail deploy; no status HTML, redirect or fake game is emitted', () => {
    const temp = mkdtempSync(join(tmpdir(), 'pvz-cf-'))
    try {
        const src = join(temp, 'not-built'), out = join(temp, 'deploy')
        mkdirSync(out)
        writeFileSync(join(out, 'index.html'), '<h1>old fake placeholder</h1>')
        const run = build(src, out)
        assert.notEqual(run.status, 0)
        assert.match(run.stderr, /Cannot publish PvZ: real Cocos web release is missing/)
        assert.match(run.stderr, /Cloudflare Workers Builds checked out the Git source/)
        assert.match(run.stderr, /Build the real PvZ Cocos game/)
        assert.doesNotMatch(run.stderr, /ModuleJob\.run/)
        assert.equal(existsSync(join(out, 'index.html')), false)
        assert.equal(existsSync(join(out, '_redirects')), false)
        assert.equal(existsSync(join(out, 'mods/powershots.zip')), false)
    } finally {
        rmSync(temp, { recursive: true, force: true })
    }
})

test('an incomplete Cocos build fails closed instead of publishing a false game', () => {
    const temp = mkdtempSync(join(tmpdir(), 'pvz-cf-incomplete-'))
    try {
        const src = join(temp, 'build'), out = join(temp, 'deploy')
        mkdirSync(src)
        writeFileSync(join(src, 'index.html'), '<h1>imposter</h1>')
        const run = build(src, out)
        assert.notEqual(run.status, 0)
        assert.match(run.stderr, /Incomplete Cocos web release/)
        assert.equal(existsSync(join(out, 'index.html')), false)
    } finally {
        rmSync(temp, { recursive: true, force: true })
    }
})

test('Wrangler always invokes the real Cocos build guard before deploying assets', () => {
    const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'))
    assert.equal(config.assets.directory, './dist/cloudflare')
    assert.equal(config.build?.command, 'npm run build:cloudflare')
    assert.equal(config.name, 'pvz')
})

/**
 * Package a minimal SYNTHETIC Cocos folder to test the success path of our
 * packaging logic. This fixture is deliberately NOT a playable game or art
 * asset, and is never published or uploaded by CI.
 */
test('compiled Cocos-layout output packs with small licensed-base-size ZIP, not only fail guards', () => {
    const temp = mkdtempSync(join(tmpdir(), 'pvz-cocos-package-test-'))
    try {
        const src = join(temp, 'build'), out = join(temp, 'stage')
        const files = {
            'index.html': '<!doctype html><canvas id="GameCanvas"></canvas><button id="pvz-install-mods"></button><script>System.import("./index.js")</script>',
            'index.js': 'window.pvzMainLoaded = true',
            'application.js': 'window.pvzApp = true',
            'src/import-map.json': '{"imports":{"cc":"./../cocos-js/cc.js"}}',
            'src/settings.json': '{}',
            'cocos-js/cc.js': '/* compiled Cocos runtime stub for packaging test */',
            'assets/main/config.json': '{}',
            'assets/resources/config.json': '{}',
            'assets/main/index.js': 'var x=1;m.downloader.register(".zip",function(e,t,i){if(p.isNative){i(new Error("native"))}else i(new Error("whole archive"))}),m.parser.register(".zip",function(e,t,i){return i(null,e)});',
            'assets/resources/native/48/base.zip': randomBytes(900),
        }
        for (const [name, body] of Object.entries(files)) {
            const dest = join(src, name)
            mkdirSync(dirname(dest), { recursive: true })
            writeFileSync(dest, body)
        }
        const run = build(src, out)
        assert.equal(run.status, 0, run.stdout + '\n' + run.stderr)
        assert.equal(readFileSync(join(out, 'DEPLOYMENT_MODE.txt'), 'utf8'), 'real-cocos\n')
        assert.equal(existsSync(join(out, '_redirects')), false)
        assert.equal(existsSync(join(out, 'mods/powershots.zip')), true)
        assert.equal(existsSync(join(out, 'assets/resources/native/48/base.zip')), false)
        assert.match(readFileSync(join(out, 'assets/main/index.js'), 'utf8'), /Base archive download failed/)
        assert.match(readFileSync(join(out, 'src/import-map.json'), 'utf8'), /cc-[0-9a-f]{16}\.js/)
    } finally {
        rmSync(temp, { recursive: true, force: true })
    }
})
