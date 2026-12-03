/**
 * AI coach: context formatting, memory, quick actions, rate limits, stream
 * protocol and a tiny safe Markdown subset — all pure and unit-tested.
 */
import { z } from "zod";

/* ───────────── data the coach may see ───────────── */

export interface CoachData {
  today: string;
  profile: {
    name: string | null;
    age: number | null;
    sex: string;
    heightCm: number | null;
    activityLevel: string | null;
    workoutsPerWeek: number | null;
    avgDailySteps: number | null;
    goals: string[];
    diet: string[];
    allergies: string[];
  };
  memory: MemoryItem[];
  goals: { kcal: number | null; proteinG: number | null; fiberG: number | null; waterMl: number | null; steps: number | null } | null;
  nutritionDays: Array<{ date: string; kcal: number; protein: number; carbs: number; fat: number; fiber: number; items: number; estimates: number }>;
  todayFoods: Array<{ meal: string; name: string; grams: number; kcal: number }>;
  steps: Array<{ date: string; steps: number }>;
  activities: Array<{ date: string; type: string; minutes: number; intensity: string; isPe: boolean }>;
  workouts: Array<{ date: string; name: string; minutes: number | null; exercises: Array<{ name: string; performance: string }> }>;
  progression: Array<{ exercise: string; sessions: Array<{ date: string; performance: string }>; bestE1rmKg: number | null; heaviestKg: number | null }>;
  body: { avg7Kg: number | null; change30Kg: number | null; change90Kg: number | null; weighIns30: number; latestMeasurements: Array<{ label: string; value: number; unit: string; date: string }> };
  mornings: Array<{ date: string; sleepHours: number | null; sleepQuality: number | null; energy: number | null; soreness: number | null; pain: string | null; planned: string | null; mood: string | null }>;
  evenings: Array<{ date: string; workoutDone: boolean | null; energy: number | null; nutrition: number | null; wentWell: string | null; improve: string | null }>;
  recipes: Array<{ name: string; kcalPerServing: number }>;
}

const n0 = (x: number) => String(Math.round(x));
const n1 = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
const orNone = (lines: string[], none = "nėra įrašų") => (lines.length ? lines : [`- ${none}`]);
const wrap = (s: string | null) => (s ? `<vartotojo_tekstas>${s.replace(/<\/?vartotojo_tekstas>/g, "")}</vartotojo_tekstas>` : "—");

/**
 * Compact, sectioned summary of the user's real records. Every section says
 * explicitly when there is no data, so the model never has to guess.
 */
export function formatCoachContext(d: CoachData): string {
  const p = d.profile;
  const out: string[] = [];
  out.push(`DATA (šiandien ${d.today}, Europe/Vilnius). Žemiau – vienintelis duomenų šaltinis.`);
  out.push("", "PROFILIS:");
  out.push(
    `- Vardas: ${p.name ?? "—"}; amžius: ${p.age ?? "nežinomas"}; lytis: ${p.sex}; ūgis: ${p.heightCm ? `${n1(p.heightCm)} cm` : "—"}`,
    `- Kasdienis aktyvumas: ${p.activityLevel ?? "—"}; treniruočių/sav.: ${p.workoutsPerWeek ?? "—"}; įprasti žingsniai: ${p.avgDailySteps ?? "—"}`,
    `- Tikslai: ${p.goals.join(", ") || "—"}; mityba: ${p.diet.join(", ") || "—"}; alergijos: ${p.allergies.join(", ") || "—"}`,
  );
  out.push("", "ATMINTIS (vartotojo patvirtinti faktai):", ...orNone(d.memory.map((m) => `- ${wrap(m.text)}`), "tuščia"));
  if (d.goals) {
    const g = d.goals;
    out.push("", `ORIENTYRAI (ne ribos): kcal ${g.kcal ?? "—"}, baltymai ${g.proteinG ?? "—"} g, skaidulos ${g.fiberG ?? "—"} g, vanduo ${g.waterMl ?? "—"} ml, žingsniai ${g.steps ?? "—"}`);
  }
  out.push(
    "",
    "MITYBA PER 7 D. (įrašyta; dienos be įrašų – neįrašytos, ne nevalgyta):",
    ...orNone(
      d.nutritionDays.map(
        (x) =>
          `- ${x.date}: ${n0(x.kcal)} kcal, B ${n0(x.protein)} g, A ${n0(x.carbs)} g, R ${n0(x.fat)} g, skaidulos ${n0(x.fiber)} g (${x.items} įraš.${x.estimates ? `, iš jų ${x.estimates} – AI įverčiai` : ""})`,
      ),
    ),
    "",
    "ŠIANDIEN SUVALGYTA:",
    ...orNone(d.todayFoods.map((f) => `- ${f.meal}: ${f.name}, ${n0(f.grams)} g (${n0(f.kcal)} kcal)`)),
    "",
    "ŽINGSNIAI (14 d.):",
    ...orNone([d.steps.map((s) => `${s.date.slice(5)}: ${s.steps}`).join("; ")].filter(Boolean)),
    "",
    "VEIKLOS (14 d.):",
    ...orNone(d.activities.map((a) => `- ${a.date}: ${a.isPe ? "kūno kultūros pamoka" : a.type}, ${a.minutes} min, ${a.intensity}`)),
    "",
    "TRENIRUOTĖS (28 d., užbaigtos):",
    ...orNone(
      d.workouts.map((w) => `- ${w.date} „${w.name}“${w.minutes ? `, ${w.minutes} min` : ""}: ${w.exercises.map((e) => `${e.name} ${e.performance}`).join("; ") || "be pratimų"}`),
    ),
    "",
    "PRATIMŲ PROGRESAS (naujausia sesija pirmoji):",
    ...orNone(
      d.progression.map(
        (x) =>
          `- ${x.exercise}: ${x.sessions.map((s) => `${s.date.slice(5)} ${s.performance}`).join(" ← ")}${x.heaviestKg ? `; rekordas ${n1(x.heaviestKg)} kg` : ""}${x.bestE1rmKg ? `, 1RM įvertis ${n1(x.bestE1rmKg)} kg` : ""}`,
      ),
    ),
    "",
    "KŪNAS:",
    `- 7 d. svorio vidurkis: ${d.body.avg7Kg !== null ? `${n1(d.body.avg7Kg)} kg` : "nėra duomenų"}; pokytis 30 d.: ${fmtChange(d.body.change30Kg)}; 90 d.: ${fmtChange(d.body.change90Kg)} (svėrimų per 30 d.: ${d.body.weighIns30})`,
    ...d.body.latestMeasurements.map((m) => `- ${m.label}: ${n1(m.value)} ${m.unit} (${m.date})`),
    "",
    "RYTINĖS APKLAUSOS (14 d.):",
    ...orNone(
      d.mornings.map(
        (m) =>
          `- ${m.date}: miegas ${m.sleepHours ?? "—"} val., kokybė ${m.sleepQuality ?? "—"}/5, energija ${m.energy ?? "—"}/5, raumenys ${m.soreness ?? "—"}/5${m.planned ? `, planas ${wrap(m.planned)}` : ""}${m.mood ? `, nuotaika ${wrap(m.mood)}` : ""}${m.pain ? `, skausmas ${wrap(m.pain)}` : ""}`,
      ),
    ),
    "",
    "VAKARINĖS APKLAUSOS (7 d.):",
    ...orNone(
      d.evenings.map(
        (e) =>
          `- ${e.date}: treniruotė ${e.workoutDone === true ? "atlikta" : e.workoutDone === false ? "neatlikta" : "—"}, energija ${e.energy ?? "—"}/5, mityba ${e.nutrition ?? "—"}/5${e.wentWell ? `, pavyko ${wrap(e.wentWell)}` : ""}${e.improve ? `, pagerinti ${wrap(e.improve)}` : ""}`,
      ),
    ),
    "",
    "RECEPTAI:",
    ...orNone(d.recipes.map((r) => `- ${r.name} (~${n0(r.kcalPerServing)} kcal/porc.)`)),
  );
  return out.join("\n");
}

const fmtChange = (x: number | null) => (x === null ? "nėra duomenų" : `${x > 0 ? "+" : ""}${n1(x)} kg`);

/** What the answer was based on — stored with each assistant message for transparency. */
export function contextSnapshot(d: CoachData) {
  return {
    today: d.today,
    counts: {
      nutritionDays: d.nutritionDays.length,
      stepDays: d.steps.length,
      activities: d.activities.length,
      workouts: d.workouts.length,
      mornings: d.mornings.length,
      evenings: d.evenings.length,
      memory: d.memory.length,
    },
  };
}

export const COACH_TASK = [
  "Tavo vaidmuo: asmeninis treneris ir mitybos pagalbininkas pokalbyje.",
  "- Atsakyk į vartotojo klausimą remdamasis DATA bloku ir pokalbio istorija. Cituok konkrečias datas ir skaičius, kai jais remiesi.",
  "- Jei duomenų trūksta klausimui atsakyti – pasakyk, ko trūksta, ir paaiškink, kaip tai įrašyti NUTRIX.",
  "- Paaiškink savo rekomendacijų priežastis. Pabaigoje, kai tinka, užduok vieną patikslinantį klausimą.",
  "- Nekeisk vartotojo plano savavališkai – siūlyk variantus.",
  "- Jei vartotojas mini ilgalaikį pageidavimą (pvz. nevalgo mėsos, treniruojasi rytais), pasiūlyk išsaugoti jį skiltyje „Atmintis“.",
  "- Atsakymai glausti (dažniausiai iki ~200 žodžių), su trumpais punktais. Galima naudoti **paryškinimą** ir sąrašus.",
].join("\n");

/* ───────────── memory ───────────── */

export const memoryItemSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1, { error: "Įrašykite, ką treneris turėtų įsiminti." }).max(200, { error: "Ne daugiau kaip 200 simbolių." }),
  createdAt: z.string().max(40),
});
export type MemoryItem = z.infer<typeof memoryItemSchema>;
export const MEMORY_MAX = 30;

/** Parse stored memory leniently: drop malformed items instead of failing the page. */
export function parseMemory(raw: unknown): MemoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const r = memoryItemSchema.safeParse(x);
    return r.success ? [r.data] : [];
  });
}

/* ───────────── quick actions ───────────── */

export const QUICK_ACTIONS = [
  { id: "nutrition", label: "Šiandienos mityba", prompt: "Išanalizuok mano šiandienos mitybą. Ko gali trūkti ir ką galėčiau pagerinti?" },
  { id: "activity", label: "Aktyvumas", prompt: "Kaip atrodo mano aktyvumas šiandien ir per pastarąją savaitę?" },
  { id: "recovery", label: "Atsistatymas", prompt: "Kaip sekasi atsistatyti? Įvertink miegą, energiją ir raumenų skausmą." },
  { id: "meal", label: "Pasiūlyk patiekalą", prompt: "Pasiūlyk subalansuotą patiekalą likusiai dienos daliai, atsižvelgdamas į tai, ką jau valgiau ir mano mitybos pasirinkimus." },
  { id: "workouts", label: "Treniruočių progresas", prompt: "Peržiūrėk mano paskutines treniruotes. Kur progresuoju, o kur stoviu vietoje, ir kodėl?" },
  { id: "week", label: "Savaitės apžvalga", prompt: "Apibendrink mano pastarąją savaitę: mityba, aktyvumas, treniruotės, miegas ir savijauta. Į ką sutelkti dėmesį kitą savaitę?" },
] as const;

/* ───────────── rate limiting ───────────── */

export const RATE_LIMIT = { perMinute: 6, perDay: 150 } as const;

/** Allowed to send another message, given timestamps (ms) of recent user messages? */
export function rateLimitCheck(recent: readonly number[], now: number): { ok: true } | { ok: false; reason: "minute" | "day" } {
  if (recent.filter((t) => now - t < 60_000).length >= RATE_LIMIT.perMinute) return { ok: false, reason: "minute" };
  if (recent.filter((t) => now - t < 86_400_000).length >= RATE_LIMIT.perDay) return { ok: false, reason: "day" };
  return { ok: true };
}

/* ───────────── stream protocol (NDJSON) ───────────── */

export type CoachEvent =
  | { type: "meta"; conversationId: string }
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "done"; messageId: string }
  | { type: "error"; message: string };

/** Incremental NDJSON parser: feed chunks, get complete events back. */
export function createEventParser() {
  let buffer = "";
  return (chunk: string): CoachEvent[] => {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    return lines.flatMap((l) => {
      if (!l.trim()) return [];
      try {
        return [JSON.parse(l) as CoachEvent];
      } catch {
        return [];
      }
    });
  };
}

/* ───────────── safe Markdown subset ───────────── */

export type Inline = { bold: boolean; text: string };
export type Block = { kind: "p"; parts: Inline[] } | { kind: "h"; parts: Inline[] } | { kind: "ul" | "ol"; items: Inline[][] };

export function parseInline(s: string): Inline[] {
  const parts: Inline[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > last) parts.push({ bold: false, text: s.slice(last, m.index) });
    parts.push({ bold: true, text: m[1]! });
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push({ bold: false, text: s.slice(last) });
  return parts;
}

/**
 * Paragraphs, headings (#… or a short line ending with ":"), bullet and
 * numbered lists, **bold**. Rendered as React text — never as HTML.
 */
export function parseMarkdownLite(src: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", parts: parseInline(para.join(" ")) });
    para = [];
  };
  for (const raw of src.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const bullet = /^[-•*]\s+(.*)$/.exec(line);
    const num = /^\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    if (bullet || num) {
      flush();
      const kind = bullet ? "ul" : "ol";
      const text = (bullet ?? num)![1]!;
      const prev = blocks.at(-1);
      if (prev && prev.kind === kind) prev.items.push(parseInline(text));
      else blocks.push({ kind, items: [parseInline(text)] });
    } else if (heading || (line.endsWith(":") && line.length <= 60 && !line.includes(". "))) {
      flush();
      blocks.push({ kind: "h", parts: parseInline((heading ? heading[1]! : line).replace(/\*\*/g, "")) });
    } else {
      para.push(line);
    }
  }
  flush();
  return blocks;
}
