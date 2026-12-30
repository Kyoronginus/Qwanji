
import initSqlJs from "sql.js";
import { describe, expect, it } from "vitest";
import { applySchemaAndMigrations, openMemoryDatabase } from "./sqlite";
import { SqliteStudyRepository } from "./repository";
import { planDailyDrill } from "../core/session";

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
    const newProblems = repo.findNewProblems([60], 10);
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
      targetGrades: [70, 60],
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
      targetGrades: [70, 60],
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

    const catalog = repo.listKanjiCatalog([60]);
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

    const stats = repo.getGradeStudyStats([100, 90, 60]);
    expect(stats[0]).toEqual({
      grade: 100,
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
      grade: 90,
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
      grade: 60,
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
      grades: [60],
    });
    expect(sessions[1]).toEqual({
      sessionId: "sess-1",
      testedAt: now + 1000,
      totalChars: 2,
      passedChars: 1,
      grades: [100],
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

    const g1Catalog = repo.listKanjiCatalog([100]);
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

  it("統一10段階コードで中学基礎(40)と高校発展(20)が分離集計され、旧targetGradesも自動移行される", async () => {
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
      "levels-test"
    );

    const defaults = repo.loadSettings();
    expect(defaults.targetGrades).toEqual([70, 60, 50, 40, 30, 25, 20]);

    // 旧形式 settings（targetGrades: [4, 5, 6, 8]）が 10 段階へ自動展開される
    repo.setSetting(
      "app_settings",
      JSON.stringify({ targetGrades: [4, 5, 6, 8] })
    );
    expect(repo.loadSettings().targetGrades).toEqual([
      70, 60, 50, 40, 30, 25, 20,
    ]);

    expect(repo.getGradeProgress([40, 20])).toEqual([
      { grade: 40, learned: 0, total: 1 },
      { grade: 20, learned: 0, total: 1 },
    ]);
    expect(repo.findNewProblems([40], 10).map((p) => p.id)).toEqual(["p_k4"]);
    expect(repo.listKanjiCatalog([40]).map((k) => k.char)).toEqual(["握"]);
    expect(repo.listKanjiCatalog([20]).map((k) => k.char)).toEqual(["串"]);

    const now = 1_700_000_000_000;
    repo.saveTestLog({
      id: "tl1",
      sessionId: "s-levels",
      char: "握",
      problemId: "p_k4",
      testedAt: now,
      score: 90,
      passed: true,
      overridden: false,
    });
    repo.saveTestLog({
      id: "tl2",
      sessionId: "s-levels",
      char: "串",
      problemId: "p_k2",
      testedAt: now,
      score: 20,
      passed: false,
      overridden: false,
    });

    const sessions = repo.listRecentTestSessions(5);
    expect(sessions[0].grades).toEqual([40, 20]);

    const stats = repo.getGradeStudyStats([40, 20]);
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

    expect(repo.listKanjiCatalog([40]).map((k) => k.char)).toEqual([
      "握",
    ]);
  });

  it("出題範囲フィルタが dueCardsCount / countWeakKanji / findDueProblems / findWeakProblems に効き、learnedCardsCount は全範囲を維持する", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.bulkLoadMaster(
      [
        {
          char: "修",
          grade: 5,
          kankenLevel: 60,
          strokeCount: 10,
          onYomi: ["シュウ"],
          kunYomi: [],
        },
        {
          char: "串",
          grade: 8,
          kankenLevel: 20,
          strokeCount: 7,
          onYomi: ["カン"],
          kunYomi: [],
        },
      ],
      [
        {
          id: "p_修",
          word: "修",
          reading: "しゅう",
          targetKanjis: ["修"],
          sentenceBefore: "",
          sentenceTarget: "修",
          sentenceAfter: "",
          grade: 5,
          kankenLevel: 60,
          source: "custom",
        },
        {
          id: "p_串",
          word: "串",
          reading: "くし",
          targetKanjis: ["串"],
          sentenceBefore: "",
          sentenceTarget: "串",
          sentenceAfter: "",
          grade: 8,
          kankenLevel: 20,
          source: "custom",
        },
      ],
      "scope-filter-test"
    );

    const now = 1_700_000_000_000;
    for (const [char, problemId] of [
      ["修", "p_修"],
      ["串", "p_串"],
    ] as const) {
      repo.saveReview(
        {
          char,
          due: now - 1000,
          stability: 1,
          difficulty: 5,
          elapsedDays: 0,
          scheduledDays: 1,
          learningStep: 0,
          reps: 2,
          lapses: 1,
          state: 3,
          lastReview: now - 5000,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          char,
          problemId,
          reviewedAt: now - 5000,
          score: 30,
          passed: false,
          overridden: false,
          rating: 1,
        }
      );
    }

    const summary = repo.getDashboardSummary(now, [60]);
    expect(summary.dueCardsCount).toBe(1);
    expect(summary.learnedCardsCount).toBe(2);
    expect(repo.countWeakKanji([60])).toBe(1);
    expect(repo.countWeakKanji()).toBe(2);
    expect(repo.findDueProblems(now, 10, "easiest_first", [60]).map((p) => p.word)).toEqual(["修"]);
    expect(repo.findWeakProblems(10, [60]).map((p) => p.word)).toEqual(["修"]);
    expect(repo.findDueProblems(now, 10, "easiest_first", [])).toEqual([]);
    expect(repo.findWeakProblems(10, [])).toEqual([]);
    expect(repo.countWeakKanji([])).toBe(0);
    expect(repo.getDashboardSummary(now, []).dueCardsCount).toBe(0);
    expect(repo.getDashboardSummary(now, []).learnedCardsCount).toBe(2);
  });

  it("複合熟語の相方漢字が範囲外の場合、範囲内の熟語を優先し、範囲内に無ければフォールバックする", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    repo.bulkLoadMaster(
      [
        { char: "握", grade: 8, kankenLevel: 40, strokeCount: 12, onYomi: ["アク"], kunYomi: [] },
        { char: "手", grade: 1, kankenLevel: 100, strokeCount: 4, onYomi: ["シュ"], kunYomi: [] },
        { char: "孤", grade: 8, kankenLevel: 40, strokeCount: 9, onYomi: ["コ"], kunYomi: [] },
        { char: "串", grade: 8, kankenLevel: 20, strokeCount: 7, onYomi: ["カン"], kunYomi: [] },
      ],
      [
        {
          id: "p_in_scope",
          word: "握手",
          reading: "あくしゅ",
          targetKanjis: ["握", "手"],
          sentenceBefore: "",
          sentenceTarget: "握手",
          sentenceAfter: "",
          grade: 8,
          kankenLevel: 40,
          source: "custom",
        },
        {
          id: "p_out_partner",
          word: "握串",
          reading: "あくかん",
          targetKanjis: ["握", "串"],
          sentenceBefore: "",
          sentenceTarget: "握串",
          sentenceAfter: "",
          grade: 8,
          kankenLevel: 20,
          source: "custom",
        },
        {
          id: "p_fallback_only",
          word: "孤串",
          reading: "こかん",
          targetKanjis: ["孤", "串"],
          sentenceBefore: "",
          sentenceTarget: "孤串",
          sentenceAfter: "",
          grade: 8,
          kankenLevel: 20,
          source: "custom",
        },
      ],
      "partner-fallback-test"
    );

    const now = 1_700_000_000_000;
    for (const [char, problemId] of [
      ["握", "p_in_scope"],
      ["孤", "p_fallback_only"],
    ] as const) {
      repo.saveReview(
        {
          char,
          due: now - 1000,
          stability: 1,
          difficulty: 5,
          elapsedDays: 0,
          scheduledDays: 1,
          learningStep: 0,
          reps: 2,
          lapses: 1,
          state: 3,
          lastReview: now - 5000,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          char,
          problemId,
          reviewedAt: now - 5000,
          score: 25,
          passed: false,
          overridden: false,
          rating: 1,
        }
      );
    }

    const levels = [100, 40];
    for (let i = 0; i < 10; i++) {
      const due = repo.findDueProblems(now, 10, "easiest_first", levels);
      const dueFirstForNigiru = due.find((p) => p.targetKanjis.includes("握"));
      expect(dueFirstForNigiru?.word).toBe("握手");
      expect(due.some((p) => p.word === "孤串")).toBe(true);

      const weak = repo.findWeakProblems(10, levels);
      const weakFirstForNigiru = weak.find((p) => p.targetKanjis.includes("握"));
      expect(weakFirstForNigiru?.word).toBe("握手");
      expect(weak.some((p) => p.word === "孤串")).toBe(true);
    }
  });

  it("1字が多数の熟語を持っていても findDueProblems / findWeakProblems が LIMIT を独占せず全漢字を拾う", async () => {
    const db = await openMemoryDatabase();
    const repo = new SqliteStudyRepository(db);

    const kanjiMeta = [
      "漢",
      "甲",
      "乙",
      "丙",
      "丁",
      "戊",
      "己",
      "庚",
      "辛",
      "壬",
      "癸",
    ].map((char) => ({
      char,
      grade: 5,
      kankenLevel: 60,
      strokeCount: 8,
      onYomi: [],
      kunYomi: [],
    }));

    const problems = [];
    // 1字（「漢」）に30熟語を紐づけ
    for (let i = 0; i < 30; i++) {
      problems.push({
        id: `p_heavy_${i}`,
        word: `漢${i}`,
        reading: `かん${i}`,
        targetKanjis: ["漢"],
        sentenceBefore: "",
        sentenceTarget: `漢${i}`,
        sentenceAfter: "",
        grade: 5,
        kankenLevel: 60,
        source: "custom" as const,
      });
    }
    // 他10字に各2熟語ずつ
    const otherChars = kanjiMeta.slice(1).map((k) => k.char);
    for (const ch of otherChars) {
      for (let i = 0; i < 2; i++) {
        problems.push({
          id: `p_${ch}_${i}`,
          word: `${ch}${i}`,
          reading: `よみ${i}`,
          targetKanjis: [ch],
          sentenceBefore: "",
          sentenceTarget: `${ch}${i}`,
          sentenceAfter: "",
          grade: 5,
          kankenLevel: 60,
          source: "custom" as const,
        });
      }
    }
    // 新出候補も10件追加
    for (let i = 0; i < 10; i++) {
      const ch = String.fromCodePoint(0x65e5 + i);
      kanjiMeta.push({
        char: ch,
        grade: 5,
        kankenLevel: 60,
        strokeCount: 6,
        onYomi: [],
        kunYomi: [],
      });
      problems.push({
        id: `p_new_${i}`,
        word: `新${ch}`,
        reading: `しん${i}`,
        targetKanjis: [ch],
        sentenceBefore: "",
        sentenceTarget: `新${ch}`,
        sentenceAfter: "",
        grade: 5,
        kankenLevel: 60,
        source: "custom" as const,
      });
    }

    repo.bulkLoadMaster(kanjiMeta, problems, "starvation-test");

    const now = 1_700_000_000_000;
    // 「漢」を最も復習優先度が高い due / lapses にしても他10字を潰さない
    repo.saveReview(
      {
        char: "漢",
        due: now - 100,
        stability: 1,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 1,
        learningStep: 0,
        reps: 2,
        lapses: 5,
        state: 3,
        lastReview: now - 1000,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        char: "漢",
        problemId: "p_heavy_0",
        reviewedAt: now - 1000,
        score: 20,
        passed: false,
        overridden: false,
        rating: 1,
      }
    );
    otherChars.forEach((ch, idx) => {
      repo.saveReview(
        {
          char: ch,
          due: now - 10_000 - idx * 1000,
          stability: 1,
          difficulty: 5,
          elapsedDays: 0,
          scheduledDays: 1,
          learningStep: 0,
          reps: 2,
          lapses: 1,
          state: 3,
          lastReview: now - 20_000,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          char: ch,
          problemId: `p_${ch}_0`,
          reviewedAt: now - 20_000,
          score: 30,
          passed: false,
          overridden: false,
          rating: 1,
        }
      );
    });

    const duePicked = repo.findDueProblems(now, 15, "easiest_first", [60]);
    const dueChars = new Set(duePicked.flatMap((p) => p.targetKanjis));
    expect(dueChars.size).toBe(11);

    const weakPicked = repo.findWeakProblems(15, [60]);
    const weakChars = new Set(weakPicked.flatMap((p) => p.targetKanjis));
    expect(weakChars.size).toBe(11);

    for (const [targetCount, expectedReview] of [
      [5, 5],
      [10, 10],
      [20, 11],
    ] as const) {
      const poolSize = Math.max(targetCount * 4, 40);
      const plan = planDailyDrill({
        dueProblems: repo.findDueProblems(now, poolSize, "easiest_first", [60]),
        newProblems: repo.findNewProblems([60], poolSize),
        targetCount,
      });
      expect(plan.reviewCount).toBe(expectedReview);
    }
  });
});