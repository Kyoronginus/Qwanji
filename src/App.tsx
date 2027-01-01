import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Database } from "sql.js";
import { BootScreen } from "./components/BootScreen";
import type { NavTab } from "./components/Sidebar";
import { StudyTransitionOverlay } from "./components/StudyTransitionOverlay";
import type {
  StudyTransitionDirection,
  StudyTransitionVariant,
} from "./components/StudyTransitionOverlay";
import { ALL_LEVELS } from "./core/scope";
import {
  planDailyDrill,
  selectDistinctKanjiProblems,
  sliceDailyDrillPlan,
} from "./core/session";
import { buildContinuitySummary } from "./core/stamps";
import type {
  AppSettings,
  DrillLoad,
  KanjiCatalogItem,
  KanjiMeta,
  KanjiStrokes,
  Problem,
  SessionSummary,
} from "./core/types";
import { HomePage } from "./pages/HomePage";
import { KanjiIndexPage } from "./pages/KanjiIndexPage";
import type { SelectedLevel } from "./pages/KanjiIndexPage";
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
  scheduleSaveDb,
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

const MASTER_VERSION = "joyo-v5";
const STAMP_LOOKBACK_DAYS = 90;
const LAST_FLY_DATE_KEY = "qwanji_last_fly_date";
const SNAPSHOT_STALE_MS = 60_000;
const EMPTY_LEVELS: number[] = [];
const ALL_LEVELS_ARRAY: number[] = [...ALL_LEVELS];

function getLocalDateKey(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function pickTransitionVariant(nowMs: number): StudyTransitionVariant {
  const today = getLocalDateKey(nowMs);
  try {
    if (localStorage.getItem(LAST_FLY_DATE_KEY) !== today) {
      localStorage.setItem(LAST_FLY_DATE_KEY, today);
      return "fly";
    }
  } catch {
    return "fast";
  }
  return "fast";
}

function getNowMs(): number {
  return Date.now();
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    level: number | "all";
  } | null>(null);
  const [rememberedKanjiLevel, setRememberedKanjiLevel] =
    useState<SelectedLevel | null>(null);
  const [snapshotAt, setSnapshotAt] = useState(() => Date.now());
  const [dataVersion, setDataVersion] = useState(0);
  const [mlKitReady, setMlKitReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bootMessage, setBootMessage] = useState<string | null>(null);
  const [bootScreenVisible, setBootScreenVisible] = useState(true);
  const [transition, setTransition] = useState<{
    id: number;
    variant: StudyTransitionVariant;
    direction: StudyTransitionDirection;
  } | null>(null);
  const pendingCommitRef = useRef<(() => void) | null>(null);
  const transitionSeqRef = useRef(0);
  const catalogCacheRef = useRef<{
    version: number;
    entries: Map<string, KanjiCatalogItem[]>;
  }>({ version: -1, entries: new Map() });

  const handleTransitionMidpoint = useCallback(() => {
    pendingCommitRef.current?.();
    pendingCommitRef.current = null;
  }, []);

  const handleTransitionComplete = useCallback((completedId: number) => {
    setTransition((prev) => (prev?.id === completedId ? null : prev));
  }, []);

  const handleBootDone = useCallback(() => {
    setBootScreenVisible(false);
  }, []);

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
        if (!cancelled) setBootMessage("問題データを準備中...");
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
    (levels: number[]) => {
      if (!core) return [];
      if (catalogCacheRef.current.version !== dataVersion) {
        catalogCacheRef.current = { version: dataVersion, entries: new Map() };
      }
      const cacheKey =
        levels.length === ALL_LEVELS_ARRAY.length ? "all" : levels.join(",");
      const cached = catalogCacheRef.current.entries.get(cacheKey);
      if (cached) return cached;
      const loaded = core.repo.listKanjiCatalog(levels);
      catalogCacheRef.current.entries.set(cacheKey, loaded);
      return loaded;
    },
    [core, dataVersion]
  );

  const loadStampLogs = useCallback(
    (sinceMs: number) => (core ? core.repo.listStampLogs(sinceMs) : []),
    [core]
  );

  const activeTargetLevels = settings?.targetGrades ?? EMPTY_LEVELS;
  const backlogOrder = settings?.backlogOrder;
  const newKanjiOrder = settings?.newKanjiOrder;
  const excludeRareVocab = settings?.excludeRareVocab;
  const dailyGoal = settings?.dailyGoal;

  const dailyPlanPool = useMemo(() => {
    if (!core || !settings || view !== "home") return null;
    const maxCount = 20;
    const poolSize = Math.max(maxCount * 4, 40);
    const vocabOpts = { excludeRareVocab: settings.excludeRareVocab };
    const newProblemOpts = {
      excludeRareVocab: settings.excludeRareVocab,
      order: settings.newKanjiOrder,
    };
    return planDailyDrill({
      dueProblems: core.repo.findDueProblems(
        snapshotAt,
        poolSize,
        settings.backlogOrder,
        activeTargetLevels,
        vocabOpts
      ),
      newProblems: core.repo.findNewProblems(
        activeTargetLevels,
        poolSize,
        newProblemOpts
      ),
      targetCount: maxCount,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    core,
    view,
    snapshotAt,
    dataVersion,
    activeTargetLevels,
    backlogOrder,
    newKanjiOrder,
    excludeRareVocab,
  ]);

  const homeDailyPlan = useMemo(
    () =>
      dailyPlanPool
        ? sliceDailyDrillPlan(dailyPlanPool, drillLoad)
        : { problems: [], reviewCount: 0, newCount: 0, estimatedMinutes: 1 },
    [dailyPlanPool, drillLoad]
  );

  const summary = useMemo(() => {
    if (!core || !settings) return null;
    return core.repo.getDashboardSummary(snapshotAt, activeTargetLevels);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, snapshotAt, activeTargetLevels, dataVersion]);

  const stampLogs = useMemo(() => {
    if (!core) return [];
    return core.repo.listStampLogs(snapshotAt - STAMP_LOOKBACK_DAYS * 86_400_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, snapshotAt, dataVersion]);

  const continuity = useMemo(() => {
    if (dailyGoal === undefined) return null;
    return buildContinuitySummary(stampLogs, snapshotAt, dailyGoal);
  }, [stampLogs, snapshotAt, dailyGoal]);

  const allGradeProgress = useMemo(() => {
    if (!core) return [];
    return core.repo.getGradeProgress(ALL_LEVELS_ARRAY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, dataVersion]);

  const retentionRows = useMemo(() => {
    if (!core || view !== "retention") return [];
    return core.repo.listRetentionRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, view, dataVersion]);

  const gradeStats = useMemo(() => {
    if (!core || view !== "stats") return [];
    return core.repo.getGradeStudyStats(ALL_LEVELS_ARRAY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, view, dataVersion]);

  const recentTestSessions = useMemo(() => {
    if (!core || view !== "stats") return [];
    return core.repo.listRecentTestSessions(10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, view, dataVersion]);

  const weakCount = useMemo(() => {
    if (!core || view !== "home") return 0;
    return core.repo.countWeakKanji(activeTargetLevels);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, view, activeTargetLevels, dataVersion]);

  const { targetLearnedCount, targetTotalCount } = useMemo(() => {
    const targetSet = new Set(activeTargetLevels);
    let learned = 0;
    let total = 0;
    for (const gp of allGradeProgress) {
      if (targetSet.has(gp.grade)) {
        learned += gp.learned;
        total += gp.total;
      }
    }
    return { targetLearnedCount: learned, targetTotalCount: total };
  }, [allGradeProgress, activeTargetLevels]);

  if (error) {
    return (
      <main style={{ padding: "24px", color: "var(--color-danger)" }}>
        初期化エラー: {error}
      </main>
    );
  }
  if (!core || !settings || !summary || !continuity) {
    return (
      <>
        {null}
        {null}
        {bootScreenVisible && (
          <BootScreen
            ready={false}
            message={bootMessage}
            onDone={handleBootDone}
          />
        )}
      </>
    );
  }

  const vocabOpts = { excludeRareVocab: settings.excludeRareVocab };
  const newProblemOpts = {
    excludeRareVocab: settings.excludeRareVocab,
    order: settings.newKanjiOrder,
  };

  const getDailyPlan = (targetCount: number, now: number) => {
    const poolSize = Math.max(targetCount * 4, 40);
    return planDailyDrill({
      dueProblems: core.repo.findDueProblems(
        now,
        poolSize,
        settings.backlogOrder,
        activeTargetLevels,
        vocabOpts
      ),
      newProblems: core.repo.findNewProblems(
        activeTargetLevels,
        poolSize,
        newProblemOpts
      ),
      targetCount,
    });
  };

  const launchSession = (
    kind: SessionKind,
    options?: {
      count?: number;
      char?: string;
      grades?: number[];
      preselectedProblems?: Problem[];
    }
  ) => {
    if (transition) return false;
    const now = getNowMs();
    let problems: Problem[] = [];
    let modeLabel = "今日の学習";
    let requestedCount = options?.count ?? drillLoad;
    let targetChar: string | undefined;
    let selectedGrades: number[] | undefined;

    if (kind === "daily") {
      problems =
        options?.preselectedProblems && options.preselectedProblems.length > 0
          ? options.preselectedProblems
          : getDailyPlan(requestedCount, now).problems;
      modeLabel = "今日の学習";
    } else if (kind === "due") {
      requestedCount = options?.count ?? 20;
      problems = selectDistinctKanjiProblems(
        core.repo.findDueProblems(
          now,
          Math.max(requestedCount * 4, 40),
          settings.backlogOrder,
          activeTargetLevels,
          vocabOpts
        ),
        requestedCount
      );
      modeLabel = "復習ドリル";
    } else if (kind === "weak") {
      requestedCount = options?.count ?? 10;
      problems = selectDistinctKanjiProblems(
        core.repo.findWeakProblems(
          Math.max(requestedCount * 4, 40),
          activeTargetLevels,
          vocabOpts
        ),
        requestedCount
      );
      modeLabel = "よく間違える字";
    } else if (kind === "new") {
      selectedGrades = options?.grades ?? activeTargetLevels;
      requestedCount = options?.count ?? 5;
      problems = selectDistinctKanjiProblems(
        core.repo.findNewProblems(
          selectedGrades,
          Math.max(requestedCount * 4, 20),
          newProblemOpts
        ),
        requestedCount
      );
      modeLabel = "新出漢字";
    } else if (kind === "char" && options?.char) {
      targetChar = options.char;
      requestedCount = options.count ?? 5;
      problems = core.repo.findProblemsByChar(
        options.char,
        requestedCount,
        vocabOpts
      );
      modeLabel = `「${options.char}」の練習`;
    } else {
      selectedGrades = options?.grades ?? activeTargetLevels;
      requestedCount = options?.count ?? 10;
      problems = selectDistinctKanjiProblems(
        core.repo.getRandomProblems(
          selectedGrades,
          Math.max(requestedCount * 4, 40),
          vocabOpts
        ),
        requestedCount
      );
      modeLabel = "力だめし";
    }

    if (problems.length === 0) return false;

    const effectiveCount =
      kind === "due" || kind === "char"
        ? Math.min(requestedCount, problems.length)
        : requestedCount;

    const commit = () => {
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
    };

    if (prefersReducedMotion()) {
      commit();
      return true;
    }

    pendingCommitRef.current = commit;
    const nextTransitionId = ++transitionSeqRef.current;
    setTransition({
      id: nextTransitionId,
      variant: pickTransitionVariant(now),
      direction: "forward",
    });
    return true;
  };

  const refreshSnapshotIfStale = () => {
    const now = getNowMs();
    if (now - snapshotAt > SNAPSHOT_STALE_MS) {
      setSnapshotAt(now);
    }
  };

  const handleReturnHome = () => {
    setDataVersion((v) => v + 1);
    setSnapshotAt(getNowMs());
    setView("home");
  };

  const handleExitStudy = () => {
    if (transition?.direction === "reverse") return;
    const commit = () => {
      setDataVersion((v) => v + 1);
      setSnapshotAt(getNowMs());
      setView("home");
    };
    if (prefersReducedMotion()) {
      commit();
      return;
    }
    pendingCommitRef.current = commit;
    const nextTransitionId = ++transitionSeqRef.current;
    setTransition({
      id: nextTransitionId,
      variant: "fast",
      direction: "reverse",
    });
  };

  const handleSessionComplete = (summary: SessionSummary) => {
    setLastSummary(summary);
    setDataVersion((v) => v + 1);
    setSnapshotAt(Date.now());
    setView("result");
  };

  const handleSelectTab = (tab: NavTab) => {
    setInspectedKanji(null);
    refreshSnapshotIfStale();
    setView(tab);
  };

  const handleInspectKanji = (char: string, level: number) => {
    setRememberedKanjiLevel(level);
    setInspectedKanji({ char, level });
    refreshSnapshotIfStale();
    setView("kanji");
  };

  const handleOpenGrade = (level: number) => {
    setRememberedKanjiLevel(level);
    setInspectedKanji({ char: null, level });
    refreshSnapshotIfStale();
    setView("kanji");
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    core.repo.saveSettings(next);
    setSettings(next);
    scheduleSaveDb(core.db);
  };

  const handleImportBackup = async (payload: BackupPayload) => {
    const res = core.repo.importBackup(payload);
    await saveDbBytes(core.db);
    setSettings(core.repo.loadSettings());
    setDataVersion((v) => v + 1);
    setSnapshotAt(Date.now());
    return res;
  };

  const handleResetHistory = async () => {
    core.repo.resetLearningHistory();
    await saveDbBytes(core.db);
    setDataVersion((v) => v + 1);
    setSnapshotAt(Date.now());
  };

  let pageContent: ReactNode;

  if (view === "study" && activeSession) {
    pageContent = (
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
        onBackHome={handleExitStudy}
        onSessionComplete={handleSessionComplete}
      />
    );
  } else if (view === "result" && lastSummary) {
    pageContent = (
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
  } else if (view === "retention") {
    pageContent = (
      <RetentionPage
        now={snapshotAt}
        rows={retentionRows}
        targetLevels={activeTargetLevels}
        dueCount={summary.dueCardsCount}
        learnedCount={summary.learnedCardsCount}
        onSelectTab={handleSelectTab}
        onStartDueReview={() => {
          launchSession("due", { count: 20 });
        }}
        onInspectKanji={handleInspectKanji}
      />
    );
  } else if (view === "kanji") {
    const fallbackLevel: SelectedLevel = activeTargetLevels[0] ?? 70;
    const initialLevel: SelectedLevel =
      inspectedKanji?.level ?? rememberedKanjiLevel ?? fallbackLevel;
    const kanjiKey = inspectedKanji
      ? `inspect-${inspectedKanji.level}-${inspectedKanji.char ?? "all"}`
      : "browse";
    pageContent = (
      <KanjiIndexPage
        key={kanjiKey}
        now={snapshotAt}
        dueCount={summary.dueCardsCount}
        learnedCount={summary.learnedCardsCount}
        allGradeProgress={allGradeProgress}
        initialLevel={initialLevel}
        initialChar={inspectedKanji?.char ?? null}
        loadCatalog={loadCatalog}
        onSelectTab={handleSelectTab}
        onPracticeChar={(char) => {
          launchSession("char", { char, count: 5 });
        }}
        onChangeLevel={(level) => {
          setInspectedKanji(null);
          setRememberedKanjiLevel(level);
        }}
      />
    );
  } else if (view === "stats") {
    pageContent = (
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
  } else if (view === "settings") {
    pageContent = (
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
  } else {
    const drillPlan = homeDailyPlan;

    pageContent = (
      <HomePage
        now={snapshotAt}
        summary={summary}
        continuity={continuity}
        allGradeProgress={allGradeProgress}
        targetGrades={activeTargetLevels}
        targetLearnedCount={targetLearnedCount}
        targetTotalCount={targetTotalCount}
        weakCount={weakCount}
        drillLoad={drillLoad}
        drillPlan={drillPlan}
        loadStampLogs={loadStampLogs}
        onChangeLoad={setDrillLoad}
        onSelectTab={handleSelectTab}
        onStartDailyDrill={() =>
          launchSession("daily", {
            count: drillLoad,
            preselectedProblems: homeDailyPlan.problems,
          })
        }
        onStartWeakDrill={(count) => launchSession("weak", { count })}
        onStartNewDrill={(grades, count) => launchSession("new", { grades, count })}
        onStartRandomDrill={(grades, count) =>
          launchSession("random", { grades, count })
        }
        onOpenFilterSettings={() => handleSelectTab("settings")}
      />
    );
  }

  return (
    <>
      {pageContent}
      {transition && (
        <StudyTransitionOverlay
          key={transition.id}
          variant={transition.variant}
          direction={transition.direction}
          onMidpoint={handleTransitionMidpoint}
          onComplete={() => handleTransitionComplete(transition.id)}
        />
      )}
      {bootScreenVisible && (
        <BootScreen
          ready
          message={bootMessage}
          onDone={handleBootDone}
        />
      )}
    </>
  );
}
