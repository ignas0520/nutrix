/**
 * Analytics + weekly report metrics. Pure: raw per-day records in, daily
 * series / averages / week comparisons out. Days without records stay null —
 * an unlogged day is "unknown", never zero.
 */
import { addDays } from "@/lib/date";
import { rollingAverage } from "@/lib/calc/body";

export interface DayRecord {
  date: string;
  kcal: number | null;
  protein: number | null;
  fiber: number | null;
  foodItems: number;
  steps: number | null;
  activeMinutes: number;
  mvpaMinutes: number;
  peMinutes: number;
  workouts: number;
  volumeKg: number;
  sleepHours: number | null;
  sleepQuality: number | null;
  energy: number | null;
  soreness: number | null;
  weightKg: number | null;
}

export type RawDay = Partial<Omit<DayRecord, "date">> & { date: string };

/** One record per calendar day from `from` to `to` inclusive, merging raw rows. */
export function buildDays(raw: readonly RawDay[], from: string, to: string): DayRecord[] {
  const byDate = new Map<string, RawDay[]>();
  for (const r of raw) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  const days: DayRecord[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const rows = byDate.get(d) ?? [];
    const sum = (k: keyof RawDay) => rows.reduce((s, r) => s + (typeof r[k] === "number" ? (r[k] as number) : 0), 0);
    const first = (k: keyof RawDay) => {
      for (const r of rows) if (typeof r[k] === "number") return r[k] as number;
      return null;
    };
    const foodItems = sum("foodItems");
    days.push({
      date: d,
      kcal: foodItems > 0 ? sum("kcal") : null,
      protein: foodItems > 0 ? sum("protein") : null,
      fiber: foodItems > 0 ? sum("fiber") : null,
      foodItems,
      steps: first("steps"),
      activeMinutes: sum("activeMinutes"),
      mvpaMinutes: sum("mvpaMinutes"),
      peMinutes: sum("peMinutes"),
      workouts: sum("workouts"),
      volumeKg: sum("volumeKg"),
      sleepHours: first("sleepHours"),
      sleepQuality: first("sleepQuality"),
      energy: first("energy"),
      soreness: first("soreness"),
      weightKg: first("weightKg"),
    });
  }
  return days;
}

const mean = (xs: Array<number | null>): number | null => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
const r0 = (x: number | null) => (x === null ? null : Math.round(x));

export interface PeriodSummary {
  days: number;
  foodDays: number;
  avgKcal: number | null;
  avgProtein: number | null;
  avgFiber: number | null;
  stepDays: number;
  avgSteps: number | null;
  activeMinutes: number;
  mvpaMinutes: number;
  peSessions: number;
  workouts: number;
  volumeKg: number;
  checkinDays: number;
  avgSleep: number | null;
  avgSleepQuality: number | null;
  avgEnergy: number | null;
  avgSoreness: number | null;
  weighIns: number;
  /** Mean of the weigh-ins in the period (not a 7-day trend). */
  avgWeightKg: number | null;
}

export function summarize(days: readonly DayRecord[]): PeriodSummary {
  const food = days.filter((d) => d.foodItems > 0);
  return {
    days: days.length,
    foodDays: food.length,
    avgKcal: r0(mean(food.map((d) => d.kcal))),
    avgProtein: r0(mean(food.map((d) => d.protein))),
    avgFiber: r0(mean(food.map((d) => d.fiber))),
    stepDays: days.filter((d) => d.steps !== null).length,
    avgSteps: r0(mean(days.map((d) => d.steps))),
    activeMinutes: days.reduce((s, d) => s + d.activeMinutes, 0),
    mvpaMinutes: days.reduce((s, d) => s + d.mvpaMinutes, 0),
    peSessions: days.filter((d) => d.peMinutes > 0).length,
    workouts: days.reduce((s, d) => s + d.workouts, 0),
    volumeKg: Math.round(days.reduce((s, d) => s + d.volumeKg, 0)),
    checkinDays: days.filter((d) => d.sleepHours !== null || d.energy !== null || d.soreness !== null).length,
    avgSleep: r1(mean(days.map((d) => d.sleepHours))),
    avgSleepQuality: r1(mean(days.map((d) => d.sleepQuality))),
    avgEnergy: r1(mean(days.map((d) => d.energy))),
    avgSoreness: r1(mean(days.map((d) => d.soreness))),
    weighIns: days.filter((d) => d.weightKg !== null).length,
    avgWeightKg: r1(mean(days.map((d) => d.weightKg))),
  };
}

/** 7-day trailing weight average per weigh-in day (for charts). */
export function weightTrend(days: readonly DayRecord[]) {
  return rollingAverage(days.flatMap((d) => (d.weightKg !== null ? [{ date: d.date, weightKg: d.weightKg }] : [])));
}

/** Monday of the last fully completed week before `today`. */
export function lastCompletedWeek(today: string): { start: string; end: string } {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 = Sun
  const thisMonday = addDays(today, dow === 0 ? -6 : 1 - dow);
  const start = addDays(thisMonday, -7);
  return { start, end: addDays(start, 6) };
}

export type HighlightTone = "positive" | "attention" | "info";
export interface Highlight {
  tone: HighlightTone;
  text: string;
}

const f1 = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/**
 * Week-over-week observations from the metrics only. Requires enough days
 * of data so that one unusual day does not drive a conclusion.
 */
export function weekHighlights(cur: PeriodSummary, prev: PeriodSummary | null): Highlight[] {
  const out: Highlight[] = [];
  const enough = (n: number) => n >= 4; // at least 4 of 7 days

  if (enough(cur.checkinDays) && cur.avgSleep !== null) {
    const p = prev && enough(prev.checkinDays) ? prev.avgSleep : null;
    if (p !== null && cur.avgSleep - p >= 0.5) out.push({ tone: "positive", text: `Miegojote vidutiniškai ${f1(cur.avgSleep)} val. – ${f1(cur.avgSleep - p)} val. daugiau nei praėjusią savaitę.` });
    else if (p !== null && p - cur.avgSleep >= 0.5) out.push({ tone: "attention", text: `Miegojote vidutiniškai ${f1(cur.avgSleep)} val. – ${f1(p - cur.avgSleep)} val. mažiau nei praėjusią savaitę.` });
    else out.push({ tone: "info", text: `Vidutinis miegas – ${f1(cur.avgSleep)} val.` });
  }
  if (enough(cur.checkinDays) && cur.avgEnergy !== null && prev && enough(prev.checkinDays) && prev.avgEnergy !== null) {
    const d = cur.avgEnergy - prev.avgEnergy;
    if (Math.abs(d) >= 0.5) out.push({ tone: d > 0 ? "positive" : "attention", text: `Vidutinė energija ${f1(cur.avgEnergy)}/5 (praėjusią savaitę ${f1(prev.avgEnergy)}/5).` });
  }
  if (enough(cur.stepDays) && cur.avgSteps !== null) {
    const p = prev && enough(prev.stepDays) ? prev.avgSteps : null;
    const change = p ? (cur.avgSteps - p) / p : 0;
    out.push({
      tone: change >= 0.1 ? "positive" : change <= -0.15 ? "attention" : "info",
      text: `Vidutiniškai ${cur.avgSteps} žingsnių per dieną${p ? ` (praėjusią savaitę ${p})` : ""}.`,
    });
  }
  if (cur.workouts > 0 || (prev && prev.workouts > 0)) {
    out.push({ tone: "info", text: `Treniruočių: ${cur.workouts}${prev ? ` (praėjusią savaitę ${prev.workouts})` : ""}.` });
  }
  if (cur.mvpaMinutes > 0) out.push({ tone: cur.mvpaMinutes >= 150 ? "positive" : "info", text: `Vidutinio ir didelio intensyvumo veiklos: ${cur.mvpaMinutes} min${cur.peSessions ? `, iš jų kūno kultūros pamokų – ${cur.peSessions}` : ""}.` });
  if (cur.foodDays === 0) out.push({ tone: "info", text: "Maistas šią savaitę neįrašytas, todėl mitybos įžvalgų nėra." });
  else if (cur.foodDays < 4) out.push({ tone: "info", text: `Maistas įrašytas ${cur.foodDays} d. iš 7 – mitybos vidurkiai gali būti netikslūs.` });
  else if (cur.avgProtein !== null) out.push({ tone: "info", text: `Maistas įrašytas ${cur.foodDays} d.; vidutiniškai ${cur.avgProtein} g baltymų ir ${cur.avgFiber ?? 0} g skaidulų per dieną.` });
  return out;
}

const v = (x: number | null, unit = "") => (x === null ? "nėra duomenų" : `${x}${unit}`);

export function weeklyPromptData(input: {
  week: { start: string; end: string };
  cur: PeriodSummary;
  prev: PeriodSummary | null;
  exerciseProgress: string[];
  weightTrendKg: number | null;
  age: number | null;
}): string {
  const { cur, prev } = input;
  const row = (label: string, c: string, p: string | null) => `- ${label}: ${c}${p !== null ? ` (praėjusią sav.: ${p})` : ""}`;
  return [
    `SAVAITĖ: ${input.week.start} – ${input.week.end}. Amžius: ${input.age ?? "nežinomas"}.`,
    "METRIKOS (tik įrašyti duomenys):",
    row("Apklausų dienos", `${cur.checkinDays}/7`, prev ? `${prev.checkinDays}/7` : null),
    row("Vidutinis miegas", v(cur.avgSleep, " val."), prev ? v(prev.avgSleep, " val.") : null),
    row("Miego kokybė", v(cur.avgSleepQuality, "/5"), prev ? v(prev.avgSleepQuality, "/5") : null),
    row("Energija", v(cur.avgEnergy, "/5"), prev ? v(prev.avgEnergy, "/5") : null),
    row("Raumenų skausmas", v(cur.avgSoreness, "/5"), prev ? v(prev.avgSoreness, "/5") : null),
    row("Žingsnių dienos", `${cur.stepDays}/7`, prev ? `${prev.stepDays}/7` : null),
    row("Vidutiniai žingsniai", v(cur.avgSteps), prev ? v(prev.avgSteps) : null),
    row("Aktyvios minutės (vid.+didelis intens.)", `${cur.mvpaMinutes}`, prev ? `${prev.mvpaMinutes}` : null),
    row("Kūno kultūros pamokos", `${cur.peSessions}`, prev ? `${prev.peSessions}` : null),
    row("Treniruotės", `${cur.workouts}`, prev ? `${prev.workouts}` : null),
    row("Treniruočių apimtis", `${cur.volumeKg} kg`, prev ? `${prev.volumeKg} kg` : null),
    row("Maisto įrašų dienos", `${cur.foodDays}/7`, prev ? `${prev.foodDays}/7` : null),
    row("Vid. kcal (įrašytomis dienomis)", v(cur.avgKcal), prev ? v(prev.avgKcal) : null),
    row("Vid. baltymai", v(cur.avgProtein, " g"), prev ? v(prev.avgProtein, " g") : null),
    row("Vid. skaidulos", v(cur.avgFiber, " g"), prev ? v(prev.avgFiber, " g") : null),
    row("Svėrimai", `${cur.weighIns}`, prev ? `${prev.weighIns}` : null),
    `- Svorio 7 d. vidurkio pokytis per savaitę: ${input.weightTrendKg === null ? "nėra duomenų" : `${input.weightTrendKg > 0 ? "+" : ""}${input.weightTrendKg} kg`}`,
    "PRATIMŲ PROGRESAS ŠIĄ SAVAITĘ:",
    ...(input.exerciseProgress.length ? input.exerciseProgress.map((x) => `- ${x}`) : ["- nėra duomenų"]),
  ].join("\n");
}

export const WEEKLY_TASK = [
  "Užduotis: parašyk savaitės ataskaitą lietuviškai (iki ~300 žodžių) su skyriais:",
  "## Santrauka (2–3 sakiniai)",
  "## Kas sekėsi gerai",
  "## Ką galima pagerinti",
  "## Svarbios tendencijos",
  "## Pasiūlymai kitai savaitei (2–4 konkretūs punktai)",
  "Taisyklės: remkis tik metrikomis; nedaryk didelių išvadų iš vienos neįprastos dienos ar kai duomenų mažai (pvz. mažiau nei 4 dienos iš 7) – tada tai pasakyk; svorio pokyčio nevadink riebalų ar raumenų pokyčiu.",
].join("\n");

/** Report text used when AI is not configured: built from the highlights only. */
export function fallbackReportText(highlights: readonly Highlight[]): string {
  if (highlights.length === 0) return "Šią savaitę duomenų per mažai ataskaitai.";
  return ["## Savaitės santrauka (be AI)", ...highlights.map((h) => `- ${h.text}`)].join("\n");
}

export interface WeekRecap {
  /** False when fewer than 3 days have any data: show "not enough data" instead of conclusions. */
  enoughData: boolean;
  wins: string[];
  trends: string[];
  /** One small, practical, non-restrictive suggestion for next week. */
  suggestion: string;
}

/**
 * "What went well / trends / one small suggestion" computed from the metrics
 * only (no AI). Never suggests eating less or "earning" food with exercise.
 */
export function weekRecap(cur: PeriodSummary, prev: PeriodSummary | null, highlights: readonly Highlight[]): WeekRecap {
  const dataDays = Math.max(cur.foodDays, cur.stepDays, cur.checkinDays, cur.workouts > 0 ? 1 : 0);
  const enoughData = dataDays >= 3;
  const wins: string[] = [];
  if (cur.foodDays >= 5) wins.push(`Maistą įrašėte ${cur.foodDays} d. iš 7 – puikus nuoseklumas.`);
  if (cur.checkinDays >= 5) wins.push(`Savijautą įrašėte ${cur.checkinDays} d.`);
  if (cur.workouts > 0 && (!prev || cur.workouts >= prev.workouts)) wins.push(`Treniruočių: ${cur.workouts}${prev && prev.workouts ? ` (praėjusią savaitę ${prev.workouts})` : ""}.`);
  if (cur.mvpaMinutes >= 150) wins.push(`${cur.mvpaMinutes} min vidutinio ar didelio intensyvumo veiklos.`);
  for (const h of highlights) if (h.tone === "positive" && wins.length < 4 && !wins.includes(h.text)) wins.push(h.text);
  const trends = highlights.filter((h) => h.tone !== "positive").map((h) => h.text).slice(0, 2);

  const ok = (n: number) => n >= 4;
  let suggestion: string;
  if (cur.checkinDays < 3) suggestion = "Pabandykite užpildyti rytinę apklausą bent 3 rytus – taip pamatysite, kaip miegas siejasi su energija.";
  else if (ok(cur.checkinDays) && cur.avgSleep !== null && cur.avgSleep < 7) suggestion = "Kelis vakarus pabandykite eiti miegoti 15–30 min. anksčiau.";
  else if (cur.foodDays < 4) suggestion = "Įrašykite maistą bent 4 dienas – tada mitybos vidurkiai bus patikimesni.";
  else if (ok(cur.stepDays) && cur.avgSteps !== null && cur.avgSteps < 6000) suggestion = "Kelias dienas po vieno valgio pasivaikščiokite 10–15 min.";
  else if (cur.workouts === 0) suggestion = "Suplanuokite vieną trumpą treniruotę – net 20 minučių skaičiuojasi.";
  else if (ok(cur.foodDays) && cur.avgFiber !== null && cur.avgFiber < 20) suggestion = "Prie vieno valgio per dieną pridėkite daržovių, vaisių ar ankštinių.";
  else suggestion = "Tęskite tai, kas veikia: pasirinkite vieną įprotį, kurį norite išlaikyti ir kitą savaitę.";
  return { enoughData, wins: enoughData ? wins : [], trends: enoughData ? trends : [], suggestion };
}
