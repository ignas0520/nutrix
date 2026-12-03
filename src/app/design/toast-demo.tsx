"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function ToastDemo() {
  return (
    <Button variant="outline" onClick={() => toast.success("Pranešimo pavyzdys", { description: "Toast komponentas veikia." })}>
      Rodyti pranešimą
    </Button>
  );
}
