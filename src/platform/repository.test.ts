
import initSqlJs from "sql.js";
import { describe, expect, it } from "vitest";
import { applySchemaAndMigrations, openMemoryDatabase } from "./sqlite";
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
      definition: "誤りや不備をなおして整えること",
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
    expect(dueProblems[0].definition).toBe("誤りや不備をなおして整えること");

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
          definition: "誤りや不備をなおして整えること",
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
    expect(newProblems[0].definition).toBe("誤りや不備をなおして整えること");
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
      scopeMode: "grade",
      targetGrades: [4, 5],
      targetKankenLevels: [70, 60, 50, 40, 30, 25, 20],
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
      scopeMode: "grade",
      targetGrades: [4, 5],
      targetKankenLevels: [70, 60, 50, 40, 30, 25, 20],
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

  it("saveTestLog は SRS を変更せず、統計集計・履歴・バックアップで通常学習と分離される", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.bulkLoadMaster(
      [
        { char: "山", grade: 1, strokeCount: 3, onYomi: ["サン"], kunYomi: ["やま"] },
        { char: "川", grade: 1, strokeCount: 3, onYomi: ["セン"], kunYomi: ["かわ"] },
        { char: "修", grade: 5, strokeCount: 10, onYomi: ["シュウ"], kunYomi: [] },
      ],
      [
        {
          id: "p_山川",
          word: "山川",
          reading: "やまかわ",
          targetKanjis: ["山", "川"],
          sentenceBefore: "",
          sentenceTarget: "山川",
          sentenceAfter: "",
          grade: 1,
          source: "custom",
        },
        {
          id: "p_修",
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

    const now = 1_700_000_000_000;
    // 力だめしのみ記録（山: 正解, 川: 不正解）
    repo.saveTestLog({
      id: "t1",
      sessionId: "sess-1",
      char: "山",
      problemId: "p_山川",
      testedAt: now,
      score: 95,
      passed: true,
      overridden: false,
    });
    repo.saveTestLog({
      id: "t2",
      sessionId: "sess-1",
      char: "川",
      problemId: "p_山川",
      testedAt: now + 1000,
      score: 30,
      passed: false,
      overridden: false,
    });
    repo.saveTestLog({
      id: "t3",
      sessionId: "sess-2",
      char: "修",
      problemId: "p_修",
      testedAt: now + 10_000,
      score: 90,
      passed: true,
      overridden: false,
    });

    // SRS テーブルは完全に無傷
    expect(repo.listCards()).toHaveLength(0);
    expect(repo.countReviewLogs()).toBe(0);

    // 通常学習で「山」を定着済み、「川」を苦手に登録
    repo.saveReview(
      {
        char: "山",
        due: now + 30 * 86_400_000,
        stability: 30,
        difficulty: 3,
        elapsedDays: 10,
        scheduledDays: 30,
        learningStep: 0,
        reps: 4,
        lapses: 0,
        state: 2,
        lastReview: now,
        updatedAt: now,
      },
      {
        id: "r1",
        char: "山",
        problemId: "p_山川",
        reviewedAt: now,
        score: 98,
        passed: true,
        overridden: false,
        rating: 3,
      }
    );
    repo.saveReview(
      {
        char: "川",
        due: now + 60_000,
        stability: 1,
        difficulty: 7,
        elapsedDays: 0,
        scheduledDays: 1,
        learningStep: 0,
        reps: 2,
        lapses: 1,
        state: 3,
        lastReview: now,
        updatedAt: now,
      },
      {
        id: "r2",
        char: "川",
        problemId: "p_山川",
        reviewedAt: now,
        score: 20,
        passed: false,
        overridden: false,
        rating: 1,
      }
    );

    const stats = repo.getGradeStudyStats([1, 2, 5]);
    expect(stats[0]).toEqual({
      grade: 1,
      totalKanji: 2,
      learnedCount: 2,
      masteredCount: 1,
      weakCount: 1,
      reviewAttempts: 2,
      reviewPassed: 1,
      testAttempts: 2,
      testPassed: 1,
    });
    expect(stats[1]).toEqual({
      grade: 2,
      totalKanji: 0,
      learnedCount: 0,
      masteredCount: 0,
      weakCount: 0,
      reviewAttempts: 0,
      reviewPassed: 0,
      testAttempts: 0,
      testPassed: 0,
    });
    expect(stats[2]).toEqual({
      grade: 5,
      totalKanji: 1,
      learnedCount: 0,
      masteredCount: 0,
      weakCount: 0,
      reviewAttempts: 0,
      reviewPassed: 0,
      testAttempts: 1,
      testPassed: 1,
    });

    const sessions = repo.listRecentTestSessions(5);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toEqual({
      sessionId: "sess-2",
      testedAt: now + 10_000,
      totalChars: 1,
      passedChars: 1,
      grades: [5],
    });
    expect(sessions[1]).toEqual({
      sessionId: "sess-1",
      testedAt: now + 1000,
      totalChars: 2,
      passedChars: 1,
      grades: [1],
    });

    // バックアップで testLogs が保持・リセット・復元される
    const backup = repo.exportBackup();
    expect(backup.testLogs).toHaveLength(3);

    repo.resetLearningHistory();
    expect(repo.listRecentTestSessions(5)).toHaveLength(0);

    // 旧形式バックアップ（testLogs なし）でも例外が出ない
    const legacyBackup = { ...backup };
    delete legacyBackup.testLogs;
    repo.importBackup(legacyBackup);
    expect(repo.listRecentTestSessions(5)).toHaveLength(0);

    // 新形式バックアップで復元される
    repo.importBackup(backup);
    expect(repo.listRecentTestSessions(5)).toHaveLength(2);
  });

  it("listKanjiCatalog が対象学年に絞って熟語・問題数・正答集計を返し、listRetentionRows もチャンク取得できる", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.upsertKanji({
      char: "日",
      grade: 1,
      strokeCount: 4,
      onYomi: ["ニチ"],
      kunYomi: ["ひ"],
    });
    repo.upsertKanji({
      char: "本",
      grade: 1,
      strokeCount: 5,
      onYomi: ["ホン"],
      kunYomi: ["もと"],
    });
    repo.upsertKanji({
      char: "修",
      grade: 5,
      strokeCount: 10,
      onYomi: ["シュウ"],
      kunYomi: ["おさ.める"],
    });
    repo.upsertProblem({
      id: "p_g1_1",
      word: "日本",
      reading: "にほん",
      targetKanjis: ["日", "本"],
      sentenceBefore: "",
      sentenceTarget: "日本",
      sentenceAfter: "の冬。",
      grade: 1,
      source: "custom",
    });
    repo.upsertProblem({
      id: "p_g5_1",
      word: "修理",
      reading: "しゅうり",
      targetKanjis: ["修"],
      sentenceBefore: "",
      sentenceTarget: "修理",
      sentenceAfter: "する。",
      grade: 5,
      source: "custom",
    });

    const now = 1_700_000_000_000;
    repo.saveReview(
      {
        char: "日",
        due: now + 86_400_000,
        stability: 1,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 1,
        learningStep: 1,
        reps: 1,
        lapses: 0,
        state: 2,
        lastReview: now,
        updatedAt: now,
      },
      {
        id: "r1",
        char: "日",
        problemId: "p_g1_1",
        reviewedAt: now,
        score: 95,
        passed: true,
        overridden: false,
        rating: 3,
      }
    );
    repo.saveReview(
      {
        char: "修",
        due: now + 86_400_000,
        stability: 1,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 1,
        learningStep: 1,
        reps: 1,
        lapses: 1,
        state: 1,
        lastReview: now,
        updatedAt: now,
      },
      {
        id: "r2",
        char: "修",
        problemId: "p_g5_1",
        reviewedAt: now,
        score: 30,
        passed: false,
        overridden: false,
        rating: 1,
      }
    );

    const g1Catalog = repo.listKanjiCatalog([1]);
    expect(g1Catalog.map((k) => k.char)).toEqual(["日", "本"]);
    expect(g1Catalog[0].sampleWords).toEqual(["日本"]);
    expect(g1Catalog[0].problemCount).toBe(1);
    expect(g1Catalog[0].totalReviews).toBe(1);
    expect(g1Catalog[0].passedCount).toBe(1);
    expect(g1Catalog[1].sampleWords).toEqual(["日本"]);
    expect(g1Catalog[1].problemCount).toBe(1);
    expect(g1Catalog[1].totalReviews).toBe(0);

    const retention = repo.listRetentionRows();
    const byChar = new Map(retention.map((r) => [r.card.char, r.sampleWords]));
    expect(byChar.get("日")).toEqual(["日本"]);
    expect(byChar.get("修")).toEqual(["修理"]);
  });

  it("漢検モードで中学・常用(grade=8)が 4級(40) と 2級(20) に分離して集計・抽出される", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.bulkLoadMaster(
      [
        {
          char: "握",
          grade: 8,
          kankenLevel: 40,
          strokeCount: 12,
          onYomi: ["アク"],
          kunYomi: ["にぎ.る"],
        },
        {
          char: "串",
          grade: 8,
          kankenLevel: 20,
          strokeCount: 7,
          onYomi: ["カン"],
          kunYomi: ["くし"],
        },
      ],
      [
        {
          id: "p_k4",
          word: "握手",
          reading: "あくしゅ",
          targetKanjis: ["握"],
          sentenceBefore: "",
          sentenceTarget: "握手",
          sentenceAfter: "する。",
          grade: 8,
          kankenLevel: 40,
          source: "custom",
        },
        {
          id: "p_k2",
          word: "串焼",
          reading: "くしやき",
          targetKanjis: ["串"],
          sentenceBefore: "",
          sentenceTarget: "串焼",
          sentenceAfter: "を食う。",
          grade: 8,
          kankenLevel: 20,
          source: "custom",
        },
      ],
      "kanken-test"
    );

    const defaults = repo.loadSettings();
    expect(defaults.scopeMode).toBe("grade");
    expect(defaults.targetKankenLevels).toEqual([70, 60, 50, 40, 30, 25, 20]);

    repo.saveSettings({
      ...defaults,
      scopeMode: "kanken",
      targetGrades: [4, 5],
      targetKankenLevels: [40],
    });
    const reloaded = repo.loadSettings();
    expect(reloaded.scopeMode).toBe("kanken");
    expect(reloaded.targetGrades).toEqual([4, 5]);
    expect(reloaded.targetKankenLevels).toEqual([40]);

    expect(repo.getGradeProgress([40, 20], "kanken")).toEqual([
      { grade: 40, learned: 0, total: 1 },
      { grade: 20, learned: 0, total: 1 },
    ]);
    expect(repo.findNewProblems([40], 10, "kanken").map((p) => p.id)).toEqual([
      "p_k4",
    ]);
    expect(repo.listKanjiCatalog([40], "kanken").map((k) => k.char)).toEqual([
      "握",
    ]);
    expect(repo.listKanjiCatalog([20], "kanken").map((k) => k.char)).toEqual([
      "串",
    ]);

    const now = 1_700_000_000_000;
    repo.saveTestLog({
      id: "tl1",
      sessionId: "s-kanken",
      char: "握",
      problemId: "p_k4",
      testedAt: now,
      score: 90,
      passed: true,
      overridden: false,
    });
    repo.saveTestLog({
      id: "tl2",
      sessionId: "s-kanken",
      char: "串",
      problemId: "p_k2",
      testedAt: now,
      score: 20,
      passed: false,
      overridden: false,
    });

    const sessions = repo.listRecentTestSessions(5, "kanken");
    expect(sessions[0].grades).toEqual([40, 20]);

    const stats = repo.getGradeStudyStats([40, 20], "kanken");
    expect(stats[0]).toMatchObject({
      grade: 40,
      totalKanji: 1,
      testAttempts: 1,
      testPassed: 1,
    });
    expect(stats[1]).toMatchObject({
      grade: 20,
      totalKanji: 1,
      testAttempts: 1,
      testPassed: 0,
    });
  });

  it("旧スキーマDB（kanken_level / definition / learning_step 未追加）を開いてもエラーなく移行できる", async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.run(`
      CREATE TABLE kanji(
        char         TEXT PRIMARY KEY,
        grade        INTEGER NOT NULL,
        stroke_count INTEGER NOT NULL,
        freq         INTEGER,
        on_yomi      TEXT NOT NULL DEFAULT '',
        kun_yomi     TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE problems(
        id              TEXT PRIMARY KEY,
        word            TEXT NOT NULL,
        reading         TEXT NOT NULL,
        sentence_before TEXT NOT NULL,
        sentence_target TEXT NOT NULL,
        sentence_after  TEXT NOT NULL,
        grade           INTEGER NOT NULL,
        source          TEXT NOT NULL DEFAULT 'tatoeba'
      );
      CREATE TABLE kanji_cards(
        char           TEXT PRIMARY KEY,
        due            INTEGER NOT NULL,
        stability      REAL NOT NULL DEFAULT 0,
        difficulty     REAL NOT NULL DEFAULT 0,
        elapsed_days   INTEGER NOT NULL DEFAULT 0,
        scheduled_days INTEGER NOT NULL DEFAULT 0,
        reps           INTEGER NOT NULL DEFAULT 0,
        lapses         INTEGER NOT NULL DEFAULT 0,
        state          INTEGER NOT NULL DEFAULT 0,
        last_review    INTEGER,
        updated_at     INTEGER NOT NULL
      );
      INSERT INTO kanji(char, grade, stroke_count) VALUES ('握', 8, 12);
    `);

    expect(() => applySchemaAndMigrations(db)).not.toThrow();

    const repo = new SqliteStudyRepository(db);
    repo.bulkLoadMaster(
      [
        {
          char: "握",
          grade: 8,
          kankenLevel: 40,
          strokeCount: 12,
          onYomi: ["アク"],
          kunYomi: ["にぎ.る"],
        },
      ],
      [
        {
          id: "p_mig",
          word: "握手",
          reading: "あくしゅ",
          targetKanjis: ["握"],
          sentenceBefore: "",
          sentenceTarget: "握手",
          sentenceAfter: "する。",
          definition: "手を取り合うこと",
          grade: 8,
          kankenLevel: 40,
          source: "custom",
        },
      ],
      "joyo-v4"
    );

    expect(repo.listKanjiCatalog([40], "kanken").map((k) => k.char)).toEqual([
      "握",
    ]);
  });
});