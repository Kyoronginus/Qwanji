import { useRef, useState } from "react";
import type React from "react";
import { formatGradeLabel } from "../core/format";
import type { AppSettings } from "../core/types";
import { downloadBackupJson, parseBackupJson } from "../platform/backup";
import type { BackupPayload } from "../platform/backup";
import styles from "./SettingsPage.module.css";

const ALL_GRADES = [1, 2, 3, 4, 5, 6, 8];
const NEW_LIMIT_OPTIONS = [3, 5, 10, 15];

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onExportBackup: () => BackupPayload;
  onImportBackup: (payload: BackupPayload) => Promise<{
    importedCards: number;
    importedLogs: number;
  }>;
  onResetHistory: () => Promise<void>;
  onBack: () => void;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetHistory,
  onBack,
}: SettingsPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleGrade = (grade: number) => {
    const exists = settings.targetGrades.includes(grade);
    // 最低1学年は残す
    if (exists && settings.targetGrades.length <= 1) return;
    const nextGrades = exists
      ? settings.targetGrades.filter((g) => g !== grade)
      : [...settings.targetGrades, grade].sort((a, b) => a - b);
    void onUpdateSettings({ ...settings, targetGrades: nextGrades });
  };

  const handleExport = () => {
    setError(null);
    const payload = onExportBackup();
    downloadBackupJson(payload);
    setStatus(
      `バックアップを書き出しました（カード ${payload.cards.length}件 / ログ ${payload.reviewLogs.length}件）`
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setStatus(null);
    try {
      const text = await file.text();
      const payload = parseBackupJson(text);
      const res = await onImportBackup(payload);
      setStatus(
        `復元しました（カード ${res.importedCards}件 / ログ ${res.importedLogs}件）`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleReset = async () => {
    const ok = window.confirm(
      "学習履歴（復習カードとログ）をすべて削除します。よろしいですか？"
    );
    if (!ok) return;
    setError(null);
    await onResetHistory();
    setStatus("学習履歴をリセットしました。");
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <button
          type="button"
          className={styles.backButton}
          onPointerDown={(e) => {
            e.preventDefault();
            onBack();
          }}
          onClick={(e) => {
            if (e.detail === 0) onBack();
          }}
        >
          ← ホーム
        </button>
        <h1 className={styles.title}>設定</h1>
      </header>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>出題する学年（複数選択）</h2>
        <div className={styles.chipRow}>
          {ALL_GRADES.map((g) => {
            const selected = settings.targetGrades.includes(g);
            return (
              <button
                key={g}
                type="button"
                className={`${styles.chip} ${selected ? styles.chipSelected : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  toggleGrade(g);
                }}
                onClick={(e) => {
                  if (e.detail === 0) toggleGrade(g);
                }}
              >
                {formatGradeLabel(g)}
              </button>
            );
          })}
        </div>
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>1セッションの新規出題上限</h2>
        <div className={styles.chipRow}>
          {NEW_LIMIT_OPTIONS.map((n) => {
            const selected = settings.dailyNewLimit === n;
            return (
              <button
                key={n}
                type="button"
                className={`${styles.chip} ${selected ? styles.chipSelected : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  void onUpdateSettings({ ...settings, dailyNewLimit: n });
                }}
                onClick={(e) => {
                  if (e.detail === 0) {
                    void onUpdateSettings({ ...settings, dailyNewLimit: n });
                  }
                }}
              >
                {n}問
              </button>
            );
          })}
        </div>
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>書き取りデフォルト設定</h2>
        <label className={styles.toggleRow}>
          <span>ペン専用モード（手のひら誤爆防止）</span>
          <input
            type="checkbox"
            checked={settings.penOnlyMode}
            onChange={(e) => {
              void onUpdateSettings({ ...settings, penOnlyMode: e.target.checked });
            }}
          />
        </label>
        <label className={styles.toggleRow}>
          <span>薄いお手本ガイドを最初から表示</span>
          <input
            type="checkbox"
            checked={settings.showGuide}
            onChange={(e) => {
              void onUpdateSettings({ ...settings, showGuide: e.target.checked });
            }}
          />
        </label>
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>データ管理・バックアップ</h2>
        <p className={styles.note}>
          学習履歴はこの端末内の SQLite に保存されています。端末変更やアプリ再インストール前に JSON でバックアップできます。
        </p>
        <div className={styles.actionRow}>
          <button
            type="button"
            className={styles.button}
            onPointerDown={(e) => {
              e.preventDefault();
              handleExport();
            }}
            onClick={(e) => {
              if (e.detail === 0) handleExport();
            }}
          >
            JSON エクスポート
          </button>

          <button
            type="button"
            className={styles.button}
            onClick={() => fileInputRef.current?.click()}
          >
            JSON インポート
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={(e) => {
              void handleFileChange(e);
            }}
          />

          <button
            type="button"
            className={`${styles.button} ${styles.dangerButton}`}
            onClick={() => {
              void handleReset();
            }}
          >
            学習履歴をリセット
          </button>
        </div>

        {status && <p className={styles.statusMessage}>{status}</p>}
        {error && <p className={styles.errorMessage}>{error}</p>}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>収録データ・ライセンス</h2>
        <p className={styles.note}>
          KANJIDIC2 (EDRDG, CC BY-SA 4.0) / KanjiVG (Ulrich Apel, CC BY-SA 3.0) / graded-vocab-ja (CC BY 4.0) / yomi-dict (Apache-2.0) / Tatoeba (CC BY 2.0)
        </p>
      </section>
    </main>
  );
}
