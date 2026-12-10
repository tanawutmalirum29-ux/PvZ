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
