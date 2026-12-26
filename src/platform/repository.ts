import type { Database, SqlValue } from "sql.js";
import type {
    CardState,
    KanjiCard,
    KanjiMeta,
    Problem,
    ReviewLog,
} from "../core/types";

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
                    id, word, reading, sentence_before, sentence_target, sentence_after, grade, source
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT (id) DO UPDATE SET
                    word = excluded.word,
                    reading = excluded.reading,
                    sentence_before = excluded.sentence_before,
                    sentence_target = excluded.sentence_target,
                    sentence_after = excluded.sentence_after,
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

    findDueProblems(now: number, limit = 20): Problem[] {
        const rows = this.queryAll(
            `SELECT p.id, p.word, p.reading, p.sentence_before, p.sentence_target,
              p.sentence_after, p.grade, p.source
       FROM kanji_cards c
       JOIN problem_kanjis pk ON pk.char = c.char
       JOIN problems p ON p.id = pk.problem_id
       WHERE c.due <= ?
       GROUP BY p.id
       ORDER BY MIN(c.due) ASC
       LIMIT ?`,
            [now, limit]
        );

        return rows.map((r) => {
            const id = String(r.id);
            return {
                id,
                word: String(r.word),
                reading: String(r.reading),
                targetKanjis: this.getProblemKanjis(id),
                sentenceBefore: String(r.sentence_before),
                sentenceTarget: String(r.sentence_target),
                sentenceAfter: String(r.sentence_after),
                grade: Number(r.grade),
                source: String(r.source) as Problem["source"],
            };
        });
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
              p.sentence_after, p.grade, p.source
       FROM problems p
       JOIN problem_kanjis pk ON pk.problem_id = p.id
       LEFT JOIN kanji_cards c ON c.char = pk.char
       WHERE p.grade IN (${placeholders}) AND c.char IS NULL
       GROUP BY p.word
       ORDER BY p.grade ASC, RANDOM()
       LIMIT ?`,
            [...grades, limit]
        );

        return rows.map((r) => {
            const id = String(r.id);
            return {
                id,
                word: String(r.word),
                reading: String(r.reading),
                targetKanjis: this.getProblemKanjis(id),
                sentenceBefore: String(r.sentence_before),
                sentenceTarget: String(r.sentence_target),
                sentenceAfter: String(r.sentence_after),
                grade: Number(r.grade),
                source: String(r.source) as Problem["source"],
            };
        });
    }

    getAllProblems(limit = 50): Problem[] {
        const rows = this.queryAll(
            `SELECT id, word, reading, sentence_before, sentence_target, sentence_after, grade, source 
            FROM problems
            GROUP BY word
            ORDER BY grade ASC, RANDOM()
            LIMIT ?`,
            [limit]
        );

        return rows.map((r) => {
            const id = String(r.id);
            return {
                id,
                word: String(r.word),
                reading: String(r.reading),
                targetKanjis: this.getProblemKanjis(id),
                sentenceBefore: String(r.sentence_before),
                sentenceTarget: String(r.sentence_target),
                sentenceAfter: String(r.sentence_after),
                grade: Number(r.grade),
                source: String(r.source) as Problem["source"],
            };
        });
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
             id, word, reading, sentence_before, sentence_target, sentence_after, grade, source
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             word = excluded.word,
             reading = excluded.reading,
             sentence_before = excluded.sentence_before,
             sentence_target = excluded.sentence_target,
             sentence_after = excluded.sentence_after,
             grade = excluded.grade,
             source = excluded.source`,
                    [
                        p.id,
                        p.word,
                        p.reading,
                        p.sentenceBefore,
                        p.sentenceTarget,
                        p.sentenceAfter,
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

}

