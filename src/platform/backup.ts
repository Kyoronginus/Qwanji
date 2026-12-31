import { Capacitor, registerPlugin } from "@capacitor/core";
import type { AppSettings, KanjiCard, ReviewLog, TestLog } from "../core/types";

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  cards: KanjiCard[];
  reviewLogs: ReviewLog[];
  testLogs?: TestLog[];
}

export type BackupExportResult =
  | { method: "share"; fileName: string; cancelled: boolean }
  | { method: "download"; fileName: string };

interface BackupShareNativePlugin {
  shareJsonFile(options: {
    fileName: string;
    data: string;
    title?: string;
  }): Promise<{ fileName: string }>;
}

const BackupShare = registerPlugin<BackupShareNativePlugin>("BackupShare");

export async function exportBackupJson(
  payload: BackupPayload
): Promise<BackupExportResult> {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const fileName = `qwanji-backup-${dateStr}.json`;
  const jsonText = JSON.stringify(payload, null, 2);

  if (
    Capacitor.isNativePlatform() &&
    (Capacitor.getPlatform() === "android" || Capacitor.getPlatform() === "ios")
  ) {
    const res = await BackupShare.shareJsonFile({
      fileName,
      data: jsonText,
      title: "Qwanji 学習履歴バックアップ",
    });
    return { method: "share", fileName: res.fileName || fileName, cancelled: false };
  }

  const blob = new Blob([jsonText], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { method: "download", fileName };
}

export function parseBackupJson(rawText: string): BackupPayload {
  const parsed: unknown = JSON.parse(rawText);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("version" in parsed) ||
    (parsed as { version: unknown }).version !== 1 ||
    !Array.isArray((parsed as { cards?: unknown }).cards) ||
    !Array.isArray((parsed as { reviewLogs?: unknown }).reviewLogs)
  ) {
    throw new Error("バックアップJSONの形式が正しくありません。");
  }
  return parsed as BackupPayload;
}
