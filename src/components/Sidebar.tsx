import { WORDMARK_SRC } from "../assets/fudemaru";
import { formatDateDots } from "../core/format";
import { IconChart, IconGrid, IconHome, IconReview, IconSettings } from "./Icons";
import styles from "./Sidebar.module.css";

export type NavTab = "home" | "retention" | "kanji" | "stats" | "settings";

interface SidebarProps {
  activeTab: NavTab;
  dueCount: number;
  learnedCount: number;
  now: number;
  onSelectTab: (tab: NavTab) => void;
}

export function Sidebar({
  activeTab,
  dueCount,
  learnedCount,
  now,
  onSelectTab,
}: SidebarProps) {
  const navItems: Array<{
    key: NavTab;
    label: string;
    icon: typeof IconHome;
    count?: number;
    urgent?: boolean;
  }> = [
    { key: "home", label: "ホーム", icon: IconHome },
    {
      key: "retention",
      label: "復習・定着",
      icon: IconReview,
      count: dueCount > 0 ? dueCount : undefined,
      urgent: true,
    },
    {
      key: "kanji",
      label: "漢字一覧",
      icon: IconGrid,
      count: learnedCount,
    },
    { key: "stats", label: "統計", icon: IconChart },
    { key: "settings", label: "設定", icon: IconSettings },
  ];

  return (
    <aside className={styles.sidebar}>
      <div className={styles.topGroup}>
        <button
          type="button"
          className={styles.brandButton}
          onClick={() => onSelectTab("home")}
          aria-label="Qwanji ホーム"
        >
          <img src={WORDMARK_SRC} alt="Qwanji" className={styles.wordmark} />
        </button>

        <nav className={styles.nav} aria-label="メインメニュー">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.key === activeTab;
            return (
              <button
                key={item.key}
                type="button"
                className={`${styles.navItem} ${isActive ? styles.navItemActive : ""}`}
                onClick={() => onSelectTab(item.key)}
              >
                <span className={styles.navLabelGroup}>
                  <Icon size={16} className={styles.navIcon} />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`${styles.navCount} ${item.urgent ? styles.navCountUrgent : ""}`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className={styles.dateFoot}>{formatDateDots(now)}</div>
    </aside>
  );
}
