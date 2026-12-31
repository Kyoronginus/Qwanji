import initSqlJs from "sql.js";
import type { Database } from "sql.js";
import schemaSql from "./schema.sql?raw";

const IDB_NAME = "qwanji-sqlite-store";
const IDB_STORE = "files";
const DB_KEY = "qwanji.db";

let idbPromise: Promise<IDBDatabase> | null = null;
let writeChain: Promise<void> = Promise.resolve();
let latestWriteToken = 0;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let pendingDb: Database | null = null;

function openIdb(): Promise<IDBDatabase> {
  if (idbPromise) return idbPromise;

  idbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        idbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        idbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      idbPromise = null;
      reject(req.error);
    };
  });

  return idbPromise;
}

async function loadSavedBytes(): Promise<Uint8Array | null> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(DB_KEY);

    req.onsuccess = () => resolve((req.result as Uint8Array) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function putBytesToIdb(bytes: Uint8Array): Promise<void> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(bytes, DB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

/**
 * SQLite のバイナリを IndexedDB へ即時保存する。
 * 連続呼び出し時は書き込みを直列化し、後続の保存要求が積まれていれば中間スナップショットをスキップする。
 */
export function saveDbBytes(db: Database): Promise<void> {
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  pendingDb = null;

  const myToken = ++latestWriteToken;
  const task = writeChain
    .catch(() => {
      // 前回の書き込み失敗で後続チェーンが詰まらないようにする
    })
    .then(async () => {
      if (myToken !== latestWriteToken) return;
      const bytes = db.export();
      await putBytesToIdb(bytes);
    });

  writeChain = task;
  return task;
}

/**
 * 学習中の各問終了時など、UI 遷移をブロックしたくない場面向けの遅延保存。
 * 短時間に複数回呼ばれた場合は最後の1回にまとめる。
 */
export function scheduleSaveDb(db: Database, delayMs = 800): void {
  pendingDb = db;
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
  }
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    const target = pendingDb;
    pendingDb = null;
    if (target) {
      void saveDbBytes(target).catch((err) => {
        console.error("Failed to persist SQLite database:", err);
      });
    }
  }, delayMs);
}

/**
 * 予約済みの遅延保存があれば即座に書き出し、進行中の保存完了を待つ。
 */
export function flushPendingSave(): Promise<void> {
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  const target = pendingDb;
  pendingDb = null;
  if (target) {
    return saveDbBytes(target);
  }
  return writeChain.catch(() => {});
}

export function applySchemaAndMigrations(db: Database): void {
  db.run(schemaSql);
  runMigrations(db);
}

export async function openMemoryDatabase(): Promise<Database> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  applySchemaAndMigrations(db);
  return db;
}

export async function openPersistentDatabase(): Promise<Database> {
  const SQL = await initSqlJs({
    locateFile: () => "/sql-wasm.wasm",
  });
  const saved = await loadSavedBytes();
  const db = saved ? new SQL.Database(saved) : new SQL.Database();
  applySchemaAndMigrations(db);
  return db;
}

function runMigrations(db: Database): void {
  const res = db.exec(`PRAGMA table_info(kanji_cards)`);
  const cols = res[0]?.values.map((rows) => String(rows[1])) ?? [];
  if (!cols.includes("learning_step")) {
    db.run(
      `ALTER TABLE kanji_cards ADD COLUMN learning_step INTEGER NOT NULL DEFAULT 0`
    );
  }

  const kanjiRes = db.exec(`PRAGMA table_info(kanji)`);
  const kanjiCols = kanjiRes[0]?.values.map((rows) => String(rows[1])) ?? [];
  if (!kanjiCols.includes("kanken_level")) {
    db.run(
      `ALTER TABLE kanji ADD COLUMN kanken_level INTEGER NOT NULL DEFAULT 20`
    );
  }

  const problemRes = db.exec(`PRAGMA table_info(problems)`);
  const problemCols = problemRes[0]?.values.map((rows) => String(rows[1])) ?? [];
  if (!problemCols.includes("definition")) {
    db.run(
      `ALTER TABLE problems ADD COLUMN definition TEXT NOT NULL DEFAULT ''`
    );
  }
  if (!problemCols.includes("kanken_level")) {
    db.run(
      `ALTER TABLE problems ADD COLUMN kanken_level INTEGER NOT NULL DEFAULT 20`
    );
  }
  if (!problemCols.includes("vocab_tier")) {
    db.run(
      `ALTER TABLE problems ADD COLUMN vocab_tier INTEGER NOT NULL DEFAULT 1`
    );
  }

  db.run(
    `CREATE INDEX IF NOT EXISTS idx_kanji_kanken_level ON kanji(kanken_level)`
  );
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_problems_kanken_level ON problems(kanken_level)`
  );
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_problems_vocab_tier ON problems(vocab_tier)`
  );
}
