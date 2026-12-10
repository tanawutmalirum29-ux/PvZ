import assert from 'node:assert/strict'
import test from 'node:test'
import { zipSync, strToU8 } from 'fflate'
import { LocalZip, openLocalArtPack } from './local-zip'
import { sampleArtTrack } from './original-art'

const json = (x: unknown) => strToU8(JSON.stringify(x))
const baseFiles = (id = 'pvz') => ({
    'manifest.json': json({ schemaVersion: 1, id, version: '0.2.1', apiVersion: 1, contentHash: 'local-owner-test' }),
    'content.json': json({ resources: {
        sprites: { 'pvz:background1': { file: 'assets/images/background1.png', width: 1400, height: 600 } },
        reanim: { 'pvz:peashooter': 'assets/reanim/peashooter.json',
            'pvz:zombie_walk': 'assets/reanim/zombie_walk.json' },
    } }),
    'assets/images/background1.png': strToU8('PNG fixture: just a byte index, not artwork'),
    'assets/reanim/peashooter.json': json({ schemaVersion: 3, id: 'pvz:peashooter', fps: 12, durationSeconds: 1, tracks: [] }),
    'assets/reanim/zombie_walk.json': json({ schemaVersion: 3, id: 'pvz:zombie_walk', fps: 12, durationSeconds: 1, tracks: [] }),
})
const file = (entries: Record<string, Uint8Array>) => new Blob([zipSync(entries).slice().buffer])

test('reads the actual base content format lazily, without shipping any PvZ original sprites', async () => {
    const blob = file(baseFiles())
    const { zip, prefix, index } = await openLocalArtPack(blob)
    assert.equal(prefix, '')
    assert.equal(index.sprites['pvz:background1'].width, 1400)
    assert.equal(Object.keys(index.reanim).length, 2)
    assert.ok(zip.entries.has('assets/images/background1.png'))
    assert.equal(new TextDecoder().decode(await zip.read('assets/images/background1.png')),
        'PNG fixture: just a byte index, not artwork')
})

test('accepts a licensed compiled web archive wrapping the actual Cocos base.zip', async () => {
    const inner = zipSync(baseFiles())
    const outer = file({
        'index.html': strToU8('<!doctype html>'),
        'assets/resources/native/48/base.zip': inner,
    })
    const { zip, index } = await openLocalArtPack(outer)
    assert.ok(zip.entries.has('manifest.json'))
    assert.equal(index.reanim['pvz:peashooter'], 'assets/reanim/peashooter.json')
})

test('rejects unrelated packs and unsafe ZIP entry paths', async () => {
    await assert.rejects(openLocalArtPack(file(baseFiles('unrelated'))), /not a PvZ base/)
    await assert.rejects(openLocalArtPack(file({ 'index.html': strToU8('unrelated release') })),
        /Expected a Cocos base.zip/)
    await assert.rejects(LocalZip.open(file({ '../outside.txt': strToU8('unsafe') })), /Unsafe ZIP entry/)
})

test('samples original reanimation track keyframes with linear interpolation and step holds', () => {
    const frame = (timeSeconds: number, x: number, interpolation: 'linear' | 'step') => ({
        timeSeconds, x, y: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0, alpha: 1,
        sprite: 'pvz:fixture', interpolation,
    })
    const track = { id: 'body', zIndex: 0, keyframes: [frame(0, 0, 'linear'), frame(1, 20, 'step')] }
    assert.equal(sampleArtTrack(track, .5)?.x, 10)
    assert.equal(sampleArtTrack(track, 1)?.x, 20)
    assert.equal(sampleArtTrack(track, -1), null)
    const hold = { ...track, keyframes: [frame(0, 0, 'step'), frame(1, 20, 'step')] }
    assert.equal(sampleArtTrack(hold, .5)?.x, 0)
})
