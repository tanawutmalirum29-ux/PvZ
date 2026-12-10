import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()
function runBuild(src, out) {
    return spawnSync(process.execPath, ['tools/build-cloudflare.mjs'], {
        cwd: root, encoding: 'utf8', timeout: 90000,
        env: { ...process.env, PVZ_COCOS_WEB_BUILD: src, PVZ_CLOUDFLARE_OUTPUT: out },
    })
}

test('source-only checkout builds PLAYABLE original-engine browser game, not a placeholder', () => {
    const temp = mkdtempSync(join(tmpdir(), 'pvz-cf-browser-'))
    try {
        const src = join(temp, 'unbuilt'), out = join(temp, 'deploy')
        mkdirSync(out)
        writeFileSync(join(out, 'index.html'), '<h1>old status page</h1>')
        const res = runBuild(src, out)
        assert.equal(res.status, 0, res.stdout + '\n' + res.stderr)
        assert.equal(readFileSync(join(out, 'DEPLOYMENT_MODE.txt'), 'utf8'), 'real-server-browser\n')
        const html = readFileSync(join(out, 'index.html'), 'utf8')
        const js = readFileSync(join(out, 'game.js'), 'utf8')
        assert.match(html, /id="lawn"/)
        assert.match(html, /src="\.\/game\.js"/)
        assert.doesNotMatch(html, /Game build not available yet|plants-vs-zombies\.cc/)
        assert.match(js, /pvz:web-garden/)
        assert.match(js, /pvz:peashooter/)
        assert.match(js, /powershots/)
        assert.ok(js.length > 40000, 'the actual game simulation must be bundled, not a fake 2k shell')
        assert.equal(existsSync(join(out, '_redirects')), false)
    } finally { rmSync(temp, { recursive: true, force: true }) }
})

test('incomplete compiled Cocos build does not get silently treated as a valid game', () => {
    const temp = mkdtempSync(join(tmpdir(), 'pvz-cf-incomplete-'))
    try {
        const src = join(temp, 'build'), out = join(temp, 'deploy')
        mkdirSync(src)
        writeFileSync(join(src, 'index.html'), '<h1>imposter</h1>')
        const res = runBuild(src, out)
        assert.notEqual(res.status, 0)
        assert.match(res.stderr, /Incomplete Cocos web release/)
        assert.equal(existsSync(join(out, 'index.html')), false)
    } finally { rmSync(temp, { recursive: true, force: true }) }
})

test('Wrangler always builds the server-powered browser edition before deployment', () => {
    const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'))
    assert.equal(config.assets.directory, './dist/cloudflare')
    assert.equal(config.build?.command, 'npm run build:cloudflare')
    assert.equal(config.name, 'pvz')
})
