"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteExercise } from "@/server/actions/workouts";
import { confirmDialog } from "@/components/common/confirm-dialog";

export function DeleteExerciseButton({ exerciseId }: { exerciseId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="destructive"
      disabled={pending}
      onClick={async () => {
        if (!(await confirmDialog({ title: "Ištrinti šį pratimą?", confirmLabel: "Ištrinti", destructive: true }))) return;
        start(async () => {
          const res = await deleteExercise(exerciseId);
          if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
          toast.success(res.message ?? "Ištrinta.");
          router.push("/workouts/exercises");
        });
      }}
    >
      <Trash2 />
      Ištrinti
    </Button>
  );
}
