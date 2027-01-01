export interface StampLogEntry {
  char: string;
  reviewedAt: number;
  passed: boolean;
}

export interface DayStamp {
  dateKey: string; // YYYY-MM-DD (ローカル日付)
  dayNumber: number;
  label: string; // "今日" or "26"
  count: number;
  representativeChar: string | null;
  stamped: boolean; // 今日の目標（または過去日の達成基準）を満たしたか
  peak: boolean; // 集中日（目標×1.25以上 かつ 25字以上）
  isToday: boolean;
  rotationDeg: number;
}

export interface MonthCalendarCell {
  dayNumber: number | null;
  stamp: DayStamp | null;
  isFuture: boolean;
}

export interface MonthRef {
  year: number;
  month: number; // 0-indexed (0 = Jan .. 11 = Dec)
}

export interface MonthCalendarData {
  year: number;
  month: number; // 0-indexed
  monthLabel: string;
  monthStampCount: number;
  monthCharCount: number;
  monthGrid: MonthCalendarCell[];
}

export interface ContinuitySummary {
  streakDays: number;
  todayCount: number;
  dailyGoal: number;
  todayChar: string | null;
  todayStamped: boolean;
  monthLabel: string;
  monthStampCount: number;
  monthCharCount: number;
  recent10Days: DayStamp[];
  monthGrid: MonthCalendarCell[];
}

export function getMonthRefFromTimestamp(ms: number): MonthRef {
  const d = new Date(ms);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function shiftMonth(ref: MonthRef, deltaMonths: number): MonthRef {
  const d = new Date(ref.year, ref.month + deltaMonths, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function isSameMonth(a: MonthRef, b: MonthRef): boolean {
  return a.year === b.year && a.month === b.month;
}

export function getMonthRangeMs(ref: MonthRef): { startMs: number; endMs: number } {
  const startMs = new Date(ref.year, ref.month, 1).getTime();
  const endMs = new Date(ref.year, ref.month + 1, 1).getTime();
  return { startMs, endMs };
}

export function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, offsetDays: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
  return next;
}

function getStampRotation(dayNumber: number): number {
  if (dayNumber % 3 === 0) return -6;
  if (dayNumber % 2 === 0) return 4;
  return -3;
}

interface DayBucket {
  count: number;
  lastPassedChar: string | null;
  lastChar: string | null;
}

function groupByLocalDay(logs: StampLogEntry[]): Map<string, DayBucket> {
  const map = new Map<string, DayBucket>();
  for (const log of logs) {
    const key = toLocalDateKey(log.reviewedAt);
    const bucket = map.get(key) ?? { count: 0, lastPassedChar: null, lastChar: null };
    bucket.count += 1;
    bucket.lastChar = log.char;
    if (log.passed) {
      bucket.lastPassedChar = log.char;
    }
    map.set(key, bucket);
  }
  return map;
}

function buildDayStamp(
  date: Date,
  todayKey: string,
  buckets: Map<string, DayBucket>,
  dailyGoal: number
): DayStamp {
  const dateKey = toLocalDateKey(date.getTime());
  const dayNumber = date.getDate();
  const isToday = dateKey === todayKey;
  const bucket = buckets.get(dateKey);
  const count = bucket?.count ?? 0;
  const representativeChar = bucket?.lastPassedChar ?? bucket?.lastChar ?? null;

  // 過去日は1文字以上書いた実績があればスタンプ対象（ただし当日は目標達成で押印）
  const stamped = isToday ? count >= dailyGoal : count > 0;
  const peakThreshold = Math.max(25, Math.ceil(dailyGoal * 1.25));
  const peak = stamped && count >= peakThreshold;

  return {
    dateKey,
    dayNumber,
    label: isToday ? "今日" : String(dayNumber),
    count,
    representativeChar,
    stamped,
    peak,
    isToday,
    rotationDeg: getStampRotation(dayNumber),
  };
}

/**
 * 指定された年月の月間スタンプ帳（月曜始まり）を構築する。
 */
export function buildMonthCalendar(
  logs: StampLogEntry[],
  year: number,
  month: number,
  nowMs: number,
  dailyGoal: number,
  precomputedBuckets?: Map<string, DayBucket>
): MonthCalendarData {
  const today = new Date(nowMs);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = toLocalDateKey(todayStart.getTime());
  const buckets = precomputedBuckets ?? groupByLocalDay(logs);

  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingBlanks = (firstDay.getDay() + 6) % 7; // 月=0 .. 日=6

  const monthGrid: MonthCalendarCell[] = [];
  for (let i = 0; i < leadingBlanks; i++) {
    monthGrid.push({ dayNumber: null, stamp: null, isFuture: false });
  }

  let monthStampCount = 0;
  let monthCharCount = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    const isFuture = d.getTime() > todayStart.getTime();
    if (isFuture) {
      monthGrid.push({ dayNumber: day, stamp: null, isFuture: true });
      continue;
    }
    const stamp = buildDayStamp(d, todayKey, buckets, dailyGoal);
    if (stamp.stamped) monthStampCount++;
    monthCharCount += stamp.count;
    monthGrid.push({ dayNumber: day, stamp, isFuture: false });
  }

  while (monthGrid.length % 7 !== 0) {
    monthGrid.push({ dayNumber: null, stamp: null, isFuture: false });
  }

  return {
    year,
    month,
    monthLabel: `${month + 1}月`,
    monthStampCount,
    monthCharCount,
    monthGrid,
  };
}

/**
 * 復習ログから「連続日数」「直近10日間の漢字スタンプ帯」「今月の月間スタンプ帳」を一括計算する。
 */
export function buildContinuitySummary(
  logs: StampLogEntry[],
  nowMs: number,
  dailyGoal: number
): ContinuitySummary {
  const today = new Date(nowMs);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = toLocalDateKey(todayStart.getTime());
  const buckets = groupByLocalDay(logs);

  const todayBucket = buckets.get(todayKey);
  const todayCount = todayBucket?.count ?? 0;
  const todayChar = todayBucket?.lastPassedChar ?? todayBucket?.lastChar ?? null;
  const todayStamped = todayCount >= dailyGoal;

  // 連続日数：今日1字以上書いていれば今日から、まだ0字なら昨日から遡ってカウント
  let streakDays = 0;
  let cursorOffset = todayCount > 0 ? 0 : -1;
  while (true) {
    const key = toLocalDateKey(addDays(todayStart, cursorOffset).getTime());
    const count = buckets.get(key)?.count ?? 0;
    if (count > 0) {
      streakDays++;
      cursorOffset--;
    } else {
      break;
    }
  }

  // 直近10日間（9日前〜今日）
  const recent10Days: DayStamp[] = [];
  for (let offset = -9; offset <= 0; offset++) {
    recent10Days.push(buildDayStamp(addDays(todayStart, offset), todayKey, buckets, dailyGoal));
  }

  // 今月の月間スタンプ帳（月曜始まり）
  const monthCalendar = buildMonthCalendar(
    logs,
    todayStart.getFullYear(),
    todayStart.getMonth(),
    nowMs,
    dailyGoal,
    buckets
  );

  return {
    streakDays,
    todayCount,
    dailyGoal,
    todayChar,
    todayStamped,
    monthLabel: monthCalendar.monthLabel,
    monthStampCount: monthCalendar.monthStampCount,
    monthCharCount: monthCalendar.monthCharCount,
    recent10Days,
    monthGrid: monthCalendar.monthGrid,
  };
}
