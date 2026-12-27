import { useEffect, useState } from "react";
import type { Database } from "sql.js";
import { Sidebar } from "./components/Sidebar";
import type { NavTab } from "./components/Sidebar";
import { planDailyDrill } from "./core/session";
import { buildContinuitySummary } from "./core/stamps";
import type {
  AppSettings,
  DrillLoad,
  KanjiMeta,
  KanjiStrokes,
  Problem,
  SessionSummary,
} from "./core/types";
import { HomePage } from "./pages/HomePage";
import { ResultPage } from "./pages/ResultPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StudyPage } from "./pages/StudyPage";
import type { BackupPayload } from "./platform/backup";
import { ensureJapaneseModel, isMlKitAvailable } from "./platform/recognizer";
import { SqliteStudyRepository } from "./platform/repository";
import { openPersistentDatabase, saveDbBytes } from "./platform/sqlite";

type View = "home" | "study" | "result" | "settings" | "retention" | "kanji";
type SessionKind = "daily" | "weak" | "new" | "random";

interface AppCore {
  db: Database;
  repo: SqliteStudyRepository;
  refDict: Record<string, KanjiStrokes>;
}

interface ActiveSession {
  id: number;
  kind: SessionKind;
  modeLabel: string;
  requestedCount: number;
  problems: Problem[];
}

const MASTER_VERSION = "joyo-v1";
const SIDEBAR_GRADES = [4, 5, 6, 8];
const STAMP_LOOKBACK_DAYS = 90;

export default function App() {
  const [core, setCore] = useState<AppCore | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [view, setView] = useState<View>("home");
  const [drillLoad, setDrillLoad] = useState<DrillLoad>(5);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [lastSummary, setLastSummary] = useState<SessionSummary | null>(null);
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

  const getDailyPlan = (targetCount: number, now: number) =>
    planDailyDrill({
      dueProblems: core.repo.findDueProblems(now, targetCount),
      newProblems: core.repo.findNewProblems(settings.targetGrades, targetCount),
      targetCount,
    });

  const launchSession = (kind: SessionKind, countOverride?: number) => {
    const now = Date.now();
    let problems: Problem[] = [];
    let modeLabel = "今日のドリル";
    let requestedCount = countOverride ?? drillLoad;

    if (kind === "daily") {
      problems = getDailyPlan(requestedCount, now).problems;
      modeLabel = "今日のドリル";
    } else if (kind === "weak") {
      requestedCount = 10;
      problems = core.repo.findWeakProblems(requestedCount);
      modeLabel = "よく間違える字";
    } else if (kind === "new") {
      requestedCount = 5;
      problems = core.repo.findNewProblems(settings.targetGrades, requestedCount);
      modeLabel = "新出漢字";
    } else {
      requestedCount = 10;
      problems = core.repo.getRandomProblems(settings.targetGrades, requestedCount);
      modeLabel = "ランダムテスト";
    }

    if (problems.length === 0) return;

    setActiveSession((prev) => ({
      id: (prev?.id ?? 0) + 1,
      kind,
      modeLabel,
      requestedCount,
      problems,
    }));
    setView("study");
  };

  const handleReturnHome = () => {
    setSnapshotAt(Date.now());
    setView("home");
  };

  const handleSessionComplete = (summary: SessionSummary) => {
    setLastSummary(summary);
    setSnapshotAt(Date.now());
    setView("result");
  };

  const handleSelectTab = (tab: NavTab) => {
    setSnapshotAt(Date.now());
    setView(tab);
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

  const summary = core.repo.getDashboardSummary(snapshotAt, settings.targetGrades);
  const stampLogs = core.repo.listStampLogs(
    snapshotAt - STAMP_LOOKBACK_DAYS * 86_400_000
  );
  const continuity = buildContinuitySummary(
    stampLogs,
    snapshotAt,
    settings.dailyGoal
  );
  const gradeProgress = core.repo.getGradeProgress(SIDEBAR_GRADES);

  if (view === "study" && activeSession) {
    return (
      <StudyPage
        key={activeSession.id}
        db={core.db}
        repo={core.repo}
        problems={activeSession.problems}
        refDict={core.refDict}
        mlKitReady={mlKitReady}
        settings={settings}
        modeLabel={activeSession.modeLabel}
        requestedCount={activeSession.requestedCount}
        onBackHome={handleReturnHome}
        onSessionComplete={handleSessionComplete}
      />
    );
  }

  if (view === "result" && lastSummary) {
    return (
      <ResultPage
        summary={lastSummary}
        continuity={continuity}
        onBackHome={handleReturnHome}
        onContinueDrill={() =>
          launchSession(
            activeSession?.kind ?? "daily",
            lastSummary.requestedCount
          )
        }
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

  if (view === "retention" || view === "kanji") {
    const label = view === "retention" ? "復習・定着" : "漢字一覧";
    return (
      <div style={{ display: "flex", width: "100%", height: "100%", minHeight: "100vh" }}>
        <Sidebar
          activeTab={view}
          dueCount={summary.dueCardsCount}
          learnedCount={summary.learnedCardsCount}
          gradeProgress={gradeProgress}
          now={snapshotAt}
          onSelectTab={handleSelectTab}
        />
        <main
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
            padding: "32px",
          }}
        >
          <h1 style={{ margin: 0, fontFamily: "var(--font-round)", fontSize: "22px" }}>
            {label}（次のステップで実装予定）
          </h1>
          <button
            type="button"
            onClick={handleReturnHome}
            style={{
              height: "42px",
              padding: "0 20px",
              borderRadius: "12px",
              border: "1px solid var(--color-border)",
              background: "var(--color-surface)",
              color: "var(--color-text)",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ホームへ戻る
          </button>
        </main>
      </div>
    );
  }

  const drillPlan = getDailyPlan(drillLoad, snapshotAt);
  const weakCount = core.repo.countWeakKanji();

  return (
    <HomePage
      now={snapshotAt}
      summary={summary}
      continuity={continuity}
      gradeProgress={gradeProgress}
      weakCount={weakCount}
      drillLoad={drillLoad}
      drillPlan={drillPlan}
      onChangeLoad={setDrillLoad}
      onSelectTab={handleSelectTab}
      onStartDailyDrill={() => launchSession("daily")}
      onStartWeakDrill={() => launchSession("weak")}
      onStartNewDrill={() => launchSession("new")}
      onStartRandomDrill={() => launchSession("random")}
      onOpenFilterSettings={() => setView("settings")}
    />
  );
}
