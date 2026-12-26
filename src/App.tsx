import { useEffect, useState } from "react";
import type { Database } from "sql.js";
import type { KanjiMeta, KanjiStrokes, Problem } from "./core/types";
import { StudyPage } from "./pages/StudyPage";
import { ensureJapaneseModel, isMlKitAvailable } from "./platform/recognizer";
import { SqliteStudyRepository } from "./platform/repository";
import { openPersistentDatabase, saveDbBytes } from "./platform/sqlite";
import { buildSessionQueue } from "./core/session";

interface AppState {
  db: Database;
  repo: SqliteStudyRepository;
  problems: Problem[];
  refDict: Record<string, KanjiStrokes>;
}

const MASTER_VERSION = "joyo-v1";
const TARGET_GRADES = [4, 5, 6, 8];

export default function App() {
  const [app, setApp] = useState<AppState | null>(null);
  const [sessionId, setSessionId] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);
  const [mlKitReady, setMlKitReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = (repo: SqliteStudyRepository) => {
    const now = Date.now();
    return buildSessionQueue({
      dueProblems: repo.findDueProblems(now, 15),
      newProblems: repo.findNewProblems(TARGET_GRADES, 5),
      maxTotal: 15,
      maxNew: 5,
    });
  };

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const [db, strokesRes] = await Promise.all([
        openPersistentDatabase(),
        fetch("/data/strokes/joyo.json"),
      ]);
      const refDict = (await strokesRes.json()) as Record<string, KanjiStrokes>;
      const repo = new SqliteStudyRepository(db);

      if (repo.getSetting("master_version") !== MASTER_VERSION) {
        const [kanjiRes, problemsRes] = await Promise.all([
          fetch("/data/kanji-meta.json"),
          fetch("/data/problems.json"),
        ]);
        const kanjiList = (await kanjiRes.json()) as KanjiMeta[];
        const problemList = (await problemsRes.json()) as Problem[];
        repo.bulkLoadMaster(kanjiList, problemList, MASTER_VERSION);
        await saveDbBytes(db);
      }

      const problems = loadQueue(repo);
      if (!cancelled) {
        setApp({ db, repo, problems, refDict });
        setSessionDone(problems.length === 0);
      }
    }

    bootstrap().catch((err: unknown) => {
      if (!cancelled) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });

    if (isMlKitAvailable()) {
      ensureJapaneseModel()
        .then(() => {
          if (!cancelled) setMlKitReady(true);
        })
        .catch(() => {
          // 失敗時は matcher.ts にフォールバック
        });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  const handleReloadQueue = () => {
    if (!app) return;
    const problems = loadQueue(app.repo);
    setApp({ ...app, problems });
    setSessionDone(problems.length === 0);
    setSessionId((id) => id + 1);
  };

  const handleFreePractice = () => {
    if (!app) return;
    const problems = app.repo.getAllProblems();
    setApp({ ...app, problems });
    setSessionDone(problems.length === 0);
    setSessionId((id) => id + 1);
  };

  if (error) {
    return <main style={{ padding: "24px", color: "#dc2626" }}>初期化エラー: {error}</main>;
  }
  if (!app) {
    return <main style={{ padding: "24px" }}>DB・問題データを読み込み中...</main>;
  }

  if (sessionDone || app.problems.length === 0) {
    return (
      <main
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "16px",
          padding: "32px 20px",
          textAlign: "center",
        }}
      >
        <h1 style={{ margin: 0, fontSize: "22px" }}>セッション完了</h1>
        <p style={{ margin: 0, color: "var(--color-muted)" }}>
          現在期限が来ている復習・新規問題はありません（累計ログ: {app.repo.countReviewLogs()} 件）
        </p>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleReloadQueue();
            }}
            onClick={(e) => {
              if (e.detail === 0) handleReloadQueue();
            }}
            style={{
              minHeight: "44px",
              padding: "10px 20px",
              fontSize: "15px",
              borderRadius: "8px",
              border: "none",
              background: "var(--color-accent)",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            復習キューを再確認
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleFreePractice();
            }}
            onClick={(e) => {
              if (e.detail === 0) handleFreePractice();
            }}
            style={{
              minHeight: "44px",
              padding: "10px 20px",
              fontSize: "15px",
              borderRadius: "8px",
              border: "1px solid var(--color-border)",
              background: "var(--color-surface)",
              color: "var(--color-text)",
              cursor: "pointer",
            }}
          >
            全問題からフリー練習
          </button>
        </div>
      </main>
    );
  }

  return (
    <StudyPage
      key={sessionId}
      db={app.db}
      repo={app.repo}
      problems={app.problems}
      refDict={app.refDict}
      mlKitReady={mlKitReady}
      onSessionComplete={() => setSessionDone(true)}
    />
  );
}