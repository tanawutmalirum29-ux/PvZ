/** Device-local storage for the owner's game resource archive. No network use. */
const DB = 'pvz-browser-personal-assets'
const STORE = 'resources'
const KEY = 'licensed-base-pack'

function database(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return reject(new Error('This browser has no private asset storage'))
        const req = indexedDB.open(DB, 1)
        req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
        }
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error || new Error('Could not open private asset storage'))
    })
}
async function operation<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await database()
    try {
        return await new Promise<T>((resolve, reject) => {
            const tx = db.transaction(STORE, mode)
            const req = action(tx.objectStore(STORE))
            let value: T
            req.onsuccess = () => { value = req.result }
            req.onerror = () => reject(req.error || new Error('Private archive operation failed'))
            tx.oncomplete = () => resolve(value)
            tx.onerror = () => reject(tx.error || new Error('Private archive transaction failed'))
            tx.onabort = () => reject(tx.error || new Error('Private archive transaction aborted'))
        })
    } finally { db.close() }
}
export async function saveLocalArt(blob: Blob): Promise<void> {
    if (blob.size > 512 * 1024 * 1024) throw new Error('Original art ZIP exceeds the private storage limit')
    await operation('readwrite', store => store.put(blob, KEY))
}
export async function restoreLocalArt(): Promise<Blob | undefined> {
    const data = await operation<unknown>('readonly', store => store.get(KEY))
    return data instanceof Blob ? data : undefined
}
export async function forgetLocalArt(): Promise<void> {
    await operation('readwrite', store => store.delete(KEY))
}
