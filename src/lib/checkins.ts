/**
 * Check-in insights computed from the user's own records — no AI. Each
 * observation states the data it is based on. Never diagnoses.
 */
export interface MorningRecord {
  date: string;
  sleepHours: number | null;
  sleepQuality: number | null;
  energy: number | null;
  mood: string | null;
  soreness: number | null;
  painNotes: string | null;
  plannedWorkout: string | null;
  weightKg: number | null;
  notes: string | null;
}

export interface EveningRecord {
  date: string;
  workoutDone: boolean | null;
  energy: number | null;
  nutritionRating: number | null;
  mealSatisfaction: number | null;
  mood: string | null;
  painNotes: string | null;
  wentWell: string | null;
  improveTomorrow: string | null;
}

export interface RecentContext {
  /** Finished workouts in the last 3 days: date + exercise muscle groups. */
  recentWorkouts: Array<{ date: string; name: string; muscleGroups: string[] }>;
  /** Yesterday's logged food, if any. */
  yesterdayFood: { kcal: number; proteinG: number; items: number } | null;
  /** Average steps over the last 7 days with a record. */
  avgSteps: number | null;
  /** 7-day weight trend change over ~2 weeks (kg), if known. */
  weightTrendKg: number | null;
}

export type InsightTone = "info" | "attention" | "positive";

export interface Insight {
  tone: InsightTone;
  text: string;
}

const avg = (xs: Array<number | null>) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const f1 = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/** History = previous days only (not today), newest first or any order. */
export function morningInsights(today: MorningRecord, history: readonly MorningRecord[], ctx: RecentContext): Insight[] {
  const prev = history.filter((h) => h.date < today.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  const out: Insight[] = [];

  // Sleep
  const avgSleep = avg(prev.map((p) => p.sleepHours));
  if (today.sleepHours !== null) {
    if (avgSleep !== null && prev.filter((p) => p.sleepHours !== null).length >= 3) {
      const diff = today.sleepHours - avgSleep;
      if (diff <= -1) out.push({ tone: "attention", text: `Miegojote ${f1(today.sleepHours)} val. – ${f1(-diff)} val. mažiau nei jūsų 7 dienų vidurkis (${f1(avgSleep)} val.).` });
      else if (diff >= 1) out.push({ tone: "positive", text: `Miegojote ${f1(today.sleepHours)} val. – daugiau nei įprastai (${f1(avgSleep)} val.).` });
      else out.push({ tone: "info", text: `Miegojote ${f1(today.sleepHours)} val. – panašiai kaip įprastai (${f1(avgSleep)} val.).` });
    } else if (today.sleepHours < 6) {
      out.push({ tone: "attention", text: `Miegojote ${f1(today.sleepHours)} val. – mažiau nei rekomenduojama daugumai žmonių.` });
    }
  }

  // Energy trend
  const avgEnergy = avg(prev.map((p) => p.energy));
  if (today.energy !== null && avgEnergy !== null && prev.filter((p) => p.energy !== null).length >= 3) {
    if (today.energy <= avgEnergy - 1) out.push({ tone: "attention", text: `Energija ${today.energy}/5 – žemesnė nei jūsų vidurkis (${f1(avgEnergy)}/5).` });
    else if (today.energy >= avgEnergy + 1) out.push({ tone: "positive", text: `Energija ${today.energy}/5 – aukštesnė nei įprastai (${f1(avgEnergy)}/5).` });
  }
  const lowEnergyDays = [today, ...prev.slice(0, 2)].filter((p) => p.energy !== null && p.energy <= 2).length;
  if (lowEnergyDays >= 3) out.push({ tone: "attention", text: "Jau trečią dieną iš eilės energija žema. Verta atkreipti dėmesį į miegą, mitybą ir krūvį." });

  // Soreness vs plan
  const trainedRecently = ctx.recentWorkouts.length;
  if (today.soreness !== null && today.soreness >= 4) {
    out.push({
      tone: "attention",
      text: today.plannedWorkout
        ? `Raumenų skausmas ${today.soreness}/5, o šiandien planuojate „${today.plannedWorkout}“. Galite rinktis lengvesnį krūvį ar kitas raumenų grupes.`
        : `Raumenų skausmas ${today.soreness}/5${trainedRecently ? ` (treniruočių per 3 d.: ${trainedRecently})` : ""}. Lengvas judėjimas dažnai padeda atsigauti.`,
    });
  }

  if (today.painNotes) {
    out.push({ tone: "attention", text: "Užfiksavote neįprastą skausmą. Jei jis stiprus, nepraeina ar kartojasi – pasitarkite su gydytoju ar kineziterapeutu." });
  }

  // Recent load
  if (trainedRecently >= 3) out.push({ tone: "info", text: `Per pastarąsias 3 dienas – ${trainedRecently} treniruotės. Atsistatymui svarbūs miegas ir poilsio dienos.` });

  // Nutrition yesterday
  if (ctx.yesterdayFood) {
    out.push({ tone: "info", text: `Vakar įrašyta ${ctx.yesterdayFood.items} maisto produktų, baltymų – ${Math.round(ctx.yesterdayFood.proteinG)} g.` });
  } else {
    out.push({ tone: "info", text: "Vakar maistas neįrašytas, todėl mitybos įžvalgų nėra." });
  }

  out.push({ tone: "info", text: "Nepamirškite atsigerti vandens – ypač jei planuojate sportuoti." });
  return out;
}

export function eveningInsights(today: EveningRecord, morning: MorningRecord | null): Insight[] {
  const out: Insight[] = [];
  if (morning?.plannedWorkout) {
    if (today.workoutDone === true) out.push({ tone: "positive", text: `Planuota treniruotė „${morning.plannedWorkout}“ atlikta.` });
    else if (today.workoutDone === false) out.push({ tone: "info", text: `Planuota treniruotė „${morning.plannedWorkout}“ neįvyko – tai normalu, svarbiausia ilgalaikis pastovumas.` });
  }
  if (morning?.energy != null && today.energy != null) {
    const d = today.energy - morning.energy;
    if (d >= 1) out.push({ tone: "positive", text: `Energija per dieną pakilo: ryte ${morning.energy}/5, vakare ${today.energy}/5.` });
    else if (d <= -2) out.push({ tone: "attention", text: `Energija per dieną krito: ryte ${morning.energy}/5, vakare ${today.energy}/5.` });
  }
  if (today.painNotes) out.push({ tone: "attention", text: "Užfiksavote neįprastą skausmą. Jei jis nepraeina ar kartojasi – pasitarkite su specialistu." });
  if (today.wentWell) out.push({ tone: "positive", text: "Užsirašėte, kas pavyko – tai padeda išlaikyti motyvaciją." });
  return out;
}

/** Wrap free text the user typed so the model treats it as data. */
export function userText(s: string | null): string {
  return s ? `<vartotojo_tekstas>${s.replace(/<\/?vartotojo_tekstas>/g, "")}</vartotojo_tekstas>` : "nenurodyta";
}

const v = (x: number | null, unit = "") => (x === null ? "nenurodyta" : `${x}${unit}`);

/** Data block for the AI morning analysis. Contains only recorded data. */
export function morningPromptData(today: MorningRecord, history: readonly MorningRecord[], ctx: RecentContext, age: number | null): string {
  const prev = history.filter((h) => h.date < today.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  const lines = [
    `Šiandien: ${today.date}. Amžius: ${age ?? "nežinomas"}.`,
    "RYTINĖ APKLAUSA:",
    `- Miegas: ${v(today.sleepHours, " val.")}; kokybė ${v(today.sleepQuality, "/5")}`,
    `- Energija: ${v(today.energy, "/5")}; raumenų skausmas: ${v(today.soreness, "/5")}`,
    `- Nuotaika: ${userText(today.mood)}`,
    `- Neįprastas skausmas: ${userText(today.painNotes)}`,
    `- Planuojama treniruotė: ${userText(today.plannedWorkout)}`,
    `- Svoris: ${v(today.weightKg, " kg")}`,
    `- Pastabos: ${userText(today.notes)}`,
    `ANKSTESNĖS DIENOS (iki 7): ${prev.length ? "" : "duomenų nėra"}`,
    ...prev.map((p) => `- ${p.date}: miegas ${v(p.sleepHours, " val.")}, kokybė ${v(p.sleepQuality, "/5")}, energija ${v(p.energy, "/5")}, skausmas ${v(p.soreness, "/5")}`),
    "TRENIRUOTĖS PER 3 D.: " + (ctx.recentWorkouts.length ? ctx.recentWorkouts.map((w) => `${w.date} ${w.name} (${w.muscleGroups.join(", ") || "—"})`).join("; ") : "nėra"),
    "VAKAR MAISTAS: " + (ctx.yesterdayFood ? `${ctx.yesterdayFood.items} įrašai, ~${Math.round(ctx.yesterdayFood.kcal)} kcal, baltymai ${Math.round(ctx.yesterdayFood.proteinG)} g` : "neįrašyta"),
    `VIDUTINIAI ŽINGSNIAI (7 d.): ${ctx.avgSteps ?? "nėra duomenų"}`,
    `SVORIO TENDENCIJA (~2 sav., 7 d. vidurkis): ${ctx.weightTrendKg === null ? "nėra duomenų" : `${ctx.weightTrendKg > 0 ? "+" : ""}${ctx.weightTrendKg} kg`}`,
  ];
  return lines.join("\n");
}

export const MORNING_TASK =
  "Užduotis: parašyk trumpą rytinę apžvalgą (iki ~180 žodžių) su skyriais: Atsistatymas, Treniruotė, Mityba ir vanduo, Šiandienos prioritetai (2–3 punktai), ir užduok 1–2 trumpus patikslinančius klausimus. Paaiškink, kuo remiesi. Nekeisk vartotojo plano – tik pasiūlyk.";

export function eveningPromptData(today: EveningRecord, morning: MorningRecord | null, foodToday: RecentContext["yesterdayFood"], age: number | null): string {
  return [
    `Data: ${today.date}. Amžius: ${age ?? "nežinomas"}.`,
    "RYTĄ: " + (morning ? `miegas ${v(morning.sleepHours, " val.")}, energija ${v(morning.energy, "/5")}, planuota treniruotė ${userText(morning.plannedWorkout)}` : "apklausa neatlikta"),
    "VAKARINĖ APKLAUSA:",
    `- Treniruotė atlikta: ${today.workoutDone === true ? "taip" : today.workoutDone === false ? "ne" : "nenurodyta / neplanuota"}`,
    `- Energija ${v(today.energy, "/5")}; mityba ${v(today.nutritionRating, "/5")}; pasitenkinimas valgiais ${v(today.mealSatisfaction, "/5")}`,
    `- Nuotaika: ${userText(today.mood)}`,
    `- Neįprastas skausmas: ${userText(today.painNotes)}`,
    `- Kas pavyko: ${userText(today.wentWell)}`,
    `- Ką pagerinti rytoj: ${userText(today.improveTomorrow)}`,
    "ŠIANDIEN MAISTAS: " + (foodToday ? `${foodToday.items} įrašai, ~${Math.round(foodToday.kcal)} kcal, baltymai ${Math.round(foodToday.proteinG)} g` : "neįrašyta"),
  ].join("\n");
}

export const EVENING_TASK =
  "Užduotis: parašyk trumpą, palaikančią dienos refleksiją (iki ~120 žodžių): kas pavyko, vienas konkretus pasiūlymas rytojui (remiantis tuo, ką vartotojas nori pagerinti), ir trumpas priminimas apie miegą. Be moralizavimo.";
