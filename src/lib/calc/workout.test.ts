import { describe, expect, it } from "vitest";
import { detectNewRecords, recordFromSet, formatClock, formatPerformance, personalRecords, restRemaining, summarizeWorkout, volumeLoad, type SetRecord } from "./workout";

const sets = (w: number, reps: number[], completed = true): SetRecord[] => reps.map((r) => ({ weightKg: w, reps: r, completed }));

describe("workout records and summary", () => {
  it("formats bodyweight and decimal weights the Lithuanian way", () => {
    expect(formatPerformance(sets(0, [12, 10]))).toBe("Kūno svoris × 12/10");
    expect(formatPerformance(sets(52.5, [5]))).toBe("52,5 kg × 5");
  });

  it("volume counts completed sets only", () => {
    expect(volumeLoad([...sets(50, [6, 6]), ...sets(60, [3], false)])).toBe(600);
  });

  it("first session sets no records; later ones are detected", () => {
    const empty = personalRecords([]);
    expect(detectNewRecords(empty, sets(50, [6]))).toEqual({ heaviest: false, e1rm: false, repsAtHeaviest: false });
    const prev = personalRecords(sets(50, [6, 6]));
    expect(detectNewRecords(prev, sets(52.5, [5]))).toMatchObject({ heaviest: true });
    expect(detectNewRecords(prev, sets(50, [8]))).toMatchObject({ heaviest: false, repsAtHeaviest: true, e1rm: true });
    expect(detectNewRecords(prev, sets(45, [8]))).toEqual({ heaviest: false, e1rm: false, repsAtHeaviest: false });
  });

  it("summarises a workout against last time and history", () => {
    const s = summarizeWorkout({
      exercises: [
        { exerciseId: "bench", sets: sets(50, [7, 6]) },
        { exerciseId: "row", sets: sets(40, [10, 10]) },
      ],
      previousByExercise: new Map([["bench", sets(50, [6, 6])]]),
      historyByExercise: new Map([["bench", sets(50, [6, 6])]]),
      startedAt: "2026-11-29T15:00:00Z",
      finishedAt: "2026-11-29T16:05:00Z",
    });
    expect(s.exercises[0]).toMatchObject({
      previous: "50 kg × 6/6",
      current: "50 kg × 7/6",
      progress: { status: "improved", by: "reps" },
      records: { repsAtHeaviest: true },
      volumeKg: 650,
    });
    expect(s.exercises[1]).toMatchObject({ previous: null, progress: { status: "new" } });
    expect(s).toMatchObject({ totalVolumeKg: 1450, completedSets: 4, durationMin: 65, recordCount: 1 });
  });

  it("rest timer survives tab sleep and formats as m:ss", () => {
    expect(restRemaining(10_000, 0)).toBe(10);
    expect(restRemaining(10_000, 9_001)).toBe(1);
    expect(restRemaining(10_000, 60_000)).toBe(0);
    expect(formatClock(90)).toBe("1:30");
    expect(formatClock(5)).toBe("0:05");
  });
});


describe("recordFromSet", () => {
  const history = { heaviestKg: 80, bestE1RM: 100, mostRepsAtHeaviest: 6 };
  it("celebrates a heavier set once", () => {
    expect(recordFromSet(history, [], { weightKg: 82.5, reps: 3 })?.kind).toBe("heaviest");
    // a second set at the same new weight is not a new record
    expect(recordFromSet(history, [{ weightKg: 82.5, reps: 3, completed: true }], { weightKg: 82.5, reps: 3 })).toBeNull();
    // but an even heavier one is
    expect(recordFromSet(history, [{ weightKg: 82.5, reps: 3, completed: true }], { weightKg: 85, reps: 1 })?.text).toBe("Naujas svorio rekordas: 85 kg");
  });
  it("celebrates more reps at the top weight", () => {
    expect(recordFromSet(history, [], { weightKg: 80, reps: 7 })?.kind).toBe("repsAtHeaviest");
  });
  it("is quiet for normal sets and first-ever sessions", () => {
    expect(recordFromSet(history, [], { weightKg: 70, reps: 8 })).toBeNull();
    expect(recordFromSet({ heaviestKg: null, bestE1RM: null, mostRepsAtHeaviest: null }, [], { weightKg: 100, reps: 5 })).toBeNull();
  });
});
