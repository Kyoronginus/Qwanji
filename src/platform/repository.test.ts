
import { describe, expect, it } from "vitest";
import { openMemoryDatabase } from "./sqlite";
import { SqliteStudyRepository } from "./repository";

describe("SqliteStudyRepository", () => {
  it("漢字・問題・復習ログを保存し、JOINで期限切れ問題を引ける", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.upsertKanji({
      char: "修",
      grade: 5,
      strokeCount: 10,
      onYomi: ["シュウ"],
      kunYomi: ["おさ.める"],
    });
    repo.upsertKanji({
      char: "正",
      grade: 1,
      strokeCount: 5,
      onYomi: ["セイ"],
      kunYomi: ["ただ.しい"],
    });

    repo.upsertProblem({
      id: "p_修正_01",
      word: "修正",
      reading: "しゅうせい",
      targetKanjis: ["修", "正"],
      sentenceBefore: "設計書の",
      sentenceTarget: "修正",
      sentenceAfter: "をお願いします。",
      grade: 5,
      source: "custom",
    });

    const now = 1_700_000_000_000;
    repo.saveReview(
      {
        char: "修",
        due: now - 1000, // 期限切れ
        stability: 1,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 1,
        learningStep: 1,
        reps: 1,
        lapses: 1,
        state: 1,
        lastReview: now - 10_000,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        char: "修",
        problemId: "p_修正_01",
        reviewedAt: now,
        score: 40,
        passed: false,
        overridden: false,
        rating: 1,
      }
    );

    const dueProblems = repo.findDueProblems(now);
    expect(dueProblems).toHaveLength(1);
    expect(dueProblems[0].word).toBe("修正");
    expect(dueProblems[0].targetKanjis).toEqual(["修", "正"]);

    const stats = repo.getCharStats("修");
    expect(stats).toEqual({
      char: "修",
      totalReviews: 1,
      passedCount: 0,
      avgScore: 40,
    });
  });

  it("外部キー制約が効いており、未登録の漢字にはカードを作れない", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    expect(() =>
      repo.saveReview(
        {
          char: "鬱", // kanji テーブルに未登録
          due: 0,
          stability: 0,
          difficulty: 0,
          elapsedDays: 0,
          scheduledDays: 0,
          learningStep: 0,
          reps: 0,
          lapses: 0,
          state: 0,
          lastReview: null,
          updatedAt: 0,
        },
        {
          id: crypto.randomUUID(),
          char: "鬱",
          problemId: "not_exists",
          reviewedAt: 0,
          score: 0,
          passed: false,
          overridden: false,
          rating: 1,
        }
      )
    ).toThrow();
  });

  it("bulkLoadMaster で一括投入と master_version の記録ができる", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.bulkLoadMaster(
      [
        { char: "修", grade: 5, strokeCount: 10, onYomi: ["シュウ"], kunYomi: [] },
        { char: "正", grade: 1, strokeCount: 5, onYomi: ["セイ"], kunYomi: [] },
      ],
      [
        {
          id: "tatoeba_修正_1",
          word: "修正",
          reading: "しゅうせい",
          targetKanjis: ["修", "正"],
          sentenceBefore: "設計書を",
          sentenceTarget: "修正",
          sentenceAfter: "する。",
          grade: 5,
          source: "tatoeba",
        },
        {
          id: "tatoeba_修正_2",
          word: "修正",
          reading: "しゅうせい",
          targetKanjis: ["修", "正"],
          sentenceBefore: "計画の",
          sentenceTarget: "修正",
          sentenceAfter: "が必要だ。",
          grade: 5,
          source: "tatoeba",
        },
      ],
      "joyo-v1"
    );

    expect(repo.getSetting("master_version")).toBe("joyo-v1");
    expect(repo.countProblems()).toBe(2);
    // GROUP BY p.word により同じ熟語は1件にまとまる
    const newProblems = repo.findNewProblems([5], 10);
    expect(newProblems).toHaveLength(1);
    expect(newProblems[0].word).toBe("修正");
  });

  it("設定保存・バックアップのエクスポート／インポート・履歴リセットができる", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.bulkLoadMaster(
      [{ char: "修", grade: 5, strokeCount: 10, onYomi: ["シュウ"], kunYomi: [] }],
      [
        {
          id: "p_修_1",
          word: "修",
          reading: "しゅう",
          targetKanjis: ["修"],
          sentenceBefore: "",
          sentenceTarget: "修",
          sentenceAfter: "",
          grade: 5,
          source: "custom",
        },
      ],
      "v1"
    );

    repo.saveSettings({
      targetGrades: [4, 5],
      dailyNewLimit: 10,
      dailyGoal: 20,
      penOnlyMode: true,
      showGuide: true,
      judgeStrictness: "lenient",
      reviewPace: "relaxed",
      fastTrackKnown: false,
      backlogOrder: "oldest_first",
      maxReviewIntervalDays: 365,
    });
    expect(repo.loadSettings()).toEqual({
      targetGrades: [4, 5],
      dailyNewLimit: 10,
      dailyGoal: 20,
      penOnlyMode: true,
      showGuide: true,
      judgeStrictness: "lenient",
      reviewPace: "relaxed",
      fastTrackKnown: false,
      backlogOrder: "oldest_first",
      maxReviewIntervalDays: 365,
    });

    const now = 1_700_000_000_000;
    repo.saveReview(
      {
        char: "修",
        due: now + 60_000,
        stability: 1.5,
        difficulty: 4.5,
        elapsedDays: 0,
        scheduledDays: 0,
        learningStep: 1,
        reps: 1,
        lapses: 0,
        state: 1,
        lastReview: now,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        char: "修",
        problemId: "p_修_1",
        reviewedAt: now,
        score: 95,
        passed: true,
        overridden: false,
        rating: 3,
      }
    );

    const backup = repo.exportBackup();
    expect(backup.cards).toHaveLength(1);
    expect(backup.reviewLogs).toHaveLength(1);

    repo.resetLearningHistory();
    expect(repo.listCards()).toHaveLength(0);
    expect(repo.countReviewLogs()).toBe(0);

    const restored = repo.importBackup(backup);
    expect(restored).toEqual({ importedCards: 1, importedLogs: 1 });
    expect(repo.listCards()).toHaveLength(1);
    expect(repo.countReviewLogs()).toBe(1);
  });

  it("listRetentionRows / listKanjiCatalog / findProblemsByChar で定着一覧と漢字カタログを引ける", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.bulkLoadMaster(
      [
        { char: "修", grade: 5, strokeCount: 10, onYomi: ["シュウ"], kunYomi: ["おさ.める"] },
        { char: "正", grade: 1, strokeCount: 5, onYomi: ["セイ"], kunYomi: ["ただ.しい"] },
        { char: "復", grade: 5, strokeCount: 12, onYomi: ["フク"], kunYomi: [] },
      ],
      [
        {
          id: "p_修正_1",
          word: "修正",
          reading: "しゅうせい",
          targetKanjis: ["修", "正"],
          sentenceBefore: "資料を",
          sentenceTarget: "修正",
          sentenceAfter: "する。",
          grade: 5,
          source: "custom",
        },
        {
          id: "p_修復_1",
          word: "修復",
          reading: "しゅうふく",
          targetKanjis: ["修", "復"],
          sentenceBefore: "壁を",
          sentenceTarget: "修復",
          sentenceAfter: "する。",
          grade: 5,
          source: "custom",
        },
      ],
      "v1"
    );

    const now = 1_700_000_000_000;
    repo.saveReview(
      {
        char: "修",
        due: now - 1000,
        stability: 1.5,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 1,
        learningStep: 1,
        reps: 2,
        lapses: 1,
        state: 2,
        lastReview: now - 5000,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        char: "修",
        problemId: "p_修正_1",
        reviewedAt: now,
        score: 90,
        passed: true,
        overridden: false,
        rating: 3,
      }
    );

    const retention = repo.listRetentionRows();
    expect(retention).toHaveLength(1);
    expect(retention[0].card.char).toBe("修");
    expect([...retention[0].sampleWords].sort()).toEqual(["修復", "修正"]);
    expect(retention[0].passedCount).toBe(1);
    expect(retention[0].totalReviews).toBe(1);

    const catalog = repo.listKanjiCatalog([5]);
    expect(catalog.map((c) => c.char)).toEqual(["修", "復"]);
    expect(catalog[0].card?.char).toBe("修");
    expect(catalog[0].problemCount).toBe(2);
    expect(catalog[1].card).toBeNull();
    expect(catalog[1].problemCount).toBe(1);

    const byChar = repo.findProblemsByChar("修", 5);
    expect(byChar).toHaveLength(2);
    expect(byChar.map((p) => p.word).sort()).toEqual(["修復", "修正"]);

    // 期限超過が浅い字(復)のみの別問題を用意し、並び順切替を確認
    repo.upsertProblem({
      id: "p_復_solo",
      word: "復",
      reading: "ふく",
      targetKanjis: ["復"],
      sentenceBefore: "",
      sentenceTarget: "復",
      sentenceAfter: "",
      grade: 5,
      source: "custom",
    });
    repo.saveReview(
      {
        char: "復",
        due: now - 100, // 修(-1000)より期限超過が浅い
        stability: 1.5,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 1,
        learningStep: 0,
        reps: 1,
        lapses: 0,
        state: 2,
        lastReview: now - 2000,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        char: "復",
        problemId: "p_復_solo",
        reviewedAt: now,
        score: 90,
        passed: true,
        overridden: false,
        rating: 3,
      }
    );

    const easiestFirst = repo.findDueProblems(now, 10, "easiest_first");
    expect(easiestFirst[0].word).toBe("復");
    expect(easiestFirst[easiestFirst.length - 1].word).toBe("修正");

    const oldestFirst = repo.findDueProblems(now, 10, "oldest_first");
    expect(oldestFirst[oldestFirst.length - 1].word).toBe("復");
  });
});