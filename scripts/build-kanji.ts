import { mkdir, writeFile } from "node:fs/promises";
import { svgPathProperties } from "svg-path-properties";
import type { KanjiStrokes, Point } from "../src/core/types.ts";

// 似ていて間違いやすいペア + 小4〜常用漢字のサンプル
const SAMPLE_KANJI = [
  "大", "犬", "未", "末", "日", "目",
  "修", "正", "確", "認", "愛", "案",
];

const SAMPLES_PER_STROKE = 16;
const KANJIVG_VIEWBOX = 109;

function toKanjiVGCode(char: string): string {
  return char.codePointAt(0)!.toString(16).padStart(5, "0");
}

function extractPathDs(svgText: string): string[] {
  // KanjiVG の各画は <path id="kvg:XXXXX-s1" ... d="..." /> 形式
  const regex = /<path\b[^>]*\bid="kvg:[^"]+-s\d+"[^>]*\bd="([^"]+)"/g;
  const ds: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(svgText)) !== null) {
    ds.push(match[1]);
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

async function main() {
  const result: Record<string, KanjiStrokes> = {};

  for (const char of SAMPLE_KANJI) {
    const code = toKanjiVGCode(char);
    const url = `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${code}.svg`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${char} (${code}): ${res.status}`);
    }
    const svg = await res.text();
    const ds = extractPathDs(svg);
    result[char] = {
      char,
      strokes: ds.map(samplePath),
    };
    console.log(`Processed ${char}: ${ds.length} strokes`);
  }

  await mkdir("public/data/strokes", { recursive: true });
  await writeFile(
    "public/data/strokes/sample.json",
    JSON.stringify(result),
    "utf-8"
  );
  console.log("Saved public/data/strokes/sample.json");
}

main();