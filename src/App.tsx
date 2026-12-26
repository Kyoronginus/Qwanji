import { useEffect, useState } from "react";
import type { Database } from "sql.js";
import type { KanjiMeta, KanjiStrokes, Problem } from "./core/types";
import { StudyPage } from "./pages/StudyPage";
import { ensureJapaneseModel, isMlKitAvailable } from "./platform/recognizer";
import { SqliteStudyRepository } from "./platform/repository";
import { openPersistentDatabase, saveDbBytes } from "./platform/sqlite";

interface SeedPayload {
  kanji: KanjiMeta[];
  problems: Problem[];
}

interface AppState {
  db: Database;
  repo: SqliteStudyRepository;
  problems: Problem[];
  refDict: Record<string, KanjiStrokes>;
}

export default function App() {
  const [app, setApp] = useState<AppState | null>(null);
  const [mlKitReady, setMlKitReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const [db, seedRes, strokesRes] = await Promise.all([
        openPersistentDatabase(),
        fetch("/data/seed-problems.json"),
        fetch("/data/strokes/sample.json"),
      ]);
      const seed = (await seedRes.json()) as SeedPayload;
      const refDict = (await strokesRes.json()) as Record<string, KanjiStrokes>;
      const repo = new SqliteStudyRepository(db);

      if (repo.countProblems() === 0) {
        for (const k of seed.kanji) repo.upsertKanji(k);
        for (const p of seed.problems) repo.upsertProblem(p);
        await saveDbBytes(db);
      }

      const problems = repo.getAllProblems();
      if (!cancelled) {
        setApp({ db, repo, problems, refDict });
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

  if (error) {
    return <main style={{ padding: "24px", color: "#dc2626" }}>初期化エラー: {error}</main>;
  }
  if (!app) {
    return <main style={{ padding: "24px" }}>DB・問題データを読み込み中...</main>;
  }

  return (
    <StudyPage
      db={app.db}
      repo={app.repo}
      problems={app.problems}
      refDict={app.refDict}
      mlKitReady={mlKitReady}
    />
  );
}