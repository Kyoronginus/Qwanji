
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { svgPathProperties } from "svg-path-properties";
import type { KanjiMeta, KanjiStrokes, Point } from "../src/core/types.ts";

const SAMPLES_PER_STROKE = 16;
const KANJIVG_VIEWBOX = 109;
const JOYO_GRADES = new Set([1, 2, 3, 4, 5, 6, 8]);

function toKanjiVGCode(char: string): string {
  return char.codePointAt(0)!.toString(16).padStart(5, "0");
}

function extractPathDs(svgText: string): string[] {
  const regex = /<path\b[^>]*\bid="kvg:[^"]+-s\d+"[^>]*\bd="([^"]+)"/g;
  const ds: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(svgText)) !== null) {
    ds.push(m[1]);
  }
  return ds;
}

function samplePath(d: string): Point[] {
  const props = new svgPathProperties(d);
  const totalLen = props.getTotalLength();
  const points: Point[] = [];
  for (let i = 0; i < SAMPLES_PER_STROKE; i++) {
    const dist = totalLen === 0 ? 0 : (totalLen * i) / (SAMPLES_PER_STROKE - 1);
    const pt = props.getPointAtLength(dist);
    points.push([
      Math.round((pt.x / KANJIVG_VIEWBOX) * 100),
      Math.round((pt.y / KANJIVG_VIEWBOX) * 100),
    ]);
  }
  return points;
}

function parseKanjidic2(xml: string): KanjiMeta[] {
  const list: KanjiMeta[] = [];
  const blocks = xml.split("<character>").slice(1);

  for (const block of blocks) {
    const gradeMatch = block.match(/<grade>(\d+)<\/grade>/);
    if (!gradeMatch) continue;
    const grade = Number(gradeMatch[1]);
    if (!JOYO_GRADES.has(grade)) continue;

    const charMatch = block.match(/<literal>(.+?)<\/literal>/);
    const strokeMatch = block.match(/<stroke_count>(\d+)<\/stroke_count>/);
    if (!charMatch || !strokeMatch) continue;

    const freqMatch = block.match(/<freq>(\d+)<\/freq>/);
    const onYomi = [...block.matchAll(/<reading r_type="ja_on">([^<]+)<\/reading>/g)].map(
      (m) => m[1]
    );
    const kunYomi = [...block.matchAll(/<reading r_type="ja_kun">([^<]+)<\/reading>/g)].map(
      (m) => m[1]
    );

    list.push({
      char: charMatch[1],
      grade,
      strokeCount: Number(strokeMatch[1]),
      freq: freqMatch ? Number(freqMatch[1]) : undefined,
      onYomi,
      kunYomi,
    });
  }
  return list;
}

async function main() {
  const gz = await readFile(".cache/raw/kanjidic2.xml.gz");
  const xml = gunzipSync(gz).toString("utf-8");
  const kanjiList = parseKanjidic2(xml);

  const strokesMap: Record<string, KanjiStrokes> = {};
  let missingSvg = 0;

  for (const k of kanjiList) {
    const code = toKanjiVGCode(k.char);
    const svgPath = `.cache/raw/kanjivg/kanji/${code}.svg`;
    if (!existsSync(svgPath)) {
      missingSvg++;
      continue;
    }
    const svg = await readFile(svgPath, "utf-8");
    const ds = extractPathDs(svg);
    strokesMap[k.char] = {
      char: k.char,
      strokes: ds.map(samplePath),
    };
  }

  await mkdir("public/data/strokes", { recursive: true });
  await writeFile("public/data/kanji-meta.json", JSON.stringify(kanjiList), "utf-8");
  await writeFile(
    "public/data/strokes/joyo.json",
    JSON.stringify(strokesMap),
    "utf-8"
  );

  console.log(
    `常用漢字: ${kanjiList.length}字 / ストローク生成: ${Object.keys(strokesMap).length}字 (SVG欠損: ${missingSvg})`
  );
}

main();