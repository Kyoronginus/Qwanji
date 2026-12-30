import { useEffect } from "react";
import {
  DATASET_LICENSES,
  FONT_LICENSES,
  LIBRARY_LICENSES,
  MIT_LICENSE_TEXT,
  SIL_OFL_1_1_TEXT,
} from "../core/licenses";
import type { LicenseEntry } from "../core/licenses";
import { IconClose } from "./Icons";
import styles from "./LicensesModal.module.css";

interface LicensesModalProps {
  onClose: () => void;
}

function LicenseSection({
  title,
  entries,
}: {
  title: string;
  entries: ReadonlyArray<LicenseEntry>;
}) {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <div className={styles.entries}>
        {entries.map((entry) => (
          <article key={entry.name} className={styles.entry}>
            <h4 className={styles.entryName}>{entry.name}</h4>
            <a
              className={styles.entryUrl}
              href={entry.url}
              target="_blank"
              rel="noreferrer"
            >
              {entry.url}
            </a>
            <p className={styles.entryMeta}>
              {entry.license} · {entry.copyright}
            </p>
            {entry.note && <p className={styles.entryNote}>{entry.note}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}

export function LicensesModal({ onClose }: LicensesModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="licenses-modal-title"
      >
        <header className={styles.header}>
          <button
            type="button"
            className={styles.closeButton}
            aria-label="閉じる"
            onClick={onClose}
          >
            <IconClose size={16} />
          </button>
          <h2 id="licenses-modal-title" className={styles.title}>
            Open Source Licenses
          </h2>
          <span aria-hidden="true" />
        </header>

        <div className={styles.body}>
          <LicenseSection title="Datasets" entries={DATASET_LICENSES} />
          <LicenseSection title="Bundled Fonts" entries={FONT_LICENSES} />
          <LicenseSection title="Libraries & SDK" entries={LIBRARY_LICENSES} />

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>License Texts</h3>
            <div className={styles.entries}>
              <article className={styles.entry}>
                <h4 className={styles.entryName}>SIL Open Font License 1.1</h4>
                <pre className={styles.licenseText}>{SIL_OFL_1_1_TEXT}</pre>
              </article>
              <article className={styles.entry}>
                <h4 className={styles.entryName}>MIT License</h4>
                <pre className={styles.licenseText}>{MIT_LICENSE_TEXT}</pre>
              </article>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
