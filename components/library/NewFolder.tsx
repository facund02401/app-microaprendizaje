"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FolderPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/** Crea una carpeta nueva en la Biblioteca. */
export function NewFolder() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!clean) {
      setError("Escribí un nombre para la carpeta.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: dbError } = await createClient().from("folders").insert({ name: clean });
    setBusy(false);
    if (dbError) {
      setError("No se pudo crear la carpeta. Probá de nuevo en un momento.");
      return;
    }
    setName("");
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border px-4 font-sans text-[14px] hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/60"
      >
        <FolderPlus className="size-4" />
        Nueva carpeta
      </button>
    );
  }

  return (
    <form onSubmit={create} className="flex flex-wrap items-center gap-2 font-sans text-[14px]">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Nombre de la carpeta"
        maxLength={80}
        autoFocus
        className="min-h-10 rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring/60"
      />
      <button type="submit" disabled={busy} className="min-h-10 rounded-md border border-border px-4 hover:bg-muted disabled:opacity-60">
        {busy ? "Creando…" : "Crear"}
      </button>
      <button type="button" onClick={() => setOpen(false)} disabled={busy} className="min-h-10 px-2 text-muted-foreground hover:text-foreground">
        Cancelar
      </button>
      {error && (
        <span role="status" className="text-muted-foreground">
          {error}
        </span>
      )}
    </form>
  );
}
