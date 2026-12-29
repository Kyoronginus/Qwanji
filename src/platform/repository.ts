import type { Database, SqlValue } from "sql.js";
import type {
    AppSettings,
    BacklogOrder,
    CardState,
    GradeProgress,
    GradeStudyStats,
    JudgeStrictness,
    KanjiCard,
    KanjiCatalogItem,
    KanjiMeta,
    MaxReviewIntervalDays,
    Problem,
    RetentionRow,
    ReviewLog,
    ReviewPace,
    ReviewRating,
    TestLog,
    TestSessionRecord,
} from "../core/types";
import type { StampLogEntry } from "../core/stamps";
import type { BackupPayload } from "./backup";

export const DEFAULT_SETTINGS: AppSettings = {
    targetGrades: [4, 5, 6, 8],
    dailyNewLimit: 5,
    dailyGoal: 20,
    penOnlyMode: false,
    showGuide: false,
    judgeStrictness: "standard",
    reviewPace: "balanced",
    fastTrackKnown: true,
    backlogOrder: "easiest_first",
    maxReviewIntervalDays: 180,
};

export interface DashboardSummary {
    dueCardsCount: number;
    learnedCardsCount: number;
    totalKanjiInTarget: number;
    totalProblems: number;
    todayReviews: number;
    totalReviews: number;
}

export interface CharStats {
    char: string;
    totalReviews: number;
    passedCount: number;
    avgScore: number;
}

export class SqliteStudyRepository {
    private readonly db: Database;

    constructor(db: Database) {
        this.db = db;
    }

    private queryAll<T extends Record<string, SqlValue>>(
        sql: string,
        params: SqlValue[] = []
    ): T[] {
        const stmt = this.db.prepare(sql);
        try {
            stmt.bind(params);
            const rows: T[] = [];
            while (stmt.step()) {
                rows.push(stmt.getAsObject() as T);
            }
            return rows;
        } finally {
            stmt.free();
        }
    }

    private runInTransaction(fn: () => void): void {
        this.db.run("BEGIN TRANSACTION");
        try {
            fn();
            this.db.run("COMMIT");
        } catch (e) {
            this.db.run("ROLLBACK");
            throw e;
        }
    }

    upsertKanji(kanji: KanjiMeta): void {
        this.db.run(
            `
            INSERT INTO kanji (char, grade, stroke_count, freq, on_yomi, kun_yomi)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (char) DO UPDATE SET
                grade = excluded.grade,
                stroke_count = excluded.stroke_count,
                freq = excluded.freq,
                on_yomi = excluded.on_yomi,
                kun_yomi = excluded.kun_yomi
            `,
            [
                kanji.char,
                kanji.grade,
                kanji.strokeCount,
                kanji.freq ?? null,
                kanji.onYomi.join(","),
                kanji.kunYomi.join(",")
            ]
        )
    }

    upsertProblem(problem: Problem): void {
        this.runInTransaction(() => {
            this.db.run(
                `
                INSERT INTO problems (
                    id, word, reading, sentence_before, sentence_target, sentence_after, definition, grade, source
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT (id) DO UPDATE SET
                    word = excluded.word,
                    reading = excluded.reading,
                    sentence_before = excluded.sentence_before,
                    sentence_target = excluded.sentence_target,
                    sentence_after = excluded.sentence_after,
                    definition = excluded.definition,
                    grade = excluded.grade,
                    source = excluded.source
                `,
                [
                    problem.id,
                    problem.word,
                    problem.reading,
                    problem.sentenceBefore,
                    problem.sentenceTarget,
                    problem.sentenceAfter,
                    problem.definition ?? "",
                    problem.grade,
                    problem.source,
                ]
            )

            this.db.run(`DELETE FROM problem_kanjis WHERE problem_id = ?`, [problem.id]);
            problem.targetKanjis.forEach((char, position) => {
                this.db.run(
                    `INSERT INTO problem_kanjis (problem_id, position, char) VALUES (?, ?, ?)`,
                    [problem.id, position, char]
                )
            })
        })
    }

    saveReview(card: KanjiCard, log: ReviewLog): void {
        this.runInTransaction(() => {
            this.db.run(
                `INSERT INTO kanji_cards (
           char, due, stability, difficulty, elapsed_days, scheduled_days, learning_step,
           reps, lapses, state, last_review, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(char) DO UPDATE SET
           due = excluded.due,
           stability = excluded.stability,
           difficulty = excluded.difficulty,
           elapsed_days = excluded.elapsed_days,
           scheduled_days = excluded.scheduled_days,
           learning_step = excluded.learning_step,
           reps = excluded.reps,
           lapses = excluded.lapses,
           state = excluded.state,
           last_review = excluded.last_review,
           updated_at = excluded.updated_at`,
                [
                    card.char,
                    card.due,
                    card.stability,
                    card.difficulty,
                    card.elapsedDays,
                    card.scheduledDays,
                    card.learningStep,
                    card.reps,
                    card.lapses,
                    card.state,
                    card.lastReview,
                    card.updatedAt,
                ]
            );

            this.db.run(
                `INSERT INTO review_logs (
                    id, char, problem_id, reviewed_at, score, passed, overridden, rating     
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    log.id,
                    log.char,
                    log.problemId,
                    log.reviewedAt,
                    log.score,
                    log.passed ? 1 : 0,
                    log.overridden ? 1 : 0,
                    log.rating,
                ]
            )
        })
    }

    saveTestLog(log: TestLog): void {
        this.db.run(
            `INSERT INTO test_logs (
                id, session_id, char, problem_id, tested_at, score, passed, overridden
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                log.id,
                log.sessionId,
                log.char,
                log.problemId,
                log.testedAt,
                log.score,
                log.passed ? 1 : 0,
                log.overridden ? 1 : 0,
            ]
        );
    }

    getCard(char: string): KanjiCard | null {
        const rows = this.queryAll(
            `SELECT * FROM kanji_cards WHERE char = ?`,
            [char]
        );
        if (rows.length === 0) return null;
        const r = rows[0];
        return {
            char: String(r.char),
            due: Number(r.due),
            stability: Number(r.stability),
            difficulty: Number(r.difficulty),
            elapsedDays: Number(r.elapsed_days),
            scheduledDays: Number(r.scheduled_days),
            learningStep: Number(r.learning_step),
            reps: Number(r.reps),
            lapses: Number(r.lapses),
            state: Number(r.state) as CardState,
            lastReview: r.last_review === null ? null : Number(r.last_review),
            updatedAt: Number(r.updated_at),
        };
    }

    private getProblemKanjis(problemId: string): string[] {
        const rows = this.queryAll(
            `SELECT char FROM problem_kanjis WHERE problem_id = ? ORDER BY position ASC`,
            [problemId]
        );
        return rows.map((r) => String(r.char));
    }

    private mapProblemRow(r: Record<string, SqlValue>): Problem {
        const id = String(r.id);
        return {
            id,
            word: String(r.word),
            reading: String(r.reading),
            targetKanjis: this.getProblemKanjis(id),
            sentenceBefore: String(r.sentence_before),
            sentenceTarget: String(r.sentence_target),
            sentenceAfter: String(r.sentence_after),
            definition: String(r.definition ?? ""),
            grade: Number(r.grade),
            source: String(r.source) as Problem["source"],
        };
    }

    findDueProblems(
        now: number,
        limit = 20,
        order: BacklogOrder = "easiest_first"
    ): Problem[] {
        const orderClause =
            order === "oldest_first" ? "MIN(c.due) ASC" : "MAX(c.due) DESC";
        const rows = this.queryAll(
            `SELECT p.id, p.word, p.reading, p.sentence_before, p.sentence_target,
              p.sentence_after, p.definition, p.grade, p.source
       FROM kanji_cards c
       JOIN problem_kanjis pk ON pk.char = c.char
       JOIN problems p ON p.id = pk.problem_id
       WHERE c.due <= ?
       GROUP BY p.word
       ORDER BY ${orderClause}
       LIMIT ?`,
            [now, limit]
        );

        return rows.map((r) => this.mapProblemRow(r));
    }

    getCharStats(char: string): CharStats | null {
        const rows = this.queryAll(
            `SELECT
         char,
         COUNT(*) AS total_reviews,
         SUM(passed) AS passed_count,
         AVG(score) AS avg_score
       FROM review_logs
       WHERE char = ?
       GROUP BY char`,
            [char]
        );
        if (rows.length === 0) return null;
        const r = rows[0];
        return {
            char: String(r.char),
            totalReviews: Number(r.total_reviews),
            passedCount: Number(r.passed_count),
            avgScore: Math.round(Number(r.avg_score) * 10) / 10,
        };
    }

    countProblems(): number {
        const rows = this.queryAll(`SELECT COUNT (*) AS cnt FROM problems`);
        return Number(rows[0].cnt ?? 0);
    }

    countReviewLogs(): number {
        const rows = this.queryAll(`SELECT COUNT (*) AS cnt FROM review_logs`);
        return Number(rows[0].cnt ?? 0);
    }

    findNewProblems(grades: number[], limit = 20): Problem[] {
        if (grades.length === 0) return [];
        const placeholders = grades.map(() => "?").join(", ");
        const rows = this.queryAll(
            `SELECT p.id, p.word, p.reading, p.sentence_before, p.sentence_target,
              p.sentence_after, p.definition, p.grade, p.source
       FROM problems p
       JOIN problem_kanjis pk ON pk.problem_id = p.id
       LEFT JOIN kanji_cards c ON c.char = pk.char
       WHERE p.grade IN (${placeholders}) AND c.char IS NULL
       GROUP BY p.word
       ORDER BY p.grade ASC, RANDOM()
       LIMIT ?`,
            [...grades, limit]
        );

        return rows.map((r) => this.mapProblemRow(r));
    }

    getAllProblems(limit = 50): Problem[] {
        const rows = this.queryAll(
            `SELECT id, word, reading, sentence_before, sentence_target, sentence_after, definition, grade, source 
            FROM problems
            GROUP BY word
            ORDER BY grade ASC, RANDOM()
            LIMIT ?`,
            [limit]
        );

        return rows.map((r) => this.mapProblemRow(r));
    }

    getSetting(key: string): string | null {
        const rows = this.queryAll(`SELECT value FROM settings WHERE key = ?`, [key]);
        return rows.length === 0 ? null : String(rows[0].value);
    }

    setSetting(key: string, value: string): void {
        this.db.run(
            `INSERT INTO settings (key, value) VALUES (?, ?) 
             ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
            [key, value]
        );
    }
    bulkLoadMaster(kanjiList: KanjiMeta[], problems: Problem[], version: string): void {
        this.runInTransaction(() => {
            for (const k of kanjiList) {
                this.upsertKanji(k);
            }
            for (const p of problems) {
                this.db.run(
                    `INSERT INTO problems (
             id, word, reading, sentence_before, sentence_target, sentence_after, definition, grade, source
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             word = excluded.word,
             reading = excluded.reading,
             sentence_before = excluded.sentence_before,
             sentence_target = excluded.sentence_target,
             sentence_after = excluded.sentence_after,
             definition = excluded.definition,
             grade = excluded.grade,
             source = excluded.source`,
                    [
                        p.id,
                        p.word,
                        p.reading,
                        p.sentenceBefore,
                        p.sentenceTarget,
                        p.sentenceAfter,
                        p.definition ?? "",
                        p.grade,
                        p.source,
                    ]
                );
                this.db.run(`DELETE FROM problem_kanjis WHERE problem_id = ?`, [p.id]);
                p.targetKanjis.forEach((char, position) => {
                    this.db.run(
                        `INSERT INTO problem_kanjis (problem_id, position, char) VALUES (?, ?, ?)`,
                        [p.id, position, char]
                    );
                });
            }
            this.setSetting("master_version", version);
        });
    }

    loadSettings(): AppSettings {
        const raw = this.getSetting("app_settings");
        if (!raw) return { ...DEFAULT_SETTINGS };
        try {
            const parsed = JSON.parse(raw) as Partial<AppSettings>;
            return {
                targetGrades:
                    Array.isArray(parsed.targetGrades) && parsed.targetGrades.length > 0
                        ? parsed.targetGrades
                        : [...DEFAULT_SETTINGS.targetGrades],
                dailyNewLimit:
                    typeof parsed.dailyNewLimit === "number" && parsed.dailyNewLimit >= 1
                        ? parsed.dailyNewLimit
                        : DEFAULT_SETTINGS.dailyNewLimit,
                dailyGoal:
                    typeof parsed.dailyGoal === "number" && parsed.dailyGoal >= 5
                        ? parsed.dailyGoal
                        : DEFAULT_SETTINGS.dailyGoal,
                penOnlyMode:
                    typeof parsed.penOnlyMode === "boolean"
                        ? parsed.penOnlyMode
                        : DEFAULT_SETTINGS.penOnlyMode,
                showGuide:
                    typeof parsed.showGuide === "boolean"
                        ? parsed.showGuide
                        : DEFAULT_SETTINGS.showGuide,
                judgeStrictness:
                    parsed.judgeStrictness === "lenient" || parsed.judgeStrictness === "standard"
                        ? (parsed.judgeStrictness as JudgeStrictness)
                        : DEFAULT_SETTINGS.judgeStrictness,
                reviewPace:
                    parsed.reviewPace === "relaxed" ||
                    parsed.reviewPace === "balanced" ||
                    parsed.reviewPace === "strict"
                        ? (parsed.reviewPace as ReviewPace)
                        : DEFAULT_SETTINGS.reviewPace,
                fastTrackKnown:
                    typeof parsed.fastTrackKnown === "boolean"
                        ? parsed.fastTrackKnown
                        : DEFAULT_SETTINGS.fastTrackKnown,
                backlogOrder:
                    parsed.backlogOrder === "easiest_first" ||
                    parsed.backlogOrder === "oldest_first"
                        ? (parsed.backlogOrder as BacklogOrder)
                        : DEFAULT_SETTINGS.backlogOrder,
                maxReviewIntervalDays:
                    parsed.maxReviewIntervalDays === 90 ||
                    parsed.maxReviewIntervalDays === 180 ||
                    parsed.maxReviewIntervalDays === 365
                        ? (parsed.maxReviewIntervalDays as MaxReviewIntervalDays)
                        : DEFAULT_SETTINGS.maxReviewIntervalDays,
            };
        } catch {
            return { ...DEFAULT_SETTINGS };
        }
    }

    saveSettings(settings: AppSettings): void {
        this.setSetting("app_settings", JSON.stringify(settings));
    }

    getDashboardSummary(now: number, targetGrades: number[]): DashboardSummary {
        const startOfDay = new Date(now);
        startOfDay.setHours(0, 0, 0, 0);

        const dueRows = this.queryAll(
            `SELECT COUNT(*) AS cnt FROM kanji_cards WHERE due <= ?`,
            [now]
        );
        const learnedRows = this.queryAll(`SELECT COUNT(*) AS cnt FROM kanji_cards`);
        const todayRows = this.queryAll(
            `SELECT COUNT(*) AS cnt FROM review_logs WHERE reviewed_at >= ?`,
            [startOfDay.getTime()]
        );

        let totalKanjiInTarget = 0;
        if (targetGrades.length > 0) {
            const placeholders = targetGrades.map(() => "?").join(", ");
            const kanjiRows = this.queryAll(
                `SELECT COUNT(*) AS cnt FROM kanji WHERE grade IN (${placeholders})`,
                targetGrades
            );
            totalKanjiInTarget = Number(kanjiRows[0]?.cnt ?? 0);
        }

        return {
            dueCardsCount: Number(dueRows[0]?.cnt ?? 0),
            learnedCardsCount: Number(learnedRows[0]?.cnt ?? 0),
            totalKanjiInTarget,
            totalProblems: this.countProblems(),
            todayReviews: Number(todayRows[0]?.cnt ?? 0),
            totalReviews: this.countReviewLogs(),
        };
    }

    listCards(limit = 100): KanjiCard[] {
        const rows = this.queryAll(
            `SELECT * FROM kanji_cards ORDER BY due ASC LIMIT ?`,
            [limit]
        );
        return rows.map((r) => ({
            char: String(r.char),
            due: Number(r.due),
            stability: Number(r.stability),
            difficulty: Number(r.difficulty),
            elapsedDays: Number(r.elapsed_days),
            scheduledDays: Number(r.scheduled_days),
            learningStep: Number(r.learning_step),
            reps: Number(r.reps),
            lapses: Number(r.lapses),
            state: Number(r.state) as CardState,
            lastReview: r.last_review === null ? null : Number(r.last_review),
            updatedAt: Number(r.updated_at),
        }));
    }

    getRandomProblems(grades: number[], limit = 10): Problem[] {
        if (grades.length === 0) return this.getAllProblems(limit);
        const placeholders = grades.map(() => "?").join(", ");
        const rows = this.queryAll(
            `SELECT id, word, reading, sentence_before, sentence_target,
                    sentence_after, definition, grade, source
             FROM problems
             WHERE grade IN (${placeholders})
             GROUP BY word
             ORDER BY RANDOM()
             LIMIT ?`,
            [...grades, limit]
        );
        return rows.map((r) => this.mapProblemRow(r));
    }

    listStampLogs(sinceMs: number): StampLogEntry[] {
        const rows = this.queryAll(
            `SELECT char, reviewed_at, passed
             FROM review_logs
             WHERE reviewed_at >= ?
             ORDER BY reviewed_at ASC`,
            [sinceMs]
        );
        return rows.map((r) => ({
            char: String(r.char),
            reviewedAt: Number(r.reviewed_at),
            passed: Number(r.passed) === 1,
        }));
    }

    getGradeProgress(grades: number[] = [4, 5, 6, 8]): GradeProgress[] {
        if (grades.length === 0) return [];
        const placeholders = grades.map(() => "?").join(", ");
        const rows = this.queryAll(
            `SELECT k.grade AS grade,
                    COUNT(*) AS total,
                    COUNT(c.char) AS learned
             FROM kanji k
             LEFT JOIN kanji_cards c ON c.char = k.char
             WHERE k.grade IN (${placeholders})
             GROUP BY k.grade
             ORDER BY k.grade ASC`,
            grades
        );
        const byGrade = new Map<number, GradeProgress>();
        for (const r of rows) {
            const grade = Number(r.grade);
            byGrade.set(grade, {
                grade,
                learned: Number(r.learned ?? 0),
                total: Number(r.total ?? 0),
            });
        }
        return grades.map(
            (grade) => byGrade.get(grade) ?? { grade, learned: 0, total: 0 }
        );
    }

    getGradeStudyStats(grades: number[] = [1, 2, 3, 4, 5, 6, 8]): GradeStudyStats[] {
        if (grades.length === 0) return [];
        const placeholders = grades.map(() => "?").join(", ");
        const rows = this.queryAll(
            `SELECT
               k.grade AS grade,
               COUNT(*) AS total_kanji,
               COUNT(c.char) AS learned_count,
               SUM(CASE WHEN c.state = 2 AND c.scheduled_days >= 21 THEN 1 ELSE 0 END) AS mastered_count,
               SUM(CASE WHEN c.lapses > 0 AND (
                 c.state = 3 OR (
                   COALESCE(r.review_attempts, 0) > 0
                   AND CAST(COALESCE(r.review_passed, 0) AS REAL) / r.review_attempts < 0.7
                 )
               ) THEN 1 ELSE 0 END) AS weak_count,
               COALESCE(SUM(r.review_attempts), 0) AS review_attempts,
               COALESCE(SUM(r.review_passed), 0) AS review_passed,
               COALESCE(SUM(t.test_attempts), 0) AS test_attempts,
               COALESCE(SUM(t.test_passed), 0) AS test_passed
             FROM kanji k
             LEFT JOIN kanji_cards c ON c.char = k.char
             LEFT JOIN (
               SELECT char, COUNT(*) AS review_attempts, SUM(passed) AS review_passed
               FROM review_logs
               GROUP BY char
             ) r ON r.char = k.char
             LEFT JOIN (
               SELECT char, COUNT(*) AS test_attempts, SUM(passed) AS test_passed
               FROM test_logs
               GROUP BY char
             ) t ON t.char = k.char
             WHERE k.grade IN (${placeholders})
             GROUP BY k.grade
             ORDER BY k.grade ASC`,
            grades
        );
        const byGrade = new Map<number, GradeStudyStats>();
        for (const r of rows) {
            const grade = Number(r.grade);
            byGrade.set(grade, {
                grade,
                totalKanji: Number(r.total_kanji ?? 0),
                learnedCount: Number(r.learned_count ?? 0),
                masteredCount: Number(r.mastered_count ?? 0),
                weakCount: Number(r.weak_count ?? 0),
                reviewAttempts: Number(r.review_attempts ?? 0),
                reviewPassed: Number(r.review_passed ?? 0),
                testAttempts: Number(r.test_attempts ?? 0),
                testPassed: Number(r.test_passed ?? 0),
            });
        }
        return grades.map(
            (grade) =>
                byGrade.get(grade) ?? {
                    grade,
                    totalKanji: 0,
                    learnedCount: 0,
                    masteredCount: 0,
                    weakCount: 0,
                    reviewAttempts: 0,
                    reviewPassed: 0,
                    testAttempts: 0,
                    testPassed: 0,
                }
        );
    }

    listRecentTestSessions(limit = 10): TestSessionRecord[] {
        const rows = this.queryAll(
            `SELECT
               t.session_id AS session_id,
               MAX(t.tested_at) AS tested_at,
               COUNT(*) AS total_chars,
               SUM(t.passed) AS passed_chars,
               GROUP_CONCAT(DISTINCT k.grade) AS grades_csv
             FROM test_logs t
             JOIN kanji k ON k.char = t.char
             GROUP BY t.session_id
             ORDER BY MAX(t.tested_at) DESC
             LIMIT ?`,
            [limit]
        );
        return rows.map((r) => ({
            sessionId: String(r.session_id),
            testedAt: Number(r.tested_at),
            totalChars: Number(r.total_chars ?? 0),
            passedChars: Number(r.passed_chars ?? 0),
            grades: this.splitCsv(r.grades_csv)
                .map((s) => Number(s))
                .filter((n) => Number.isFinite(n))
                .sort((a, b) => a - b),
        }));
    }

    countWeakKanji(): number {
        const rows = this.queryAll(
            `SELECT COUNT(*) AS cnt FROM kanji_cards WHERE lapses > 0`
        );
        return Number(rows[0]?.cnt ?? 0);
    }

    findWeakProblems(limit = 10): Problem[] {
        const rows = this.queryAll(
            `SELECT p.id, p.word, p.reading, p.sentence_before, p.sentence_target,
                    p.sentence_after, p.definition, p.grade, p.source
             FROM kanji_cards c
             JOIN problem_kanjis pk ON pk.char = c.char
             JOIN problems p ON p.id = pk.problem_id
             WHERE c.lapses > 0
             GROUP BY p.word
             ORDER BY MAX(c.lapses) DESC, RANDOM()
             LIMIT ?`,
            [limit]
        );
        return rows.map((r) => this.mapProblemRow(r));
    }

    findProblemsByChar(char: string, limit = 5): Problem[] {
        const rows = this.queryAll(
            `SELECT p.id, p.word, p.reading, p.sentence_before, p.sentence_target,
                    p.sentence_after, p.definition, p.grade, p.source
             FROM problem_kanjis pk
             JOIN problems p ON p.id = pk.problem_id
             WHERE pk.char = ?
             GROUP BY p.word
             ORDER BY RANDOM()
             LIMIT ?`,
            [char, limit]
        );
        return rows.map((r) => this.mapProblemRow(r));
    }

    private splitCsv(raw: SqlValue): string[] {
        const str = String(raw ?? "");
        return str ? str.split(",").filter(Boolean) : [];
    }

    private getSampleWordsByChars(chars: string[]): Map<string, string[]> {
        const map = new Map<string, string[]>();
        if (chars.length === 0) return map;
        const rows = this.queryAll(
            `SELECT pk.char AS char, p.word AS word
             FROM problem_kanjis pk
             JOIN problems p ON p.id = pk.problem_id
             GROUP BY pk.char, p.word`
        );
        const allowed = new Set(chars);
        for (const r of rows) {
            const ch = String(r.char);
            if (!allowed.has(ch)) continue;
            const list = map.get(ch) ?? [];
            if (list.length < 4) {
                list.push(String(r.word));
                map.set(ch, list);
            }
        }
        return map;
    }

    listRetentionRows(): RetentionRow[] {
        const rows = this.queryAll(
            `SELECT
               c.char, c.due, c.stability, c.difficulty, c.elapsed_days, c.scheduled_days,
               c.learning_step, c.reps, c.lapses, c.state, c.last_review, c.updated_at,
               k.grade, k.stroke_count, k.on_yomi, k.kun_yomi,
               COALESCE(s.total_reviews, 0) AS total_reviews,
               COALESCE(s.passed_count, 0) AS passed_count
             FROM kanji_cards c
             JOIN kanji k ON k.char = c.char
             LEFT JOIN (
               SELECT char, COUNT(*) AS total_reviews, SUM(passed) AS passed_count
               FROM review_logs
               GROUP BY char
             ) s ON s.char = c.char
             ORDER BY c.due ASC`
        );
        const wordsMap = this.getSampleWordsByChars(rows.map((r) => String(r.char)));

        return rows.map((r) => {
            const ch = String(r.char);
            return {
                card: {
                    char: ch,
                    due: Number(r.due),
                    stability: Number(r.stability),
                    difficulty: Number(r.difficulty),
                    elapsedDays: Number(r.elapsed_days),
                    scheduledDays: Number(r.scheduled_days),
                    learningStep: Number(r.learning_step),
                    reps: Number(r.reps),
                    lapses: Number(r.lapses),
                    state: Number(r.state) as CardState,
                    lastReview: r.last_review === null ? null : Number(r.last_review),
                    updatedAt: Number(r.updated_at),
                },
                grade: Number(r.grade),
                strokeCount: Number(r.stroke_count),
                onYomi: this.splitCsv(r.on_yomi),
                kunYomi: this.splitCsv(r.kun_yomi),
                sampleWords: wordsMap.get(ch) ?? [],
                totalReviews: Number(r.total_reviews ?? 0),
                passedCount: Number(r.passed_count ?? 0),
            };
        });
    }

    listKanjiCatalog(grades: number[]): KanjiCatalogItem[] {
        if (grades.length === 0) return [];
        const placeholders = grades.map(() => "?").join(", ");
        const rows = this.queryAll(
            `SELECT
               k.char, k.grade, k.stroke_count, k.on_yomi, k.kun_yomi,
               c.due, c.stability, c.difficulty, c.elapsed_days, c.scheduled_days,
               c.learning_step, c.reps, c.lapses, c.state, c.last_review, c.updated_at,
               COALESCE(s.total_reviews, 0) AS total_reviews,
               COALESCE(s.passed_count, 0) AS passed_count,
               COALESCE(pc.problem_count, 0) AS problem_count
             FROM kanji k
             LEFT JOIN kanji_cards c ON c.char = k.char
             LEFT JOIN (
               SELECT char, COUNT(*) AS total_reviews, SUM(passed) AS passed_count
               FROM review_logs
               GROUP BY char
             ) s ON s.char = k.char
             LEFT JOIN (
               SELECT char, COUNT(DISTINCT problem_id) AS problem_count
               FROM problem_kanjis
               GROUP BY char
             ) pc ON pc.char = k.char
             WHERE k.grade IN (${placeholders})
             ORDER BY k.grade ASC, k.stroke_count ASC, k.char ASC`,
            grades
        );
        const wordsMap = this.getSampleWordsByChars(rows.map((r) => String(r.char)));

        return rows.map((r) => {
            const ch = String(r.char);
            const hasCard = r.due !== null && r.due !== undefined;
            return {
                char: ch,
                grade: Number(r.grade),
                strokeCount: Number(r.stroke_count),
                onYomi: this.splitCsv(r.on_yomi),
                kunYomi: this.splitCsv(r.kun_yomi),
                sampleWords: wordsMap.get(ch) ?? [],
                card: hasCard
                    ? {
                          char: ch,
                          due: Number(r.due),
                          stability: Number(r.stability),
                          difficulty: Number(r.difficulty),
                          elapsedDays: Number(r.elapsed_days),
                          scheduledDays: Number(r.scheduled_days),
                          learningStep: Number(r.learning_step),
                          reps: Number(r.reps),
                          lapses: Number(r.lapses),
                          state: Number(r.state) as CardState,
                          lastReview: r.last_review === null ? null : Number(r.last_review),
                          updatedAt: Number(r.updated_at),
                      }
                    : null,
                totalReviews: Number(r.total_reviews ?? 0),
                passedCount: Number(r.passed_count ?? 0),
                problemCount: Number(r.problem_count ?? 0),
            };
        });
    }

    exportBackup(): BackupPayload {
        const cards = this.listCards(100_000);
        const logRows = this.queryAll(
            `SELECT * FROM review_logs ORDER BY reviewed_at ASC`
        );
        const reviewLogs: ReviewLog[] = logRows.map((r) => ({
            id: String(r.id),
            char: String(r.char),
            problemId: String(r.problem_id),
            reviewedAt: Number(r.reviewed_at),
            score: Number(r.score),
            passed: Number(r.passed) === 1,
            overridden: Number(r.overridden) === 1,
            rating: Number(r.rating) as ReviewRating,
        }));

        const testLogRows = this.queryAll(
            `SELECT * FROM test_logs ORDER BY tested_at ASC`
        );
        const testLogs: TestLog[] = testLogRows.map((r) => ({
            id: String(r.id),
            sessionId: String(r.session_id),
            char: String(r.char),
            problemId: String(r.problem_id),
            testedAt: Number(r.tested_at),
            score: Number(r.score),
            passed: Number(r.passed) === 1,
            overridden: Number(r.overridden) === 1,
        }));

        return {
            version: 1,
            exportedAt: new Date().toISOString(),
            settings: this.loadSettings(),
            cards,
            reviewLogs,
            testLogs,
        };
    }

    importBackup(payload: BackupPayload): { importedCards: number; importedLogs: number } {
        let importedCards = 0;
        let importedLogs = 0;

        this.runInTransaction(() => {
            if (payload.settings) {
                this.saveSettings(payload.settings);
            }

            const existingKanji = new Set(
                this.queryAll(`SELECT char FROM kanji`).map((r) => String(r.char))
            );
            const existingProblems = new Set(
                this.queryAll(`SELECT id FROM problems`).map((r) => String(r.id))
            );

            for (const card of payload.cards) {
                if (!existingKanji.has(card.char)) continue;
                this.db.run(
                    `INSERT INTO kanji_cards (
                       char, due, stability, difficulty, elapsed_days, scheduled_days, learning_step,
                       reps, lapses, state, last_review, updated_at
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(char) DO UPDATE SET
                       due = excluded.due,
                       stability = excluded.stability,
                       difficulty = excluded.difficulty,
                       elapsed_days = excluded.elapsed_days,
                       scheduled_days = excluded.scheduled_days,
                       learning_step = excluded.learning_step,
                       reps = excluded.reps,
                       lapses = excluded.lapses,
                       state = excluded.state,
                       last_review = excluded.last_review,
                       updated_at = excluded.updated_at`,
                    [
                        card.char,
                        card.due,
                        card.stability,
                        card.difficulty,
                        card.elapsedDays,
                        card.scheduledDays,
                        card.learningStep ?? 0,
                        card.reps,
                        card.lapses,
                        card.state,
                        card.lastReview ?? null,
                        card.updatedAt,
                    ]
                );
                importedCards++;
            }

            for (const log of payload.reviewLogs) {
                if (!existingKanji.has(log.char) || !existingProblems.has(log.problemId)) {
                    continue;
                }
                this.db.run(
                    `INSERT OR IGNORE INTO review_logs (
                       id, char, problem_id, reviewed_at, score, passed, overridden, rating
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        log.id,
                        log.char,
                        log.problemId,
                        log.reviewedAt,
                        log.score,
                        log.passed ? 1 : 0,
                        log.overridden ? 1 : 0,
                        log.rating,
                    ]
                );
                importedLogs++;
            }

            if (Array.isArray(payload.testLogs)) {
                for (const tlog of payload.testLogs) {
                    if (!existingKanji.has(tlog.char) || !existingProblems.has(tlog.problemId)) {
                        continue;
                    }
                    this.db.run(
                        `INSERT OR IGNORE INTO test_logs (
                           id, session_id, char, problem_id, tested_at, score, passed, overridden
                         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            tlog.id,
                            tlog.sessionId,
                            tlog.char,
                            tlog.problemId,
                            tlog.testedAt,
                            tlog.score,
                            tlog.passed ? 1 : 0,
                            tlog.overridden ? 1 : 0,
                        ]
                    );
                }
            }
        });

        return { importedCards, importedLogs };
    }

    resetLearningHistory(): void {
        this.runInTransaction(() => {
            this.db.run(`DELETE FROM review_logs`);
            this.db.run(`DELETE FROM test_logs`);
            this.db.run(`DELETE FROM kanji_cards`);
        });
    }

}

