"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Renombrar o eliminar una carpeta. Eliminarla no borra los textos: vuelven a "Sin carpeta". */
export function FolderActions({ folderId, name }: { folderId: string; name: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "rename" | "delete">("idle");
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    const clean = value.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!clean) {
      setError("El nombre no puede quedar vacío.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: dbError } = await createClient().from("folders").update({ name: clean }).eq("id", folderId);
    setBusy(false);
    if (dbError) return setError("No se pudo guardar. Probá de nuevo en un momento.");
    setMode("idle");
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    setError(null);
    const { error: dbError } = await createClient().from("folders").delete().eq("id", folderId);
    setBusy(false);
    if (dbError) return setError("No se pudo eliminar. Probá de nuevo en un momento.");
    router.refresh();
  }

  const btn = "min-h-10 px-2 font-sans text-[13px] text-muted-foreground hover:text-foreground";

  if (mode === "rename") {
    return (
      <form onSubmit={rename} className="flex flex-wrap items-center gap-2 font-sans text-[13.5px]">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={80}
          autoFocus
          className="min-h-10 rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring/60"
        />
        <button type="submit" disabled={busy} className="min-h-10 rounded-md border border-border px-3 hover:bg-muted disabled:opacity-60">
          {busy ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" onClick={() => setMode("idle")} disabled={busy} className={btn}>
          Cancelar
        </button>
        {error && <span role="status" className="text-muted-foreground">{error}</span>}
      </form>
    );
  }

  if (mode === "delete") {
    return (
      <div className="flex flex-wrap items-center gap-2 font-sans text-[13px] text-muted-foreground">
        <span>Los textos de esta carpeta no se borran: pasan a «Sin carpeta».</span>
        <button onClick={remove} disabled={busy} className="min-h-10 rounded-md border border-border px-3 text-foreground hover:bg-muted disabled:opacity-60">
          {busy ? "Eliminando…" : "Eliminar carpeta"}
        </button>
        <button onClick={() => setMode("idle")} disabled={busy} className={btn}>
          Cancelar
        </button>
        {error && <span role="status">{error}</span>}
      </div>
    );
  }

  return (
    <div className="flex items-center">
      <button
        onClick={() => {
          setValue(name);
          setMode("rename");
        }}
        className={btn}
      >
        Renombrar
      </button>
      <button onClick={() => setMode("delete")} className={btn}>
        Eliminar
      </button>
    </div>
  );
}
