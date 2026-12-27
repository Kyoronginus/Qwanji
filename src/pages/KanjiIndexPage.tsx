import { useMemo, useState } from "react";
import { IconSearch } from "../components/Icons";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { formatGradeLabel, formatRelativeDue } from "../core/format";
import {
  classifyCatalogStatus,
  formatAccuracy,
  formatReadings,
} from "../core/retention";
import type { CatalogStatus } from "../core/retention";
import type { GradeProgress, KanjiCatalogItem } from "../core/types";
import styles from "./KanjiIndexPage.module.css";

interface KanjiIndexPageProps {
  now: number;
  dueCount: number;
  learnedCount: number;
  gradeProgress: GradeProgress[];
  initialGradeGroup?: GradeGroupKey;
  initialChar?: string | null;
  loadCatalog: (grades: number[]) => KanjiCatalogItem[];
  onSelectTab: (tab: NavTab) => void;
  onPracticeChar: (char: string) => void;
}

export type GradeGroupKey = "g1_3" | "g4" | "g5" | "g6" | "jh";

const GRADE_GROUPS: Array<{ key: GradeGroupKey; label: string; grades: number[] }> = [
  { key: "g4", label: "小4", grades: [4] },
  { key: "g5", label: "小5", grades: [5] },
  { key: "g6", label: "小6", grades: [6] },
  { key: "jh", label: "中学常用", grades: [8] },
  { key: "g1_3", label: "小1〜3", grades: [1, 2, 3] },
];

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

export function KanjiIndexPage({
  now,
  dueCount,
  learnedCount,
  gradeProgress,
  initialGradeGroup = "g4",
  initialChar = null,
  loadCatalog,
  onSelectTab,
  onPracticeChar,
}: KanjiIndexPageProps) {
  const [gradeGroup, setGradeGroup] = useState<GradeGroupKey>(initialGradeGroup);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedChar, setSelectedChar] = useState<string | null>(initialChar);

  const currentGrades = useMemo(() => {
    const found = GRADE_GROUPS.find((g) => g.key === gradeGroup);
    return found ? found.grades : [4];
  }, [gradeGroup]);

  const catalog = useMemo(
    () => loadCatalog(currentGrades),
    [loadCatalog, currentGrades]
  );

  const filtered = useMemo(() => {
    const trimmed = query.trim();
    return catalog.filter((item) => {
      const status = classifyCatalogStatus(
        item.card,
        item.totalReviews,
        item.passedCount
      );
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (!trimmed) return true;
      return (
        item.char.includes(trimmed) ||
        item.onYomi.some((y) => y.includes(trimmed)) ||
        item.kunYomi.some((y) => y.includes(trimmed)) ||
        item.sampleWords.some((w) => w.includes(trimmed))
      );
    });
  }, [catalog, statusFilter, query]);

  const detail = useMemo(() => {
    if (selectedChar) {
      const exact = filtered.find((item) => item.char === selectedChar);
      if (exact) return exact;
      const inCatalog = catalog.find((item) => item.char === selectedChar);
      if (inCatalog) return inCatalog;
    }
    return filtered[0] ?? catalog[0] ?? null;
  }, [selectedChar, filtered, catalog]);

  const detailStatus: CatalogStatus = detail
    ? classifyCatalogStatus(detail.card, detail.totalReviews, detail.passedCount)
    : "new";

  const detailDue =
    detail?.card == null
      ? "未学習"
      : detail.card.due <= now
        ? "今すぐ"
        : formatRelativeDue(detail.card.due, now);

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab="kanji"
        dueCount={dueCount}
        learnedCount={learnedCount}
        gradeProgress={gradeProgress}
        now={now}
        onSelectTab={onSelectTab}
      />

      <main className={styles.stage}>
        {/* 左：一覧エリア */}
        <div className={styles.listPane}>
          <div className={styles.topRow}>
            <div className={styles.gradeTabs} role="tablist" aria-label="学年切替">
              {GRADE_GROUPS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  role="tab"
                  aria-selected={gradeGroup === g.key}
                  className={`${styles.gradeTab} ${
                    gradeGroup === g.key ? styles.gradeTabActive : ""
                  }`}
                  onClick={() => {
                    setGradeGroup(g.key);
                    setSelectedChar(null);
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <label className={styles.searchBox}>
              <IconSearch size={15} className={styles.searchIcon} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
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
                  onClick={() => setStatusFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className={styles.countText}>
              {filtered.length} / {catalog.length}字
            </span>
          </div>

          <div className={styles.gridCard}>
            {filtered.length === 0 ? (
              <div className={styles.emptyState}>条件に一致する漢字がありません。</div>
            ) : (
              <div className={styles.kanjiGrid}>
                {filtered.map((item) => {
                  const st = classifyCatalogStatus(
                    item.card,
                    item.totalReviews,
                    item.passedCount
                  );
                  const isSelected = detail?.char === item.char;
                  return (
                    <button
                      key={item.char}
                      type="button"
                      className={`${styles.gridTile} ${
                        isSelected ? styles.gridTileSelected : ""
                      }`}
                      onClick={() => setSelectedChar(item.char)}
                    >
                      <span
                        className={`${styles.tileChar} ${
                          st === "new" ? styles.tileCharNew : ""
                        }`}
                      >
                        {item.char}
                      </span>
                      {st !== "new" && (
                        <span
                          className={`${styles.statusDot} ${
                            st === "mastered"
                              ? styles.dotMastered
                              : st === "weak"
                                ? styles.dotWeak
                                : styles.dotLearning
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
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
                    {formatGradeLabel(detail.grade)} ・ {detail.strokeCount}画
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
