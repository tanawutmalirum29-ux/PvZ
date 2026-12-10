/**
 * Lazy, local-only ZIP reader for the original game's converted Cocos base Mod.
 *
 * Reads images individually from a Blob; a 40+ MB legitimate game archive does
 * NOT have to be expanded into hundreds of megabytes of eager image buffers.
 * We never fetch remote copyrighted assets or upload the user's local archive.
 */
import { inflateSync } from 'fflate'

interface Entry { name: string; method: number; compressed: number; size: number; local: number; data?: number }
const MAX_FILE = 64 * 1024 * 1024
const MAX_PACK = 512 * 1024 * 1024
const utf8 = new TextDecoder()

async function bytes(blob: Blob, start: number, end: number): Promise<Uint8Array> {
    return new Uint8Array(await blob.slice(start, end).arrayBuffer())
}
function cleanPath(raw: string): string {
    const name = raw.replaceAll('\\', '/').replace(/^\.\//, '')
    if (!name || name.startsWith('/') || /^[a-z]+:/i.test(name) ||
        name.split('/').some(part => part === '..')) throw new Error('Unsafe ZIP entry name: ' + raw)
    return name
}
/** Parse the ZIP central directory without decompressing image assets. */
export class LocalZip {
    private constructor(readonly blob: Blob, readonly entries: Map<string, Entry>) {}

    static async open(blob: Blob): Promise<LocalZip> {
        if (blob.size > MAX_PACK || blob.size < 22) throw new Error('ZIP file has an unsupported size')
        const tailOffset = Math.max(0, blob.size - 65557)
        const tail = await bytes(blob, tailOffset, blob.size)
        const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength)
        let end = tail.length - 22
        while (end >= 0 && (view.getUint32(end, true) !== 0x06054b50 ||
            end + 22 + view.getUint16(end + 20, true) !== tail.length)) end--
        if (end < 0) throw new Error('Invalid ZIP: missing central directory')
        let count = view.getUint16(end + 10, true)
        let size = view.getUint32(end + 12, true)
        let offset = view.getUint32(end + 16, true)
        if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) {
            if (end < 20 || view.getUint32(end - 20, true) !== 0x07064b50) {
                throw new Error('Invalid ZIP64 locator')
            }
            const address = Number(view.getBigUint64(end - 12, true))
            const recordBytes = await bytes(blob, address, address + 56)
            if (recordBytes.length !== 56) throw new Error('Invalid ZIP64 directory')
            const record = new DataView(recordBytes.buffer)
            if (record.getUint32(0, true) !== 0x06064b50) throw new Error('Invalid ZIP64 header')
            count = Number(record.getBigUint64(32, true))
            size = Number(record.getBigUint64(40, true))
            offset = Number(record.getBigUint64(48, true))
        }
        if (!Number.isSafeInteger(size) || !Number.isSafeInteger(offset) ||
            size > MAX_PACK || count > 20000 || offset + size > blob.size) {
            throw new Error('Invalid ZIP directory bounds')
        }
        const raw = await bytes(blob, offset, offset + size)
        const dir = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
        const entries = new Map<string, Entry>()
        let at = 0
        for (let i = 0; i < count; i++) {
            if (at + 46 > raw.length || dir.getUint32(at, true) !== 0x02014b50) {
                throw new Error('Corrupt ZIP directory')
            }
            const flags = dir.getUint16(at + 8, true)
            const method = dir.getUint16(at + 10, true)
            let compressed = dir.getUint32(at + 20, true)
            let fileSize = dir.getUint32(at + 24, true)
            let local = dir.getUint32(at + 42, true)
            const nameLength = dir.getUint16(at + 28, true)
            const extraLength = dir.getUint16(at + 30, true)
            const commentLength = dir.getUint16(at + 32, true)
            const next = at + 46 + nameLength + extraLength + commentLength
            if (next > raw.length) throw new Error('Corrupt ZIP entry bounds')
            const name = cleanPath(utf8.decode(raw.subarray(at + 46, at + 46 + nameLength)))
            for (let e = at + 46 + nameLength, endExtra = e + extraLength; e + 4 <= endExtra;) {
                const tag = dir.getUint16(e, true), length = dir.getUint16(e + 2, true)
                if (e + 4 + length > endExtra) throw new Error('Invalid ZIP64 extra')
                if (tag === 1) {
                    let p = e + 4
                    const read = () => { const n = Number(dir.getBigUint64(p, true)); p += 8; return n }
                    if (fileSize === 0xffffffff) fileSize = read()
                    if (compressed === 0xffffffff) compressed = read()
                    if (local === 0xffffffff) local = read()
                }
                e += 4 + length
            }
            at = next
            if (name.endsWith('/')) continue
            if ((flags & 1) || (method !== 0 && method !== 8)) {
                throw new Error('Unsupported ZIP compression/encryption: ' + name)
            }
            if (entries.has(name)) throw new Error('Duplicate ZIP path: ' + name)
            if (![compressed, fileSize, local].every(Number.isSafeInteger) ||
                compressed > MAX_PACK || fileSize > MAX_PACK || local >= blob.size) {
                throw new Error('Invalid ZIP entry size: ' + name)
            }
            entries.set(name, { name, method, compressed, size: fileSize, local })
        }
        return new LocalZip(blob, entries)
    }

    findPaths(name: string): string[] {
        return [...this.entries.keys()].filter(p => p === name || p.endsWith('/' + name))
    }

    async read(name: string, limit = MAX_FILE): Promise<Uint8Array> {
        const e = this.entries.get(name)
        if (!e) throw new Error('Missing ZIP file: ' + name)
        if (e.size > limit) throw new Error('ZIP entry exceeds limit: ' + name)
        const header = await bytes(this.blob, e.local, e.local + 30)
        if (header.length !== 30) throw new Error('Truncated ZIP header')
        const localView = new DataView(header.buffer)
        if (localView.getUint32(0, true) !== 0x04034b50) throw new Error('Bad ZIP local header')
        const dataStart = e.local + 30 + localView.getUint16(26, true) + localView.getUint16(28, true)
        if (dataStart + e.compressed > this.blob.size) throw new Error('ZIP entry exceeds file')
        const compressed = await bytes(this.blob, dataStart, dataStart + e.compressed)
        const output = e.method === 8 ? inflateSync(compressed) : compressed
        if (output.length !== e.size) throw new Error('ZIP entry size mismatch: ' + name)
        return output
    }
}

export interface PackSprite { file: string; width: number; height: number; scale?: number }
export interface ArtIndex {
    sprites: Record<string, PackSprite>
    reanim: Record<string, string>
}

/**
 * Accepts our licensed converted Cocos base.zip, or an owner's compiled
 * web-release ZIP containing exactly one base.zip. No requests to EA/upstream
 * servers and no redistribution of the unpacked resources.
 */
export async function openLocalArtPack(blob: Blob): Promise<{ zip: LocalZip, index: ArtIndex, prefix: string }> {
    let zip = await LocalZip.open(blob)
    let matches = zip.findPaths('manifest.json')
    if (!matches.length) {
        const bases = [...zip.entries.keys()].filter(p =>
            /(?:^|\/)assets\/resources\/(?:native\/[^/]+\/)?base\.zip$/i.test(p))
        if (bases.length !== 1) throw new Error('Expected a Cocos base.zip, or a web ZIP containing one')
        const inner = await zip.read(bases[0], MAX_PACK)
        zip = await LocalZip.open(new Blob([inner.slice().buffer]))
        matches = zip.findPaths('manifest.json')
    }
    if (matches.length !== 1) throw new Error('The original graphics ZIP requires exactly one manifest.json')
    const prefix = matches[0].slice(0, -'manifest.json'.length)
    const manifest = JSON.parse(utf8.decode(await zip.read(prefix + 'manifest.json', 1024 * 1024)))
    if (manifest?.id !== 'pvz') throw new Error('This is not a PvZ base resource pack')
    const content = JSON.parse(utf8.decode(await zip.read(prefix + 'content.json', 16 * 1024 * 1024)))
    const index = content?.resources
    if (!index?.sprites || !index?.reanim || typeof index.sprites !== 'object' || typeof index.reanim !== 'object') {
        throw new Error('The PvZ resource pack has no sprites or animation manifest')
    }
    if (!index.sprites['pvz:background1'] || !index.reanim['pvz:peashooter'] ||
        !index.reanim['pvz:zombie_walk']) {
        throw new Error('The base resource pack is missing the original lawn/character resources')
    }
    return { zip, index, prefix }
}
