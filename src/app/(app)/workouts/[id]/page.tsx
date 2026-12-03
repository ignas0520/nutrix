import { notFound } from "next/navigation";
import { WorkoutLogger } from "@/components/workouts/workout-logger";
import { getExerciseLibrary, getWorkout } from "@/server/dal/workouts";
import { uuid } from "@/lib/validation/nutrition";

export const metadata = { title: "Treniruotė" };

export default async function WorkoutPage({ params }: PageProps<"/workouts/[id]">) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const [workout, library] = await Promise.all([getWorkout(id), getExerciseLibrary()]);
  if (!workout) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <WorkoutLogger workout={workout} library={library} />
    </div>
  );
}
