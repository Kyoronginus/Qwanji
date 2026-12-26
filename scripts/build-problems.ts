import { readFile, writeFile } from "node:fs/promises";
import type { KanjiMeta, Problem } from "../src/core/types.ts";

const KANJI_RUN_REGEX = /[\u4e00-\u9fff]+/g;
const MAX_PROBLEMS_PER_WORD = 2;
const TARGET_PROBLEMS_PER_KANJI = 2;

async function loadYomiMap(): Promise<Map<string, Set<string>>> {
  const text = await readFile(".cache/raw/yomi.csv", "utf-8");
  const map = new Map<string, Set<string>>();
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const [word, ...readings] = line.split(",");
    if (!word || readings.length === 0) continue;
    let set = map.get(word);
    if (!set) {
      set = new Set();
      map.set(word, set);
    }
    for (const r of readings) {
      if (r) set.add(r);
    }
  }
  return map;
}

async function loadVocabFreq(): Promise<Map<string, number>> {
  const freqMap = new Map<string, number>();
  // graded-vocab-ja の 1.csv 〜 10.csv をまとめて読み、頻度が高い語を優先する
  for (let i = 1; i <= 10; i++) {
    const text = await readFile(`.cache/raw/graded-vocab-ja/dist/${i}.csv`, "utf-8");
    for (const line of text.split(/\r?\n/)) {
      if (!line) continue;
      const [word, countStr] = line.split(",");
      const count = Number(countStr);
      if (!word || Number.isNaN(count)) continue;
      const prev = freqMap.get(word) ?? 0;
      if (count > prev) freqMap.set(word, count);
    }
  }
  return freqMap;
}

async function main() {
  const kanjiList = JSON.parse(
    await readFile("public/data/kanji-meta.json", "utf-8")
  ) as KanjiMeta[];
  const kanjiGradeMap = new Map<string, number>(
    kanjiList.map((k) => [k.char, k.grade])
  );

  const [yomiMap, vocabFreq] = await Promise.all([loadYomiMap(), loadVocabFreq()]);

  // 2〜3文字の純粋な常用漢字熟語 かつ 読みが1通りに確定する語だけ候補にする
  const validWords = new Map<string, { reading: string; grade: number; freq: number }>();
  for (const [word, freq] of vocabFreq.entries()) {
    const chars = Array.from(word);
    if (chars.length < 2 || chars.length > 3) continue;
    if (!chars.every((c) => kanjiGradeMap.has(c))) continue;

    const readings = yomiMap.get(word);
    if (!readings || readings.size !== 1) continue;
    const reading = [...readings][0];
    // 読みがひらがな・カタカナのみか簡易チェック
    if (!/^[ぁ-んァ-ヶー]+$/.test(reading)) continue;

    const grade = Math.max(...chars.map((c) => kanjiGradeMap.get(c)!));
    validWords.set(word, { reading, grade, freq });
  }

  console.log(`候補熟語数: ${validWords.size}`);

  // Tatoeba から各熟語ごとに例文を収集
  const sentencesByWord = new Map<string, string[]>();
  const tsv = await readFile(".cache/raw/jpn_sentences.tsv", "utf-8");

  for (const line of tsv.split(/\r?\n/)) {
    const parts = line.split("\t");
    if (parts.length < 3) continue;
    const sentence = parts[2].trim();
    if (sentence.length < 10 || sentence.length > 42) continue;

    const runs = sentence.match(KANJI_RUN_REGEX);
    if (!runs) continue;

    // 同じ熟語が文中に2回出る場合は置換が曖昧になるため除外
    const runCounts = new Map<string, number>();
    for (const r of runs) runCounts.set(r, (runCounts.get(r) ?? 0) + 1);

    for (const [run, count] of runCounts.entries()) {
      if (count !== 1) continue;
      if (!validWords.has(run)) continue;
      let list = sentencesByWord.get(run);
      if (!list) {
        list = [];
        sentencesByWord.set(run, list);
      }
      if (list.length < MAX_PROBLEMS_PER_WORD) {
        list.push(sentence);
      }
    }
  }

  // 頻度順に並べつつ、全常用漢字をバランスよくカバーするように問題を選定
  const sortedWords = [...sentencesByWord.keys()].sort(
    (a, b) => validWords.get(b)!.freq - validWords.get(a)!.freq
  );

  const kanjiCoverage = new Map<string, number>();
  const problems: Problem[] = [];

  for (const word of sortedWords) {
    const chars = Array.from(word);
    const needsCoverage = chars.some(
      (c) => (kanjiCoverage.get(c) ?? 0) < TARGET_PROBLEMS_PER_KANJI
    );
    if (!needsCoverage) continue;

    const meta = validWords.get(word)!;
    const sentences = sentencesByWord.get(word)!;

    sentences.forEach((sentence, idx) => {
      const pos = sentence.indexOf(word);
      if (pos === -1) return;
      problems.push({
        id: `tatoeba_${word}_${idx + 1}`,
        word,
        reading: meta.reading,
        targetKanjis: chars,
        sentenceBefore: sentence.slice(0, pos),
        sentenceTarget: word,
        sentenceAfter: sentence.slice(pos + word.length),
        grade: meta.grade,
        source: "tatoeba",
      });
      for (const c of chars) {
        kanjiCoverage.set(c, (kanjiCoverage.get(c) ?? 0) + 1);
      }
    });
  }

  await writeFile("public/data/problems.json", JSON.stringify(problems), "utf-8");

  const coveredCount = kanjiCoverage.size;
  console.log(
    `生成問題数: ${problems.length}問 / カバー漢字数: ${coveredCount} / ${kanjiList.length}字`
  );
}

main();