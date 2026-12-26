import initSqlJs from "sql.js";
import type { Database } from "sql.js";
import schemaSql from "./schema.sql?raw";

const IDB_NAME = "qwanji-sqlite-store";
const IDB_STORE = "files";
const DB_KEY = "qwanji.db";

function openIdb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
            req.result.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    })
}

async function loadSavedBytes(): Promise<Uint8Array | null> {
    const idb = await openIdb();
    return new Promise((resolve, reject) => {
        const tx = idb.transaction(IDB_STORE, "readonly")
        const req = tx.objectStore(IDB_STORE).get(DB_KEY)

        req.onsuccess = () => resolve((req.result as Uint8Array) ?? null);
        req.onerror = () => reject(req.error);
    });
}

export async function saveDbBytes(db: Database): Promise<void> {
    const bytes = db.export();
    const idb = await openIdb();
    return new Promise((resolve, reject) => {
        const tx = idb.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(bytes, DB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    })
}

export async function openMemoryDatabase(): Promise<Database> {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.run(schemaSql);
    return db;
}

export async function openPersistentDatabase(): Promise<Database> {
    const SQL = await initSqlJs({
        locateFile: () => "/sql-wasm.wasm",
    });
    const saved = await loadSavedBytes();
    const db = saved ? new SQL.Database(saved) : new SQL.Database();
    db.run(schemaSql);
    return db;
}