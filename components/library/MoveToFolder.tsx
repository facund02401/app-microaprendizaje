"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Mueve un texto a una carpeta (o lo saca de ella). Solo avisa "Movido" cuando Supabase confirmó. */
export function MoveToFolder({
  documentId,
  folderId,
  folders,
  className,
}: {
  documentId: string;
  folderId: string | null;
  folders: { id: string; name: string }[];
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function move(next: string) {
    setBusy(true);
    setError(null);
    const { error: dbError } = await createClient()
      .from("documents")
      .update({ folder_id: next || null })
      .eq("id", documentId);
    setBusy(false);
    if (dbError) return setError("No se pudo mover.");
    router.refresh();
  }

  return (
    <label className={cn("flex items-center gap-2 py-1 font-sans text-[13px] text-muted-foreground", className)}>
      <span>Carpeta:</span>
      <select
        value={folderId ?? ""}
        disabled={busy}
        onChange={(e) => move(e.target.value)}
        className="min-h-10 max-w-[40vw] rounded-md border border-input bg-background px-2 text-foreground focus-visible:outline-2 focus-visible:outline-ring/60"
      >
        <option value="">Sin carpeta</option>
        {folders.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      {error && <span role="status">{error}</span>}
    </label>
  );
}
