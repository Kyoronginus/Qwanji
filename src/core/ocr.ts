export interface OcrCandidate {
  text: string;
  score?: number;
}

/**
 * 手書き単文字では漢字と視覚的に区別がつかないカタカナ・記号の正規化表。
 * ML Kit (ja) は「二」をカタカナ「ニ」、「口」を「ロ」として1位に返すことが多いため、
 * 漢字限定フィルタの前に同形字を対応する漢字へ統一する。
 */
const HOMOGLYPH_TO_KANJI: Record<string, string> = {
  ニ: "二",
  ﾆ: "二",
  "=": "二",
  "＝": "二",
  カ: "力",
  ｶ: "力",
  ロ: "口",
  ﾛ: "口",
  エ: "工",
  ｴ: "工",
  タ: "夕",
  ﾀ: "夕",
  ハ: "八",
  ﾊ: "八",
  ー: "一",
  ｰ: "一",
  "―": "一",
  "─": "一",
  "−": "一",
  "-": "一",
  "－": "一",
  "+": "十",
  "＋": "十",
};

const KANGXI_OR_COMPAT_RE = /^[\u2F00-\u2FDF\uF900-\uFAFF]$/;
const SINGLE_KANJI_RE = /^[\u4E00-\u9FFF\u3400-\u4DBF]$/;

/**
 * 1文字のOCR候補テキストを漢字へ正規化する。
 * 漢字以外（ひらがな・非同形カタカナ・英数字・記号・複数文字）は null を返す。
 */
export function normalizeKanjiCandidate(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (trimmed.length !== 1) return null;

  const mapped = HOMOGLYPH_TO_KANJI[trimmed];
  if (mapped) return mapped;

  const normalized = KANGXI_OR_COMPAT_RE.test(trimmed)
    ? trimmed.normalize("NFKC")
    : trimmed;

  return SINGLE_KANJI_RE.test(normalized) ? normalized : null;
}

/**
 * ML Kit の候補リストから漢字以外を除外し、同形字正規化後の重複を除いて順位順に返す。
 */
export function filterKanjiCandidates<T extends OcrCandidate>(
  candidates: T[]
): Array<OcrCandidate> {
  const seen = new Set<string>();
  const filtered: OcrCandidate[] = [];

  for (const cand of candidates) {
    const kanji = normalizeKanjiCandidate(cand.text);
    if (!kanji || seen.has(kanji)) continue;
    seen.add(kanji);
    filtered.push({ text: kanji, score: cand.score });
  }

  return filtered;
}
