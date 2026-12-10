import assert from 'node:assert/strict'
import test from 'node:test'
import { BrowserGame, definitions, levels, stages } from './game-core'

test('web game parses the EXACT original PvZ gameplay source and registers real stages', () => {
    assert.ok(definitions.plants['pvz:peashooter'].shooter)
    assert.equal(definitions.boards['pvz:frontyard'].rows, 5)
    assert.equal(stages.length, 3)
    assert.equal(levels.levels['pvz:web-garden'].rules?.kind, 'pvz:adventure')
    assert.ok(levels.levels['pvz:adventure-1-1'])
})

test('real server accepts plant placement and advances actual zombie waves', () => {
    const game = new BrowserGame('pvz:web-garden', false)
    try {
        const start = game.snapshot()
        assert.equal(start.phase, 'gameplay')
        assert.equal(start.sun, 250)
        assert.equal(start.wave.total, 5)
        assert.deepEqual(start.mowers.map(m => m.row), [0,1,2,3,4])
        assert.equal(game.command({ type: 'selectSeed', seedId: 'pvz:peashooter' }), undefined)
        assert.equal(game.command({ type: 'placePlant', row: 2, column: 1 }), undefined)
        assert.equal(game.snapshot().plants.length, 1)
        assert.equal(game.snapshot().plants[0].typeId, 'pvz:peashooter')
        assert.equal(game.snapshot().sun, 150)
        game.step(710)
        const after = game.snapshot()
        assert.equal(after.wave.index >= 1, true)
        assert.equal(after.zombies.some(z => z.typeId === 'pvz:normal'), true)
        assert.equal(after.plants.length, 1)
    } finally { game.dispose() }
})

test('existing Power Shots Mod can run inside original web server and dispose cleanly', () => {
    const game = new BrowserGame('pvz:web-nightfall', true)
    try {
        assert.equal(game.snapshot().phase, 'gameplay')
        assert.equal(game.command({ type: 'selectSeed', seedId: 'pvz:peashooter' }), undefined)
        assert.equal(game.command({ type: 'placePlant', row: 1, column: 1 }), undefined)
        game.step(700)
        assert.equal(game.snapshot().wave.index >= 1, true)
    } finally { game.dispose() }
    const ordinary = new BrowserGame('pvz:web-garden', false)
    try { assert.equal(ordinary.snapshot().phase, 'gameplay') }
    finally { ordinary.dispose() }
})
