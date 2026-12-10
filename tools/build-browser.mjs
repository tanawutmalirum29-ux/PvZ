/**
 * The original Cocos art archive is unavailable in a source-only checkout.
 * Build the playable browser edition from the ACTUAL TypeScript game server
 * and data, using original vector rendering instead of copyrighted sprites.
 */
import { build } from 'esbuild'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const out = resolve(process.env.PVZ_CLOUDFLARE_OUTPUT || 'dist/cloudflare')
mkdirSync(out, { recursive: true })
await build({
    entryPoints: ['web/main.ts'],
    outfile: join(out, 'game.js'),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: ['es2022'],
    tsconfig: 'tsconfig.server.json',
    minify: true,
    sourcemap: false,
    logLevel: 'info',
    legalComments: 'inline',
})
copyFileSync('web/index.html', join(out, 'index.html'))
const game = readFileSync(join(out, 'game.js'), 'utf8')
if (!game.includes('pvz:web-garden') || !game.includes('pvz:peashooter') || !game.includes('Power Shots')) {
    throw new Error('Browser build does not include the real PvZ game definitions and Power Shots adapter')
}
const html = readFileSync(join(out, 'index.html'), 'utf8')
if (!html.includes('id="lawn"') || !html.includes('src="./game.js"')) {
    throw new Error('No playable browser shell in the output')
}
writeFileSync(join(out, 'DEPLOYMENT_MODE.txt'), 'real-server-browser\n')
console.log('[PvZ] Browser play build ready, with the original simulation and original in-house vector renderer')
