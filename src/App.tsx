import { useEffect, useState } from "react";
import type { Database } from "sql.js";
import { buildSessionQueue } from "./core/session";
import type { AppSettings, KanjiMeta, KanjiStrokes, Problem } from "./core/types";
import { HomePage } from "./pages/HomePage";
import { SettingsPage } from "./pages/SettingsPage";
import { StudyPage } from "./pages/StudyPage";
import type { BackupPayload } from "./platform/backup";
import { ensureJapaneseModel, isMlKitAvailable } from "./platform/recognizer";
import { SqliteStudyRepository } from "./platform/repository";
import { openPersistentDatabase, saveDbBytes } from "./platform/sqlite";

type View = "home" | "study" | "settings";

interface AppCore {
  db: Database;
  repo: SqliteStudyRepository;
  refDict: Record<string, KanjiStrokes>;
}

const MASTER_VERSION = "joyo-v1";

export default function App() {
  const [core, setCore] = useState<AppCore | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [view, setView] = useState<View>("home");
  const [activeProblems, setActiveProblems] = useState<Problem[]>([]);
  const [modeLabel, setModeLabel] = useState("今日のセッション");
  const [sessionId, setSessionId] = useState(0);
  const [snapshotAt, setSnapshotAt] = useState(() => Date.now());
  const [mlKitReady, setMlKitReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

      const loadedSettings = repo.loadSettings();
      if (!cancelled) {
        setCore({ db, repo, refDict });
        setSettings(loadedSettings);
        setSnapshotAt(Date.now());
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
    return (
      <main style={{ padding: "24px", color: "var(--color-danger)" }}>
        初期化エラー: {error}
      </main>
    );
  }
  if (!core || !settings) {
    return <main style={{ padding: "24px" }}>DB・問題データを読み込み中...</main>;
  }

  const getDailyQueue = (currentSettings: AppSettings, now: number) =>
    buildSessionQueue({
      dueProblems: core.repo.findDueProblems(now, 15),
      newProblems: core.repo.findNewProblems(
        currentSettings.targetGrades,
        currentSettings.dailyNewLimit
      ),
      maxTotal: 15,
      maxNew: currentSettings.dailyNewLimit,
    });

  const handleStartSession = () => {
    const queue = getDailyQueue(settings, Date.now());
    if (queue.length === 0) return;
    setActiveProblems(queue);
    setModeLabel("今日のセッション");
    setSessionId((id) => id + 1);
    setView("study");
  };

  const handleStartFreePractice = () => {
    const problems = core.repo.getRandomProblems(settings.targetGrades, 10);
    if (problems.length === 0) return;
    setActiveProblems(problems);
    setModeLabel("フリー練習");
    setSessionId((id) => id + 1);
    setView("study");
  };

  const handleReturnHome = () => {
    setSnapshotAt(Date.now());
    setView("home");
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    core.repo.saveSettings(next);
    await saveDbBytes(core.db);
    setSettings(next);
    setSnapshotAt(Date.now());
  };

  const handleImportBackup = async (payload: BackupPayload) => {
    const res = core.repo.importBackup(payload);
    await saveDbBytes(core.db);
    setSettings(core.repo.loadSettings());
    setSnapshotAt(Date.now());
    return res;
  };

  const handleResetHistory = async () => {
    core.repo.resetLearningHistory();
    await saveDbBytes(core.db);
    setSnapshotAt(Date.now());
  };

  if (view === "study" && activeProblems.length > 0) {
    return (
      <StudyPage
        key={sessionId}
        db={core.db}
        repo={core.repo}
        problems={activeProblems}
        refDict={core.refDict}
        mlKitReady={mlKitReady}
        settings={settings}
        modeLabel={modeLabel}
        onBackHome={handleReturnHome}
        onSessionComplete={handleReturnHome}
      />
    );
  }

  if (view === "settings") {
    return (
      <SettingsPage
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onExportBackup={() => core.repo.exportBackup()}
        onImportBackup={handleImportBackup}
        onResetHistory={handleResetHistory}
        onBack={handleReturnHome}
      />
    );
  }

  const summary = core.repo.getDashboardSummary(snapshotAt, settings.targetGrades);
  const cards = core.repo.listCards(100);
  const queuedCount = getDailyQueue(settings, snapshotAt).length;

  return (
    <HomePage
      now={snapshotAt}
      summary={summary}
      cards={cards}
      settings={settings}
      queuedCount={queuedCount}
      mlKitReady={mlKitReady}
      onStartSession={handleStartSession}
      onStartFreePractice={handleStartFreePractice}
      onOpenSettings={() => setView("settings")}
    />
  );
}
