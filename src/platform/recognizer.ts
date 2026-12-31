import { Capacitor, registerPlugin } from "@capacitor/core";
import type { InkPoint } from "../core/types";

export interface RecognizeCandidate {
  text: string;
  score?: number;
}

interface DigitalInkNativePlugin {
  ensureModel(options?: { languageTag?: string }): Promise<{ downloaded: boolean }>;
  recognize(options: {
    strokes: InkPoint[][];
    width: number;
    height: number;
    languageTag?: string;
  }): Promise<{ candidates: RecognizeCandidate[] }>;
}

const DigitalInk = registerPlugin<DigitalInkNativePlugin>("DigitalInk");

export function isMlKitAvailable(): boolean {
  const platform = Capacitor.getPlatform();
  return Capacitor.isNativePlatform() && (platform === "android" || platform === "ios");
}

export async function ensureJapaneseModel(): Promise<void> {
  if (!isMlKitAvailable()) return;
  await DigitalInk.ensureModel({ languageTag: "ja" });
}

export async function recognizeWithMlKit(
  strokes: InkPoint[][],
  width: number,
  height: number
): Promise<RecognizeCandidate[]> {
  if (!isMlKitAvailable()) {
    throw new Error("ML Kit Digital Ink is only available on Android/iOS native builds.");
  }
  const res = await DigitalInk.recognize({
    strokes,
    width,
    height,
    languageTag: "ja",
  });
  return res.candidates ?? [];
}
