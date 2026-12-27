import type { AppSettings, KanjiCard, ReviewLog } from "../core/types";

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  cards: KanjiCard[];
  reviewLogs: ReviewLog[];
}

export function downloadBackupJson(payload: BackupPayload): void {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `qwanji-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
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
