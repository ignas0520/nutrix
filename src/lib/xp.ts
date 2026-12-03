/**
 * XP, levels, streaks, daily quests and badges — all derived from rows the
 * user already logged (nothing stored, nothing the client can inflate).
 *
 * Principles (see CLAUDE.md): XP rewards *showing up and logging*, never
 * eating less, a calorie number or a weight change. Each category counts once
 * per day (no farming). Minors get no weigh-in XP (don't nudge daily weighing).
 */

export interface DayActivity {
  day: string; // YYYY-MM-DD (Vilnius)
  /** Distinct meal types (breakfast/lunch/dinner/snack) with at least one item. */
  meals: number;
  water: boolean;
  steps: boolean;
  activity: boolean;
  /** Finished (non-template) workouts that day. */
  workouts: number;
  weighIn: boolean;
  morning: boolean;
  evening: boolean;
}

export const XP_RULES = {
  firstMeal: 10,
  extraMeal: 5, // each further meal type, up to 3 more
  water: 5,
  steps: 5,
  activity: 10,
  workout: 30, // up to 2 per day
  weighIn: 5,
  morning: 10,
  evening: 10,
  fullDay: 15, // ≥3 meals + water + some movement
} as const;

export const emptyDay = (day: string): DayActivity => ({
  day,
  meals: 0,
  water: false,
  steps: false,
  activity: false,
  workouts: 0,
  weighIn: false,
  morning: false,
  evening: false,
});

const moved = (d: DayActivity) => d.steps || d.activity || d.workouts > 0;
export const isFullDay = (d: DayActivity) => d.meals >= 3 && d.water && moved(d);

export function dayXp(d: DayActivity, opts: { isMinor: boolean }): number {
  const meals = Math.min(4, Math.max(0, d.meals));
  let xp = 0;
  if (meals > 0) xp += XP_RULES.firstMeal + (meals - 1) * XP_RULES.extraMeal;
  if (d.water) xp += XP_RULES.water;
  if (d.steps) xp += XP_RULES.steps;
  if (d.activity) xp += XP_RULES.activity;
  xp += Math.min(2, Math.max(0, d.workouts)) * XP_RULES.workout;
  if (d.weighIn && !opts.isMinor) xp += XP_RULES.weighIn;
  if (d.morning) xp += XP_RULES.morning;
  if (d.evening) xp += XP_RULES.evening;
  if (isFullDay(d)) xp += XP_RULES.fullDay;
  return xp;
}

/* ───────────── levels ───────────── */

/** XP needed to go from `level` to `level + 1`: 100, 125, 150, … */
export const xpForNext = (level: number) => 100 + 25 * (level - 1);

/** Total XP at which `level` starts (level 1 = 0). */
export function levelStart(level: number): number {
  const n = level - 1;
  return 100 * n + (25 * n * (n - 1)) / 2;
}

const TITLES: Array<[number, string]> = [
  [1, "Naujokas"],
  [3, "Pradedantysis"],
  [5, "Nuoseklus"],
  [8, "Disciplinuotas"],
  [12, "Atletas"],
  [17, "Meistras"],
  [25, "Legenda"],
];
export const levelTitle = (level: number) => TITLES.filter(([l]) => level >= l).at(-1)![1];

export interface LevelInfo {
  level: number;
  title: string;
  totalXp: number;
  /** XP earned inside the current level, and needed for the next one. */
  intoLevel: number;
  forNext: number;
}

export function levelInfo(totalXp: number): LevelInfo {
  let level = 1;
  while (totalXp >= levelStart(level + 1)) level++;
  return { level, title: levelTitle(level), totalXp, intoLevel: totalXp - levelStart(level), forNext: xpForNext(level) };
}

/* ───────────── streaks ───────────── */

const addDay = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Current streak = consecutive days with any XP, ending today — or yesterday,
 * so an evening-logger's streak isn't "broken" in the morning.
 */
export function streaks(activeDays: ReadonlySet<string>, today: string): { current: number; best: number; activeToday: boolean } {
  const activeToday = activeDays.has(today);
  let current = 0;
  let d = activeToday ? today : addDay(today, -1);
  while (activeDays.has(d)) {
    current++;
    d = addDay(d, -1);
  }
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of [...activeDays].sort()) {
    run = prev !== null && addDay(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { current, best: Math.max(best, current), activeToday };
}

/* ───────────── daily quests ───────────── */

export interface Quest {
  id: string;
  label: string;
  hint: string;
  href: string;
  progress: number;
  target: number;
  xp: number;
  done: boolean;
}

export function dailyQuests(today: DayActivity): Quest[] {
  const q = (id: string, label: string, hint: string, href: string, progress: number, target: number, xp: number): Quest => ({
    id,
    label,
    hint,
    href,
    progress: Math.min(progress, target),
    target,
    xp,
    done: progress >= target,
  });
  return [
    q("meals", "Įrašyk 3 valgymus", "Pusryčiai, pietūs, vakarienė ar užkandžiai", "/nutrition", today.meals, 3, XP_RULES.firstMeal + 2 * XP_RULES.extraMeal),
    q("water", "Užfiksuok vandenį", "Bent viena stiklinė", "/dashboard", today.water ? 1 : 0, 1, XP_RULES.water),
    q("move", "Pajudėk", "Žingsniai, veikla ar treniruotė", "/activity", moved(today) ? 1 : 0, 1, XP_RULES.steps),
    q("checkin", "Rytinė ir vakarinė apklausa", "Miegas, energija, savijauta", "/checkin", Number(today.morning) + Number(today.evening), 2, XP_RULES.morning + XP_RULES.evening),
  ];
}

/* ───────────── badges ───────────── */

export interface BadgeTotals {
  activeDays: number;
  keptWeeks: number;
  workouts: number;
  fullDays: number;
  waterDays: number;
  checkins: number;
  scannedFoods: number;
  level: number;
}

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: "spark" | "flame" | "dumbbell" | "star" | "droplet" | "moon" | "scan" | "crown";
  current: number;
  target: number;
  unlocked: boolean;
}

const BADGES: Array<Omit<Badge, "current" | "unlocked"> & { metric: keyof BadgeTotals }> = [
  { id: "first", title: "Pirmas žingsnis", description: "Pirma diena su įrašu", icon: "spark", metric: "activeDays", target: 1 },
  { id: "active7", title: "Įsibėgėjimas", description: "7 dienos su įrašais (nebūtinai iš eilės)", icon: "flame", metric: "activeDays", target: 7 },
  { id: "active30", title: "Įprotis formuojasi", description: "30 dienų su įrašais", icon: "flame", metric: "activeDays", target: 30 },
  { id: "weeks4", title: "Mėnuo tikslų", description: "4 savaitės su įvykdytais savaitės tikslais", icon: "star", metric: "keptWeeks", target: 4 },
  { id: "workout1", title: "Pirmoji treniruotė", description: "Užbaik treniruotę", icon: "dumbbell", metric: "workouts", target: 1 },
  { id: "workout10", title: "Įprotis", description: "10 treniruočių", icon: "dumbbell", metric: "workouts", target: 10 },
  { id: "workout50", title: "Geležinis", description: "50 treniruočių", icon: "dumbbell", metric: "workouts", target: 50 },
  { id: "full7", title: "Pilnos dienos", description: "7 pilnos dienos: 3 valgymai, vanduo ir judėjimas", icon: "star", metric: "fullDays", target: 7 },
  { id: "water14", title: "Hidratacija", description: "Vanduo įrašytas 14 dienų", icon: "droplet", metric: "waterDays", target: 14 },
  { id: "checkin14", title: "Savistaba", description: "14 apklausų", icon: "moon", metric: "checkins", target: 14 },
  { id: "scan10", title: "Skenerio meistras", description: "10 nuskenuotų produktų", icon: "scan", metric: "scannedFoods", target: 10 },
  { id: "level10", title: "Dešimtukas", description: "Pasiek 10 lygį", icon: "crown", metric: "level", target: 10 },
];

export function badges(t: BadgeTotals): Badge[] {
  return BADGES.map(({ metric, ...b }) => ({ ...b, current: Math.min(t[metric], b.target), unlocked: t[metric] >= b.target }));
}

/* ───────────── everything together ───────────── */

export interface XpSummary {
  level: LevelInfo;
  todayXp: number;
  streak: { current: number; best: number; activeToday: boolean };
  quests: Quest[];
  badges: Badge[];
  /** Last 7 days, oldest first (for a mini chart). */
  week: Array<{ day: string; xp: number }>;
}

export function buildXpSummary(days: readonly DayActivity[], opts: { today: string; isMinor: boolean; scannedFoods: number; keptWeeks?: number }): XpSummary {
  const byDay = new Map(days.map((d) => [d.day, d]));
  let total = 0;
  const active = new Set<string>();
  let workouts = 0;
  let fullDays = 0;
  let waterDays = 0;
  let checkins = 0;
  for (const d of days) {
    const xp = dayXp(d, opts);
    total += xp;
    if (xp > 0) active.add(d.day);
    workouts += d.workouts;
    if (isFullDay(d)) fullDays++;
    if (d.water) waterDays++;
    checkins += Number(d.morning) + Number(d.evening);
  }
  const level = levelInfo(total);
  const streak = streaks(active, opts.today);
  const today = byDay.get(opts.today) ?? emptyDay(opts.today);
  return {
    level,
    todayXp: dayXp(today, opts),
    streak,
    quests: dailyQuests(today),
    badges: badges({
      activeDays: active.size,
      keptWeeks: opts.keptWeeks ?? 0,
      workouts,
      fullDays,
      waterDays,
      checkins,
      scannedFoods: opts.scannedFoods,
      level: level.level,
    }),
    week: Array.from({ length: 7 }, (_, i) => {
      const day = addDay(opts.today, i - 6);
      const d = byDay.get(day);
      return { day, xp: d ? dayXp(d, opts) : 0 };
    }),
  };
}
