"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import {
  ACCEPT_ATTR,
  MAX_FILE_BYTES,
  fileTypeFromName,
  formatBytes,
} from "@/lib/documents";
import { titleFromFileName } from "@/lib/ingest/text";
import { createClient } from "@/lib/supabase/client";
import { DOCUMENTS_BUCKET } from "@/lib/supabase/config";
import { cn } from "@/lib/utils";

type Phase =
  | { kind: "idle" }
  | { kind: "uploading"; name: string; size: number; index: number; total: number }
  | { kind: "error"; message: string };

const NEW_FOLDER = "__new__";

type UploadResult = { ok: true; id: string } | { ok: false; message: string };

/** Nombre seguro para Storage: sin tildes, espacios ni símbolos raros. */
function safeName(name: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_");
  return clean.slice(-120) || "documento";
}

export function UploadDropzone({
  userId,
  folders,
}: {
  userId: string;
  folders: { id: string; name: string }[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);
  const [folderChoice, setFolderChoice] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);

  /** Sube un archivo y lo registra. Devuelve el resultado sin tocar la pantalla. */
  async function uploadOne(file: File, folderId: string | null): Promise<UploadResult> {
    const type = fileTypeFromName(file.name);
    if (!type) {
      return {
        ok: false,
        message: "Ese formato no se puede leer todavía. Probá con PDF, Word (.docx), EPUB o texto (.txt).",
      };
    }
    if (file.size > MAX_FILE_BYTES) {
      return {
        ok: false,
        message: `El archivo pesa ${formatBytes(file.size)}; el máximo es 50 MB. Si es un PDF escaneado, probá dividirlo en partes.`,
      };
    }

    const supabase = createClient();
    const id = crypto.randomUUID();
    const path = `${userId}/${id}/${safeName(file.name)}`;

    // Leemos el archivo entero antes de subirlo: en el celular, Chrome a veces no puede leer
    // el archivo elegido (p. ej. si está solo en la nube de Drive) y la subida muere sin avisar.
    let body: Blob;
    try {
      body = new Blob([await file.arrayBuffer()], { type: file.type });
    } catch {
      return {
        ok: false,
        message:
          "El teléfono no pudo leer el archivo. Si está en Drive, descargalo primero al teléfono (o a la compu) y elegilo desde ahí.",
      };
    }

    const { error: upErr } = await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .upload(path, body, { contentType: file.type || undefined, upsert: false });
    if (upErr) {
      return {
        ok: false,
        message: `No se pudo subir el archivo (${upErr.message || "sin detalle"}). Revisá la conexión y probá de nuevo.`,
      };
    }

    const { error: dbErr } = await supabase.from("documents").insert({
      id,
      title: titleFromFileName(file.name),
      file_path: path,
      file_name: file.name,
      file_type: type,
      file_size: file.size,
      folder_id: folderId,
    });
    if (dbErr) {
      await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
      return { ok: false, message: "No se pudo registrar el documento. Probá de nuevo." };
    }
    return { ok: true, id };
  }

  /** Resuelve la carpeta elegida; si pidió una nueva, la crea (o reutiliza una con el mismo nombre). */
  async function resolveFolder(): Promise<{ id: string | null } | { error: string }> {
    if (folderChoice !== NEW_FOLDER) return { id: folderChoice || null };
    const clean = newFolderName.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!clean) return { error: "Escribí un nombre para la carpeta nueva." };
    const existing = folders.find((f) => f.name.toLowerCase() === clean.toLowerCase());
    if (existing) return { id: existing.id };
    const { data, error } = await createClient().from("folders").insert({ name: clean }).select("id").single();
    if (error || !data) return { error: "No se pudo crear la carpeta. Probá de nuevo en un momento." };
    return { id: data.id };
  }

  async function handleFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (files.length === 0) return;
    setSkipped([]);

    const folder = await resolveFolder();
    if ("error" in folder) {
      setPhase({ kind: "error", message: folder.error });
      return;
    }

    const failed: string[] = [];
    let lastId: string | null = null;
    let lastMessage = "";
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setPhase({ kind: "uploading", name: file.name, size: file.size, index: i + 1, total: files.length });
      const result = await uploadOne(file, folder.id);
      if (result.ok) lastId = result.id;
      else {
        failed.push(file.name);
        lastMessage = result.message;
      }
    }

    // Un solo archivo: igual que siempre, pasa a su pantalla para ver el costo.
    if (files.length === 1) {
      if (lastId) router.push(`/dashboard/documents/${lastId}`);
      else setPhase({ kind: "error", message: lastMessage });
      return;
    }

    if (failed.length === 0) {
      router.push("/dashboard");
      return;
    }
    if (failed.length === files.length) {
      setPhase({ kind: "error", message: lastMessage });
      setSkipped(failed);
      return;
    }
    // Subió una parte: los que fallaron se listan para repetirlos, y lo subido ya está en la Biblioteca.
    setSkipped(failed);
    setPhase({
      kind: "error",
      message: `Se subieron ${files.length - failed.length} de ${files.length}. Los que faltan están abajo; podés volver a elegirlos. Lo ya subido está en la Biblioteca.`,
    });
    router.refresh();
  }

  const busy = phase.kind === "uploading";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 font-sans text-[14px]">
        <label className="flex items-center gap-2 text-muted-foreground">
          <span>Guardar en la carpeta:</span>
          <select
            value={folderChoice}
            disabled={busy}
            onChange={(e) => setFolderChoice(e.target.value)}
            className="min-h-10 max-w-[60vw] rounded-md border border-input bg-background px-2 text-foreground focus-visible:outline-2 focus-visible:outline-ring/60"
          >
            <option value="">Sin carpeta</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value={NEW_FOLDER}>＋ Carpeta nueva…</option>
          </select>
        </label>
        {folderChoice === NEW_FOLDER && (
          <input
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Nombre de la carpeta"
            maxLength={80}
            disabled={busy}
            autoFocus
            className="min-h-10 rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring/60"
          />
        )}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 text-center",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/60",
          dragging ? "border-primary bg-muted" : "border-border bg-card hover:border-ring/60",
          busy && "cursor-wait opacity-80"
        )}
      >
        <FileUp className="size-7 text-muted-foreground" aria-hidden="true" />
        {busy ? (
          <>
            <span className="font-sans text-[15px]">
              {phase.total > 1 ? `Subiendo ${phase.index} de ${phase.total}: ` : "Subiendo "}
              {phase.name}…
            </span>
            <span className="font-mono text-[11.5px] text-muted-foreground">{formatBytes(phase.size)}</span>
            <span className="mt-1 h-1 w-40 overflow-hidden rounded-full bg-muted">
              <span className="block h-full w-1/3 animate-[nodos-slide_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
            </span>
          </>
        ) : (
          <>
            <span className="font-sans text-[15px]">
              <span className="hidden md:inline">Arrastrá uno o varios archivos acá o </span>
              <span className="text-primary underline underline-offset-4">
                <span className="md:hidden">Elegí archivos</span>
                <span className="hidden md:inline">elegí uno</span>
              </span>
            </span>
            <span className="font-mono text-[11.5px] text-muted-foreground">
              PDF · PDF escaneado · Word · EPUB · TXT — hasta 50 MB
            </span>
          </>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTR}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = "";
          handleFiles(picked);
        }}
      />

      {phase.kind === "error" && (
        <p role="status" className="mt-4 rounded-md border border-border bg-muted px-3 py-2.5 font-sans text-[13.5px] leading-relaxed">
          {phase.message}
        </p>
      )}

      {skipped.length > 0 && (
        <ul className="mt-3 list-disc pl-5 font-sans text-[13px] text-muted-foreground">
          {skipped.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      )}

      <p className="mt-6 font-sans text-[12.5px] leading-relaxed text-muted-foreground">
        Tus archivos quedan en un espacio privado: solo vos podés verlos. Para procesarlos, el texto
        se envía a Claude (Anthropic); no subas material clínico ni datos de pacientes.
      </p>
    </div>
  );
}
