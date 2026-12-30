import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { IconCheck, IconSearch } from "../components/Icons";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { formatRelativeDue } from "../core/format";
import {
  classifyCatalogStatus,
  formatAccuracy,
  formatReadings,
} from "../core/retention";
import type { CatalogStatus } from "../core/retention";
import {
  formatScopeLevelFullLabel,
  formatScopeLevelLabel,
  getAllScopeLevels,
  getScopeSectionGroup,
} from "../core/scope";
import type { GradeProgress, KanjiCatalogItem, ScopeMode } from "../core/types";
import styles from "./KanjiIndexPage.module.css";

interface KanjiGridTileProps {
  char: string;
  status: CatalogStatus;
  isSelected: boolean;
  onSelect: (char: string) => void;
}

const KanjiGridTile = memo(function KanjiGridTile({
  char,
  status,
  isSelected,
  onSelect,
}: KanjiGridTileProps) {
  return (
    <button
      type="button"
      className={`${styles.gridTile} ${isSelected ? styles.gridTileSelected : ""}`}
      onClick={() => onSelect(char)}
    >
      <span
        className={`${styles.tileChar} ${status === "new" ? styles.tileCharNew : ""}`}
      >
        {char}
      </span>
      {status !== "new" && (
        <span
          className={`${styles.statusDot} ${
            status === "mastered"
              ? styles.dotMastered
              : status === "weak"
                ? styles.dotWeak
                : styles.dotLearning
          }`}
        />
      )}
    </button>
  );
});

export type SelectedLevel = number | "all";

interface KanjiIndexPageProps {
  now: number;
  scopeMode: ScopeMode;
  dueCount: number;
  learnedCount: number;
  allGradeProgress: GradeProgress[];
  initialLevel?: SelectedLevel;
  initialChar?: string | null;
  loadCatalog: (levels: number[], mode: ScopeMode) => KanjiCatalogItem[];
  onSelectTab: (tab: NavTab) => void;
  onPracticeChar: (char: string) => void;
  onChangeLevel?: (level: SelectedLevel) => void;
}

const TILE_MIN_WIDTH = 74;
const TILE_HEIGHT = 74;
const GRID_GAP = 10;
const ROW_HEIGHT = TILE_HEIGHT + GRID_GAP;
const GRID_PADDING = 18;
const OVERSCAN_ROWS = 3;

type StatusFilter = "all" | CatalogStatus;

const STATUS_FILTERS: Array<{ key: StatusFilter; label: string }> = [
  { key: "all", label: "すべて" },
  { key: "weak", label: "苦手" },
  { key: "learning", label: "学習中" },
  { key: "mastered", label: "定着済み" },
  { key: "new", label: "未学習" },
];

function statusLabel(status: CatalogStatus): string {
  switch (status) {
    case "mastered":
      return "定着済み";
    case "weak":
      return "苦手";
    case "learning":
      return "学習中";
    case "new":
      return "未学習";
  }
}

function levelsForSelection(selected: SelectedLevel, mode: ScopeMode): number[] {
  return selected === "all" ? getAllScopeLevels(mode) : [selected];
}

function cacheKeyFor(selected: SelectedLevel): string {
  return selected === "all" ? "all" : String(selected);
}

export function KanjiIndexPage({
  now,
  scopeMode,
  dueCount,
  learnedCount,
  allGradeProgress,
  initialLevel,
  initialChar = null,
  loadCatalog,
  onSelectTab,
  onPracticeChar,
  onChangeLevel,
}: KanjiIndexPageProps) {
  const defaultLevel: SelectedLevel =
    initialLevel ?? (scopeMode === "kanken" ? 40 : 4);
  const [selectedLevel, setSelectedLevel] = useState<SelectedLevel>(defaultLevel);
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedChar, setSelectedChar] = useState<string | null>(initialChar);

  const [cacheState, setCacheState] = useState<{
    loadCatalog: (levels: number[], mode: ScopeMode) => KanjiCatalogItem[];
    scopeMode: ScopeMode;
    now: number;
    entries: Partial<Record<string, KanjiCatalogItem[]>>;
  }>(() => ({
    loadCatalog,
    scopeMode,
    now,
    entries: {
      [cacheKeyFor(defaultLevel)]: loadCatalog(
        levelsForSelection(defaultLevel, scopeMode),
        scopeMode
      ),
    },
  }));

  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const gridCardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const didAutoScrollRef = useRef(false);
  const [viewport, setViewport] = useState({ width: 640, height: 520 });
  const [scrollTop, setScrollTop] = useState(0);

  const resetScroll = useCallback(() => {
    if (gridCardRef.current) {
      gridCardRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, []);

  const handleSelectChar = useCallback((char: string) => {
    setSelectedChar(char);
  }, []);

  const isCacheValid =
    cacheState.loadCatalog === loadCatalog &&
    cacheState.scopeMode === scopeMode &&
    cacheState.now === now;

  const handleSelectLevel = useCallback(
    (nextLevel: SelectedLevel) => {
      setSelectedLevel(nextLevel);
      setSelectedChar(null);
      setMenuOpen(false);
      resetScroll();
      onChangeLevel?.(nextLevel);
      const key = cacheKeyFor(nextLevel);
      if (isCacheValid && cacheState.entries[key]) {
        return;
      }
      const loaded = loadCatalog(levelsForSelection(nextLevel, scopeMode), scopeMode);
      setCacheState((prev) => {
        const sameKey =
          prev.loadCatalog === loadCatalog &&
          prev.scopeMode === scopeMode &&
          prev.now === now;
        const base = sameKey ? prev.entries : {};
        return {
          loadCatalog,
          scopeMode,
          now,
          entries: {
            ...base,
            [key]: loaded,
          },
        };
      });
    },
    [
      isCacheValid,
      cacheState.entries,
      loadCatalog,
      scopeMode,
      now,
      resetScroll,
      onChangeLevel,
    ]
  );

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const handleGridScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = gridCardRef.current;
      if (el) setScrollTop(el.scrollTop);
    });
  }, []);

  useEffect(() => {
    const el = gridCardRef.current;
    if (!el) return;

    const measure = () => {
      const innerWidth = Math.max(
        TILE_MIN_WIDTH,
        el.clientWidth - GRID_PADDING * 2
      );
      const height = Math.max(ROW_HEIGHT * 2, el.clientHeight);
      setViewport((prev) =>
        prev.width === innerWidth && prev.height === height
          ? prev
          : { width: innerWidth, height }
      );
    };

    let ro: ResizeObserver | null = null;
    let initRaf: number | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    } else {
      initRaf = requestAnimationFrame(measure);
    }

    return () => {
      ro?.disconnect();
      if (initRaf !== null) cancelAnimationFrame(initRaf);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const currentLevels = useMemo(
    () => levelsForSelection(selectedLevel, scopeMode),
    [selectedLevel, scopeMode]
  );

  const catalog = useMemo(() => {
    const key = cacheKeyFor(selectedLevel);
    if (isCacheValid) {
      const cached = cacheState.entries[key];
      if (cached) return cached;
    }
    return loadCatalog(currentLevels, scopeMode);
  }, [isCacheValid, cacheState.entries, selectedLevel, loadCatalog, currentLevels, scopeMode]);

  const enrichedCatalog = useMemo(
    () =>
      catalog.map((item) => ({
        item,
        status: classifyCatalogStatus(
          item.card,
          item.totalReviews,
          item.passedCount
        ),
      })),
    [catalog]
  );

  const filtered = useMemo(() => {
    const trimmed = deferredQuery.trim();
    return enrichedCatalog.filter(({ item, status }) => {
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (!trimmed) return true;
      return (
        item.char.includes(trimmed) ||
        item.onYomi.some((y) => y.includes(trimmed)) ||
        item.kunYomi.some((y) => y.includes(trimmed)) ||
        item.sampleWords.some((w) => w.includes(trimmed))
      );
    });
  }, [enrichedCatalog, statusFilter, deferredQuery]);

  const detailEntry = useMemo(() => {
    if (selectedChar) {
      const exact = filtered.find((entry) => entry.item.char === selectedChar);
      if (exact) return exact;
      const inCatalog = enrichedCatalog.find(
        (entry) => entry.item.char === selectedChar
      );
      if (inCatalog) return inCatalog;
    }
    return filtered[0] ?? enrichedCatalog[0] ?? null;
  }, [selectedChar, filtered, enrichedCatalog]);

  const detail = detailEntry?.item ?? null;
  const detailStatus: CatalogStatus = detailEntry?.status ?? "new";

  const cols = Math.max(
    1,
    Math.floor((viewport.width + GRID_GAP) / (TILE_MIN_WIDTH + GRID_GAP))
  );
  const totalRows = Math.ceil(filtered.length / cols);
  const totalHeight = totalRows > 0 ? totalRows * ROW_HEIGHT - GRID_GAP : 0;
  const maxScrollTop = Math.max(0, totalHeight - viewport.height);
  const effectiveScrollTop = Math.min(scrollTop, maxScrollTop);
  const startRow = Math.max(
    0,
    Math.floor(effectiveScrollTop / ROW_HEIGHT) - OVERSCAN_ROWS
  );
  const endRow = Math.min(
    totalRows,
    Math.ceil((effectiveScrollTop + viewport.height) / ROW_HEIGHT) + OVERSCAN_ROWS
  );
  const visibleItems = useMemo(
    () => filtered.slice(startRow * cols, endRow * cols),
    [filtered, startRow, endRow, cols]
  );

  useEffect(() => {
    if (!initialChar || didAutoScrollRef.current) return;
    const el = gridCardRef.current;
    if (!el) return;
    const idx = filtered.findIndex((entry) => entry.item.char === initialChar);
    if (idx < 0) return;
    didAutoScrollRef.current = true;
    el.scrollTop = Math.max(0, Math.floor(idx / cols) * ROW_HEIGHT - ROW_HEIGHT);
  }, [initialChar, cols, filtered]);

  const totalAllKanji = allGradeProgress.reduce((sum, gp) => sum + gp.total, 0);
  const totalAllLearned = allGradeProgress.reduce((sum, gp) => sum + gp.learned, 0);

  const selectedLabel =
    selectedLevel === "all"
      ? "すべて"
      : formatScopeLevelFullLabel(selectedLevel, scopeMode);
  const selectedTotal =
    selectedLevel === "all" ? totalAllKanji : catalog.length;

  const elementaryRows = allGradeProgress.filter(
    (gp) => getScopeSectionGroup(gp.grade, scopeMode) === "elementary"
  );
  const secondaryRows = allGradeProgress.filter(
    (gp) => getScopeSectionGroup(gp.grade, scopeMode) === "secondary"
  );

  const detailDue =
    detail?.card == null
      ? "未学習"
      : detail.card.due <= now
        ? "今すぐ"
        : formatRelativeDue(detail.card.due, now);

  const renderMenuItem = (gp: GradeProgress) => {
    const active = selectedLevel === gp.grade;
    const pct = gp.total > 0 ? Math.round((gp.learned / gp.total) * 100) : 0;
    return (
      <button
        key={gp.grade}
        type="button"
        role="option"
        aria-selected={active}
        className={`${styles.menuItem} ${active ? styles.menuItemActive : ""}`}
        onClick={() => handleSelectLevel(gp.grade)}
      >
        <span className={styles.menuItemLeft}>
          <span className={styles.menuCheck} aria-hidden="true">
            {active && <IconCheck size={14} />}
          </span>
          <span>{formatScopeLevelFullLabel(gp.grade, scopeMode)}</span>
        </span>
        <span className={styles.menuItemRight}>
          <span className={styles.menuProgressTrack} aria-hidden="true">
            <span
              className={styles.menuProgressFill}
              style={{ width: `${pct}%` }}
            />
          </span>
          <span className={styles.menuItemCount}>
            {gp.learned}/{gp.total}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab="kanji"
        dueCount={dueCount}
        learnedCount={learnedCount}
        now={now}
        onSelectTab={onSelectTab}
      />

      <main className={styles.stage}>
        {/* 左：一覧エリア */}
        <div className={styles.listPane}>
          <div className={styles.topRow}>
            <div ref={menuWrapRef} className={styles.popupWrap}>
              <button
                type="button"
                className={styles.popupTrigger}
                aria-haspopup="listbox"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <span>{selectedLabel}</span>
                <span className={styles.popupCount}>
                  {selectedTotal.toLocaleString()}字
                </span>
                <span
                  className={`${styles.popupCaret} ${
                    menuOpen ? styles.popupCaretOpen : ""
                  }`}
                  aria-hidden="true"
                >
                  ▾
                </span>
              </button>

              {menuOpen && (
                <div
                  className={styles.popupMenu}
                  role="listbox"
                  aria-label={scopeMode === "kanken" ? "漢検級の選択" : "学年の選択"}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedLevel === "all"}
                    className={`${styles.menuItem} ${
                      selectedLevel === "all" ? styles.menuItemActive : ""
                    }`}
                    onClick={() => handleSelectLevel("all")}
                  >
                    <span className={styles.menuItemLeft}>
                      <span className={styles.menuCheck} aria-hidden="true">
                        {selectedLevel === "all" && <IconCheck size={14} />}
                      </span>
                      <span>すべて（全常用漢字）</span>
                    </span>
                    <span className={styles.menuItemCount}>
                      {totalAllLearned}/{totalAllKanji.toLocaleString()}
                    </span>
                  </button>

                  <div className={styles.menuDivider} />
                  <div className={styles.menuSectionLabel}>
                    {scopeMode === "kanken" ? "小学範囲" : "小学校"}
                  </div>
                  {elementaryRows.map(renderMenuItem)}

                  <div className={styles.menuDivider} />
                  <div className={styles.menuSectionLabel}>
                    {scopeMode === "kanken" ? "中学・高校範囲" : "中学校以降"}
                  </div>
                  {secondaryRows.map(renderMenuItem)}
                </div>
              )}
            </div>

            <label className={styles.searchBox}>
              <IconSearch size={15} className={styles.searchIcon} />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  resetScroll();
                }}
                placeholder="漢字・読みで検索"
                className={styles.searchInput}
              />
            </label>
          </div>

          <div className={styles.filterRow}>
            <div className={styles.filterPills}>
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`${styles.filterPill} ${
                    statusFilter === f.key ? styles.filterPillActive : ""
                  }`}
                  onClick={() => {
                    setStatusFilter(f.key);
                    resetScroll();
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className={styles.countText}>
              {filtered.length} / {catalog.length}字
            </span>
          </div>

          <div
            ref={gridCardRef}
            className={styles.gridCard}
            onScroll={handleGridScroll}
          >
            {filtered.length === 0 ? (
              <div className={styles.emptyState}>条件に一致する漢字がありません。</div>
            ) : (
              <div
                className={styles.virtualSpacer}
                style={{ height: totalHeight }}
              >
                <div
                  className={styles.kanjiGrid}
                  style={{
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    transform: `translateY(${startRow * ROW_HEIGHT}px)`,
                  }}
                >
                  {visibleItems.map(({ item, status }) => (
                    <KanjiGridTile
                      key={item.char}
                      char={item.char}
                      status={status}
                      isSelected={detail?.char === item.char}
                      onSelect={handleSelectChar}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 右：詳細インスペクタ */}
        <aside className={styles.inspector} aria-label="選択中の漢字詳細">
          {detail ? (
            <>
              <div className={styles.inspectorTop}>
                <div className={styles.inspectorHeader}>
                  <span
                    className={`${styles.statusBadge} ${
                      detailStatus === "weak"
                        ? styles.badgeWeak
                        : detailStatus === "mastered"
                          ? styles.badgeMastered
                          : styles.badgeDefault
                    }`}
                  >
                    {statusLabel(detailStatus)}
                  </span>
                  <span className={styles.strokeMeta}>
                    {formatScopeLevelLabel(
                      scopeMode === "kanken" ? detail.kankenLevel : detail.grade,
                      scopeMode
                    )}{" "}
                    ・ {detail.strokeCount}画
                  </span>
                </div>

                <div className={styles.specimenWrap}>
                  <div className={styles.specimenTile}>
                    <span>{detail.char}</span>
                  </div>
                </div>

                <div className={styles.metaGroup}>
                  <div className={styles.metaBlock}>
                    <div className={styles.metaLabel}>読み</div>
                    <div className={styles.readingValue}>
                      {formatReadings(detail.onYomi, detail.kunYomi)}
                    </div>
                  </div>

                  <div className={styles.metaBlock}>
                    <div className={styles.metaLabel}>主な熟語</div>
                    <div className={styles.wordChips}>
                      {detail.sampleWords.length > 0 ? (
                        detail.sampleWords.map((w) => (
                          <span key={w} className={styles.wordChip}>
                            {w}
                          </span>
                        ))
                      ) : (
                        <span className={styles.mutedText}>収録問題なし</span>
                      )}
                    </div>
                  </div>

                  <div className={styles.statsSplit}>
                    <div>
                      <div className={styles.metaLabel}>正答率</div>
                      <div className={styles.statNumber}>
                        {formatAccuracy(detail.passedCount, detail.totalReviews)}
                      </div>
                    </div>
                    <div>
                      <div className={styles.metaLabel}>次の復習</div>
                      <div
                        className={`${styles.statText} ${
                          detailDue === "今すぐ" ? styles.statUrgent : ""
                        }`}
                      >
                        {detailDue}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className={styles.practiceButton}
                disabled={detail.problemCount === 0}
                onClick={() => onPracticeChar(detail.char)}
              >
                {detail.problemCount > 0 ? "この字を練習する" : "収録問題がありません"}
              </button>
            </>
          ) : (
            <div className={styles.emptyState}>漢字を選択してください</div>
          )}
        </aside>
      </main>
    </div>
  );
}
