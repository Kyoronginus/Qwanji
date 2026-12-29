import { useCallback, useEffect, useState } from "react";
import type { Database } from "sql.js";
import type { NavTab } from "./components/Sidebar";
import { planDailyDrill, selectDistinctKanjiProblems } from "./core/session";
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
import { KanjiIndexPage } from "./pages/KanjiIndexPage";
import type { GradeGroupKey } from "./pages/KanjiIndexPage";
import { ResultPage } from "./pages/ResultPage";
import { RetentionPage } from "./pages/RetentionPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StatsPage } from "./pages/StatsPage";
import { StudyPage } from "./pages/StudyPage";
import type { BackupPayload } from "./platform/backup";
import { ensureJapaneseModel, isMlKitAvailable } from "./platform/recognizer";
import { SqliteStudyRepository } from "./platform/repository";
import {
  flushPendingSave,
  openPersistentDatabase,
  saveDbBytes,
} from "./platform/sqlite";

type View = "home" | "study" | "result" | "settings" | "retention" | "kanji" | "stats";
type SessionKind = "daily" | "due" | "weak" | "new" | "random" | "char";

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
  targetChar?: string;
  selectedGrades?: number[];
}

const MASTER_VERSION = "joyo-v2";
const ALL_GRADES = [1, 2, 3, 4, 5, 6, 8];
const STAMP_LOOKBACK_DAYS = 90;

function gradeToGroupKey(grade: number): GradeGroupKey {
  if (grade === 1) return "g1";
  if (grade === 2) return "g2";
  if (grade === 3) return "g3";
  if (grade === 4) return "g4";
  if (grade === 5) return "g5";
  if (grade === 6) return "g6";
  return "jh";
}

export default function App() {
  const [core, setCore] = useState<AppCore | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [view, setView] = useState<View>("home");
  const [drillLoad, setDrillLoad] = useState<DrillLoad>(5);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [lastSummary, setLastSummary] = useState<SessionSummary | null>(null);
  const [inspectedKanji, setInspectedKanji] = useState<{
    char: string | null;
    gradeGroup: GradeGroupKey;
  } | null>(null);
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

  // アプリがバックグラウンドへ回った際、遅延保存中のSQLiteデータを即座に書き出す
  useEffect(() => {
    const flush = () => {
      void flushPendingSave();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flush();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  const loadCatalog = useCallback(
    (grades: number[]) => (core ? core.repo.listKanjiCatalog(grades) : []),
    [core]
  );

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

  const getDailyPlan = (targetCount: number, now: number) => {
    const poolSize = Math.max(targetCount * 4, 40);
    return planDailyDrill({
      dueProblems: core.repo.findDueProblems(
        now,
        poolSize,
        settings.backlogOrder
      ),
      newProblems: core.repo.findNewProblems(settings.targetGrades, poolSize),
      targetCount,
    });
  };

  const launchSession = (
    kind: SessionKind,
    options?: { count?: number; char?: string; grades?: number[] }
  ) => {
    const now = Date.now();
    let problems: Problem[] = [];
    let modeLabel = "今日のドリル";
    let requestedCount = options?.count ?? drillLoad;
    let targetChar: string | undefined;
    let selectedGrades: number[] | undefined;

    if (kind === "daily") {
      problems = getDailyPlan(requestedCount, now).problems;
      modeLabel = "今日のドリル";
    } else if (kind === "due") {
      requestedCount = options?.count ?? 20;
      problems = selectDistinctKanjiProblems(
        core.repo.findDueProblems(
          now,
          Math.max(requestedCount * 4, 40),
          settings.backlogOrder
        ),
        requestedCount
      );
      modeLabel = "復習ドリル";
    } else if (kind === "weak") {
      requestedCount = 10;
      problems = selectDistinctKanjiProblems(
        core.repo.findWeakProblems(requestedCount * 4),
        requestedCount
      );
      modeLabel = "よく間違える字";
    } else if (kind === "new") {
      selectedGrades = options?.grades ?? settings.targetGrades;
      requestedCount = options?.count ?? 5;
      problems = selectDistinctKanjiProblems(
        core.repo.findNewProblems(selectedGrades, Math.max(requestedCount * 4, 20)),
        requestedCount
      );
      modeLabel = "新出漢字";
    } else if (kind === "char" && options?.char) {
      targetChar = options.char;
      requestedCount = options.count ?? 5;
      problems = core.repo.findProblemsByChar(options.char, requestedCount);
      modeLabel = `「${options.char}」の練習`;
    } else {
      selectedGrades = options?.grades ?? settings.targetGrades;
      requestedCount = options?.count ?? 10;
      problems = selectDistinctKanjiProblems(
        core.repo.getRandomProblems(selectedGrades, Math.max(requestedCount * 4, 40)),
        requestedCount
      );
      modeLabel = "力だめし";
    }

    if (problems.length === 0) return false;

    const effectiveCount =
      kind === "due" || kind === "char"
        ? Math.min(requestedCount, problems.length)
        : requestedCount;

    setActiveSession((prev) => ({
      id: (prev?.id ?? 0) + 1,
      kind,
      modeLabel,
      requestedCount: effectiveCount,
      problems,
      targetChar,
      selectedGrades,
    }));
    setView("study");
    return true;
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
    setInspectedKanji(null);
    setSnapshotAt(Date.now());
    setView(tab);
  };

  const handleInspectKanji = (char: string, grade: number) => {
    setInspectedKanji({ char, gradeGroup: gradeToGroupKey(grade) });
    setSnapshotAt(Date.now());
    setView("kanji");
  };

  const handleOpenGrade = (grade: number) => {
    setInspectedKanji({ char: null, gradeGroup: gradeToGroupKey(grade) });
    setSnapshotAt(Date.now());
    setView("kanji");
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
  const allGradeProgress = core.repo.getGradeProgress(ALL_GRADES);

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
        recordSrs={activeSession.kind !== "random"}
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
        onContinueDrill={() => {
          const started = launchSession(activeSession?.kind ?? "daily", {
            count: lastSummary.requestedCount,
            char: activeSession?.targetChar,
            grades: activeSession?.selectedGrades,
          });
          if (!started) {
            handleReturnHome();
          }
        }}
      />
    );
  }

  if (view === "retention") {
    const retentionRows = core.repo.listRetentionRows();
    return (
      <RetentionPage
        now={snapshotAt}
        rows={retentionRows}
        dueCount={summary.dueCardsCount}
        learnedCount={summary.learnedCardsCount}
        onSelectTab={handleSelectTab}
        onStartDueReview={() => {
          launchSession("due", { count: 20 });
        }}
        onInspectKanji={handleInspectKanji}
      />
    );
  }

  if (view === "kanji") {
    const defaultGradeGroup = gradeToGroupKey(settings.targetGrades[0] ?? 4);
    const kanjiKey = inspectedKanji
      ? `${inspectedKanji.gradeGroup}-${inspectedKanji.char ?? "all"}`
      : `default-${defaultGradeGroup}`;
    return (
      <KanjiIndexPage
        key={kanjiKey}
        now={snapshotAt}
        dueCount={summary.dueCardsCount}
        learnedCount={summary.learnedCardsCount}
        initialGradeGroup={inspectedKanji?.gradeGroup ?? defaultGradeGroup}
        initialChar={inspectedKanji?.char ?? null}
        loadCatalog={loadCatalog}
        onSelectTab={handleSelectTab}
        onPracticeChar={(char) => {
          launchSession("char", { char, count: 5 });
        }}
      />
    );
  }

  if (view === "stats") {
    const gradeStats = core.repo.getGradeStudyStats(ALL_GRADES);
    const recentTestSessions = core.repo.listRecentTestSessions(10);
    return (
      <StatsPage
        now={snapshotAt}
        dueCount={summary.dueCardsCount}
        learnedCount={summary.learnedCardsCount}
        gradeStats={gradeStats}
        recentTestSessions={recentTestSessions}
        onSelectTab={handleSelectTab}
        onOpenGrade={handleOpenGrade}
      />
    );
  }

  if (view === "settings") {
    return (
      <SettingsPage
        now={snapshotAt}
        settings={settings}
        dueCount={summary.dueCardsCount}
        learnedCount={summary.learnedCardsCount}
        allGradeProgress={allGradeProgress}
        onSelectTab={handleSelectTab}
        onUpdateSettings={handleUpdateSettings}
        onExportBackup={() => core.repo.exportBackup()}
        onImportBackup={handleImportBackup}
        onResetHistory={handleResetHistory}
      />
    );
  }

  const drillPlan = getDailyPlan(drillLoad, snapshotAt);
  const weakCount = core.repo.countWeakKanji();
  const targetGradeRows = allGradeProgress.filter((gp) =>
    settings.targetGrades.includes(gp.grade)
  );
  const targetLearnedCount = targetGradeRows.reduce(
    (sum, gp) => sum + gp.learned,
    0
  );
  const targetTotalCount = targetGradeRows.reduce((sum, gp) => sum + gp.total, 0);

  return (
    <HomePage
      now={snapshotAt}
      summary={summary}
      continuity={continuity}
      allGradeProgress={allGradeProgress}
      targetGrades={settings.targetGrades}
      targetLearnedCount={targetLearnedCount}
      targetTotalCount={targetTotalCount}
      weakCount={weakCount}
      drillLoad={drillLoad}
      drillPlan={drillPlan}
      onChangeLoad={setDrillLoad}
      onSelectTab={handleSelectTab}
      onStartDailyDrill={() => launchSession("daily")}
      onStartWeakDrill={() => launchSession("weak")}
      onStartNewDrill={(grades, count) => launchSession("new", { grades, count })}
      onStartRandomDrill={(grades, count) =>
        launchSession("random", { grades, count })
      }
      onOpenFilterSettings={() => handleSelectTab("settings")}
    />
  );
}
