"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/auth/form-parts";
import { ErrorState } from "@/components/common/states";
import type { BodyEntry } from "@/lib/body-progress";
import { CUSTOM_MAX } from "@/lib/validation/body";
import { deleteBodyEntry, discardUploadedPhoto, saveBodyEntry } from "@/server/actions/body";
import { prepareImage, uploadProgressPhoto } from "./photo-upload";
import { confirmDialog } from "@/components/common/confirm-dialog";

const s = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export function EntryDialog({
  open,
  onClose,
  entry,
  today,
  userId,
  photoUrls,
  customSuggestions,
}: {
  open: boolean;
  onClose: () => void;
  entry: BodyEntry | null;
  today: string;
  userId: string;
  photoUrls: Record<string, string>;
  customSuggestions: string[];
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:max-w-md">
        {open ? (
          <EntryForm
            key={entry?.id ?? "new"}
            entry={entry}
            today={today}
            userId={userId}
            photoUrl={entry?.photoPath ? (photoUrls[entry.photoPath] ?? null) : null}
            customSuggestions={customSuggestions}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EntryForm({
  entry,
  today,
  userId,
  photoUrl,
  customSuggestions,
  onClose,
}: {
  entry: BodyEntry | null;
  today: string;
  userId: string;
  photoUrl: string | null;
  customSuggestions: string[];
  onClose: () => void;
}) {
  const [v, setV] = useState({
    date: entry?.date ?? today,
    weightKg: s(entry?.weightKg),
    bodyFatPct: s(entry?.bodyFatPct),
    waistCm: s(entry?.waistCm),
    chestCm: s(entry?.chestCm),
    armCm: s(entry?.armCm),
    thighCm: s(entry?.thighCm),
    notes: entry?.notes ?? "",
  });
  const [custom, setCustom] = useState<Array<{ key: number; name: string; value: string }>>(
    () => Object.entries(entry?.custom ?? {}).map(([name, value], i) => ({ key: i, name, value: s(value) })),
  );
  const [photo, setPhoto] = useState<{ path: string | null; preview: string | null }>({ path: entry?.photoPath ?? null, preview: photoUrl });
  const [uploadedNow, setUploadedNow] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof v, val: string) => {
    setV((x) => ({ ...x, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  // However the dialog closes (X, outside tap, Atšaukti), a photo uploaded
  // here but never saved is removed from storage instead of being orphaned.
  const uploadedRef = useRef<string | null>(null);
  const savedRef = useRef(false);
  useEffect(() => {
    uploadedRef.current = uploadedNow;
  }, [uploadedNow]);
  useEffect(
    () => () => {
      if (uploadedRef.current && !savedRef.current) void discardUploadedPhoto(uploadedRef.current);
    },
    [],
  );

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const blob = await prepareImage(file);
      const path = await uploadProgressPhoto(userId, v.date, blob);
      if (uploadedNow) void discardUploadedPhoto(uploadedNow);
      setUploadedNow(path);
      setPhoto({ path, preview: URL.createObjectURL(blob) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Nepavyko įkelti nuotraukos.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = () =>
    start(async () => {
      setFormError(null);
      const res = await saveBodyEntry({
        id: entry?.id,
        ...v,
        custom: custom.filter((c) => c.name.trim() || c.value.trim()).map((c) => ({ name: c.name, value: c.value })),
        photoPath: photo.path,
      });
      if (res.status === "error") {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.message ?? "Nepavyko išsaugoti.");
        return;
      }
      savedRef.current = true;
      toast.success(res.message ?? "Išsaugota.");
      onClose();
    });

  const num = (k: keyof typeof v, label: string, placeholder?: string) => (
    <Field label={label} name={k} inputMode="decimal" placeholder={placeholder} value={v[k]} onChange={(e) => set(k, e.target.value)} error={errors[k]} />
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>{entry ? "Redaguoti matavimą" : "Naujas matavimas"}</DialogTitle>
        <DialogDescription>Užpildykite tik tai, ką išmatavote.</DialogDescription>
      </DialogHeader>
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {formError ? <ErrorState title={formError} /> : null}
        <Field label="Data" name="date" type="date" max={today} value={v.date} onChange={(e) => set("date", e.target.value)} error={errors.date} />
        <div className="grid grid-cols-2 gap-4">
          {num("weightKg", "Svoris (kg)", "pvz. 72,4")}
          {num("bodyFatPct", "Riebalai (%)", "Neprivaloma")}
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Apimtys (cm)</legend>
          <p className="text-xs text-muted-foreground">Matuokite toje pačioje vietoje ir panašiu paros metu.</p>
          <div className="grid grid-cols-2 gap-4">
            {num("waistCm", "Juosmuo")}
            {num("chestCm", "Krūtinė")}
            {num("armCm", "Ranka")}
            {num("thighCm", "Šlaunis")}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Kiti matavimai</legend>
          {custom.map((c, i) => (
            <div key={c.key} className="flex items-center gap-2">
              <Label className="sr-only" htmlFor={`cn-${c.key}`}>
                Matavimo pavadinimas
              </Label>
              <Input
                id={`cn-${c.key}`}
                list="custom-names"
                placeholder="Pavadinimas, pvz. kaklas"
                maxLength={30}
                value={c.name}
                onChange={(e) => setCustom((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                className="flex-1"
              />
              <Label className="sr-only" htmlFor={`cv-${c.key}`}>
                Reikšmė cm
              </Label>
              <div className="relative w-24 shrink-0">
                <Input
                  id={`cv-${c.key}`}
                  inputMode="decimal"
                  value={c.value}
                  onChange={(e) => setCustom((l) => l.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  className="pr-9 text-right"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">cm</span>
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label="Pašalinti matavimą" onClick={() => setCustom((l) => l.filter((_, j) => j !== i))}>
                <X />
              </Button>
            </div>
          ))}
          <datalist id="custom-names">
            {customSuggestions.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          {errors.custom ? <p className="text-sm text-destructive">{errors.custom}</p> : null}
          {custom.length < CUSTOM_MAX ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => setCustom((l) => [...l, { key: Date.now(), name: "", value: "" }])}>
              <Plus />
              Pridėti matavimą
            </Button>
          ) : null}
        </fieldset>

        <div className="space-y-2">
          <p className="text-sm font-medium">Nuotrauka</p>
          {photo.preview ? (
            <div className="relative overflow-hidden rounded-2xl bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL / local blob */}
              <img src={photo.preview} alt="Progreso nuotrauka" className="max-h-72 w-full object-contain" />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="absolute top-2 right-2"
                onClick={() => {
                  if (uploadedNow) void discardUploadedPhoto(uploadedNow);
                  setUploadedNow(null);
                  setPhoto({ path: null, preview: null });
                }}
              >
                <Trash2 />
                Pašalinti
              </Button>
            </div>
          ) : (
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border text-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}
              {uploading ? "Įkeliama…" : "Pridėti nuotrauką"}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Pasirinkti nuotrauką" onChange={(e) => onFile(e.target.files?.[0])} />
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Camera className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Nuotraukos privačios – matote tik jūs. Prieš įkeliant pašalinami vietos ir kiti metaduomenys.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="body-notes">Pastabos</Label>
          <Textarea id="body-notes" rows={2} maxLength={1000} placeholder="Neprivaloma" value={v.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>

        <div className="flex gap-2">
          {entry ? (
            <Button
              type="button"
              variant="destructive"
              size="lg"
              aria-label="Ištrinti įrašą"
              disabled={pending}
              onClick={async () => {
                if (!(await confirmDialog({ title: "Ištrinti šį įrašą?", body: "Kartu bus ištrinta ir nuotrauka. To atšaukti nebus galima.", confirmLabel: "Ištrinti", destructive: true }))) return;
                start(async () => {
                  const res = await deleteBodyEntry(entry.id);
                  if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
                  toast.success(res.message ?? "Ištrinta.");
                  onClose();
                });
              }}
            >
              <Trash2 />
            </Button>
          ) : (
            <Button type="button" variant="secondary" size="lg" onClick={onClose}>
              Atšaukti
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1" disabled={pending || uploading}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Išsaugoti
          </Button>
        </div>
      </form>
    </>
  );
}
