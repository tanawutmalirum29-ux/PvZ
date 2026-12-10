import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()
function build(src, out) {
    return spawnSync(process.execPath, ['tools/build-cloudflare.mjs'], {
        cwd: root, encoding: 'utf8',
        env: { ...process.env, PVZ_COCOS_WEB_BUILD: src, PVZ_CLOUDFLARE_OUTPUT: out },
    })
}
test('No Cocos resources: NEVER publish the old stand-in game; redirect to the real upstream remake', () => {
    const temp = mkdtempSync(join(tmpdir(), 'pvz-cf-'))
    try {
        const src = join(temp, 'not-built'), out = join(temp, 'deploy')
        const run = build(src, out)
        assert.equal(run.status, 0, run.stderr)
        assert.match(readFileSync(join(out, 'DEPLOYMENT_MODE.txt'), 'utf8'), /^upstream-redirect/)
        assert.match(readFileSync(join(out, '_redirects'), 'utf8'), /\/ https:\/\/plants-vs-zombies\.cc\/ 302/)
        assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /upstream playable PvZ Remake/)
        assert.equal(existsSync(join(out, 'app.mjs')), false)
        assert.equal(existsSync(join(out, 'style.css')), false)
        assert.equal(existsSync(join(out, 'mods/powershots.zip')), true)
        assert.equal(existsSync(join(root, 'web/index.html')), false)
    } finally {
        rmSync(temp, { recursive: true, force: true })
    }
})

test('An incomplete Cocos build fails closed instead of being mistaken for the real game', () => {
    const temp = mkdtempSync(join(tmpdir(), 'pvz-cf-incomplete-'))
    try {
        const src = join(temp, 'build'), out = join(temp, 'deploy')
        mkdirSync(src)
        writeFileSync(join(src, 'index.html'), '<h1>imposter</h1>')
        const run = build(src, out)
        assert.notEqual(run.status, 0)
        assert.match(run.stderr, /Incomplete Cocos release build/)
        assert.equal(existsSync(join(out, 'index.html')), false)
    } finally {
        rmSync(temp, { recursive: true, force: true })
    }
})

// Regression: Cloudflare Workers Builds may invoke only `npx wrangler deploy`.
test("Wrangler's deploy command always builds the expected assets directory", () => {
    const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'))
    assert.equal(config.assets.directory, './dist/cloudflare')
    assert.equal(config.build?.command, 'npm run build:cloudflare')
    assert.equal(config.name, 'pvz')
})
