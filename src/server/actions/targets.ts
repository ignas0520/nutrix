"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { getAiProvider, isAiConfigured, safetyRules } from "@/server/ai";
import { agePolicy } from "@/lib/safety/age";
import { toVilniusDate } from "@/lib/date";
import { proposeTargets, type ProposedTargets } from "@/lib/calc/targets";
import { GOAL_OPTIONS } from "@/lib/profile-options";
import type { ActionResult } from "./nutrition";

export interface TargetProposal {
  proposal: ProposedTargets;
  /** AI coach text, or a deterministic fallback (ai = false). */
  summary: string;
  tips: string[];
  ai: boolean;
  isMinor: boolean;
  facts: { heightCm: number | null; weightKg: number | null; weighedOn: string | null; age: number | null; goals: string[] };
}

const TIPS_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    tips: { type: "array", items: { type: "string" } },
  },
  required: ["summary", "tips"],
  additionalProperties: false,
} as const;
const tipsOut = z.object({ summary: z.string(), tips: z.array(z.string()) });

const TASK = [
  "UŽDUOTIS: tu esi NUTRIX AI treneris. Paaiškink vartotojui jo naujus dienos orientyrus ir duok praktiškų patarimų. Atsakyk TIK JSON pagal schemą, lietuviškai.",
  "- Skaičiai jau apskaičiuoti formulėmis – NEKEISK jų ir nesugalvok naujų skaičių (kalorijų, gramų, svorio tikslų ar tempo).",
  "- summary: 1–2 sakiniai, kodėl tokie orientyrai tinka pagal profilį. Draugiškai, be spaudimo.",
  "- tips: 3–5 trumpi, konkretūs patarimai, kaip juos pasiekti kasdien (pvz. baltymų šaltiniai prie kiekvieno valgio, vanduo, žingsniai).",
  "- Orientyrai yra gairės, ne ribos. Nesiūlyk badauti, praleisti valgių ar „atsidirbti“ maisto sportu. Jokių medicininių diagnozių.",
].join("\n");

/** Formula-based daily targets + the AI coach's explanation and tips. Nothing is saved here. */
export async function proposeDailyTargets(): Promise<{ status: "success"; data: TargetProposal } | { status: "error"; message: string }> {
  await requireUser();
  const today = toVilniusDate();
  const { profile, latestWeighIn } = await getProfile();
  const policy = agePolicy(profile.date_of_birth, today);
  const weightKg = latestWeighIn?.weightKg ?? null;
  const proposal = proposeTargets({
    policy,
    weightKg,
    heightCm: profile.height_cm,
    sex: profile.sex,
    activityLevel: profile.activity_level,
    goals: profile.goals,
  });
  const goalLabels = profile.goals.map((g) => GOAL_OPTIONS.find((o) => o.value === g)?.label ?? g);
  const facts = { heightCm: profile.height_cm, weightKg, weighedOn: latestWeighIn?.measuredOn ?? null, age: policy.age, goals: goalLabels };
  const fallback = {
    summary: proposal.missing.length
      ? `Orientyrai apskaičiuoti iš turimų duomenų. Kad būtų tikslesni, papildykite: ${proposal.missing.join(", ")}.`
      : "Orientyrai apskaičiuoti pagal jūsų ūgį, svorį, amžių, aktyvumą ir tikslus.",
    tips: proposal.reasons,
  };

  if (!isAiConfigured()) return { status: "success", data: { proposal, ...fallback, ai: false, isMinor: policy.group !== "adult", facts } };

  const data = [
    `Ūgis: ${facts.heightCm ?? "nenurodyta"} cm; svoris: ${weightKg ?? "nenurodyta"} kg${facts.weighedOn ? ` (${facts.weighedOn})` : ""}; amžius: ${policy.age ?? "nenurodyta"}; lytis: ${profile.sex}; aktyvumas: ${profile.activity_level ?? "nenurodyta"}.`,
    `Tikslai: ${goalLabels.join(", ") || "nenurodyti"}.`,
    `Apskaičiuoti orientyrai: ${proposal.kcal ? `energija ~${proposal.kcal} kcal` : "kalorijų orientyro nėra"}; baltymai ${proposal.proteinG ?? "—"} g; skaidulos ${proposal.fiberG} g; vanduo ${proposal.waterMl} ml; žingsniai ${proposal.steps}.`,
    `Paaiškinimai: ${proposal.reasons.join(" ")}`,
    proposal.missing.length ? `Trūksta duomenų: ${proposal.missing.join(", ")}.` : "",
  ].join("\n");

  try {
    const res = await getAiProvider().generate({
      system: `${safetyRules({ isMinor: policy.group !== "adult" })}\n\n${TASK}`,
      messages: [{ role: "user", content: [{ type: "text", text: data }] }],
      jsonSchema: TIPS_SCHEMA,
      latency: "fast",
      maxTokens: 1500,
    });
    const out = tipsOut.parse(JSON.parse(res.text));
    const tips = out.tips.map((t) => t.replace(/\s+/g, " ").trim().slice(0, 240)).filter(Boolean).slice(0, 5);
    if (!tips.length) throw new Error("no tips");
    return { status: "success", data: { proposal, summary: out.summary.trim().slice(0, 400), tips, ai: true, isMinor: policy.group !== "adult", facts } };
  } catch (e) {
    console.error("[targets] AI tips failed", e instanceof Error ? e.message : e);
    return { status: "success", data: { proposal, ...fallback, ai: false, isMinor: policy.group !== "adult", facts } };
  }
}

const saveSchema = z.object({
  kcal: z.number().int().min(800).max(6000).nullable(),
  proteinG: z.number().int().min(0).max(400).nullable(),
  fiberG: z.number().int().min(0).max(100).nullable(),
  waterMl: z.number().int().min(0).max(10000).nullable(),
  steps: z.number().int().min(0).max(100000).nullable(),
});

/** Save the (possibly edited) targets from today on. Minors never get a calorie target. */
export async function saveDailyTargets(input: unknown): Promise<ActionResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Patikrinkite skaičius: energija 800–6000 kcal, baltymai iki 400 g, skaidulos iki 100 g." };
  const { user, supabase } = await requireUser();
  const today = toVilniusDate();
  const { profile } = await getProfile();
  const policy = agePolicy(profile.date_of_birth, today);
  const v = parsed.data;
  const { error } = await supabase.from("daily_goals").upsert(
    {
      user_id: user.id,
      effective_from: today,
      kcal: policy.allowFormulaCalorieTargets ? v.kcal : null,
      protein_g: v.proteinG,
      fiber_g: v.fiberG,
      water_ml: v.waterMl,
      steps: v.steps,
      source: "estimate",
      note: "NUTRIX pasiūlymas pagal profilį, patvirtintas vartotojo.",
    },
    { onConflict: "user_id,effective_from" },
  );
  if (error) return { status: "error", message: "Nepavyko išsaugoti orientyrų." };
  revalidatePath("/dashboard");
  revalidatePath("/coach");
  return { status: "success", message: "Dienos orientyrai išsaugoti." };
}
