import Link from "next/link";
import { Plus } from "lucide-react";
import { NodeSizeSetting } from "@/components/library/NodeSizeSetting";
import { parseNodeSize, type NodeSize } from "@/lib/node-size";
import { AppHeader } from "@/components/shell/AppHeader";
import { NewFolder } from "@/components/library/NewFolder";
import { FolderActions } from "@/components/library/FolderActions";
import { LibraryCard } from "@/components/library/LibraryCard";
import { countSections } from "@/lib/documents";
import { loadReadingWpm } from "@/lib/reading-pace-server";
import { mockBook } from "@/lib/mock-data";
import { supabaseConfigured } from "@/lib/supabase/config";
import { getUser } from "@/lib/supabase/server";
import { estimatedMinutes, flatNodes } from "@/types";
import type { DocumentRow } from "@/types";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  let documents: (DocumentRow & { document_sections?: { status: string }[] })[] = [];
  let signedIn = false;
  let nodeSize: NodeSize = "short";
  let wpm: number | undefined;
  let folders: { id: string; name: string }[] = [];

  if (supabaseConfigured) {
    const { supabase, user } = await getUser();
    signedIn = Boolean(user);
    nodeSize = parseNodeSize(user?.user_metadata?.node_size);
    if (user) {
      const { data } = await supabase
        .from("documents")
        .select("*, document_sections(status)")
        .order("created_at", { ascending: false });
      documents = (data ?? []) as typeof documents;
      // Si la tabla de carpetas todavía no existe (migración 007 sin aplicar), la Biblioteca sigue igual.
      const { data: folderData } = await supabase.from("folders").select("id, name").order("created_at");
      folders = folderData ?? [];
      wpm = await loadReadingWpm(supabase);
    }
  }

  const folderIds = new Set(folders.map((f) => f.id));
  const loose = documents.filter((d) => !d.folder_id || !folderIds.has(d.folder_id));
  const card = (doc: (typeof documents)[number]) => (
    <li key={doc.id}>
      <LibraryCard doc={doc} counts={countSections(doc.document_sections)} wpm={wpm} folders={folders} />
    </li>
  );

  const sampleNodes = flatNodes(mockBook);

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader trail={[{ label: "Biblioteca" }]} signedIn={signedIn} />

      <main className="bg-editor flex-1 px-4 py-10 sm:px-6 sm:py-16">
        <div className="mx-auto max-w-[68ch]">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h1 className="font-serif text-[30px] font-bold">Biblioteca</h1>
            {signedIn && (
              <Link
                href="/dashboard/upload"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-primary px-4 font-sans text-[14px] font-medium text-primary-foreground hover:bg-primary/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/60"
              >
                <Plus className="size-4" />
                Subir documento
              </Link>
            )}
          </div>

          {signedIn && <NodeSizeSetting initial={nodeSize} />}

          {signedIn && (
            <div className="mb-6">
              <NewFolder />
            </div>
          )}

          {folders.map((folder) => {
            const inside = documents.filter((d) => d.folder_id === folder.id);
            return (
              <details key={folder.id} open className="mb-6">
                <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-3 font-serif text-[19px] font-semibold">
                  <span>
                    📁 {folder.name}
                    <span className="ml-2 font-mono text-[11.5px] font-normal text-muted-foreground">{inside.length}</span>
                  </span>
                </summary>
                <div className="mb-2">
                  <FolderActions folderId={folder.id} name={folder.name} />
                </div>
                {inside.length > 0 ? (
                  <ul className="space-y-3">{inside.map(card)}</ul>
                ) : (
                  <p className="font-sans text-[13.5px] text-muted-foreground">
                    Carpeta vacía. Mové un texto acá con el selector «Carpeta» de su tarjeta.
                  </p>
                )}
              </details>
            );
          })}

          {folders.length > 0 && loose.length > 0 && (
            <h2 className="mb-3 font-serif text-[19px] font-semibold text-muted-foreground">Sin carpeta</h2>
          )}

          <ul className="space-y-3">
            {loose.map(card)}

            <li>
              <Link
                href={`/reader/${mockBook.documentId}`}
                className="block rounded-lg border border-border bg-card p-5 hover:border-ring/60 focus-visible:outline-2 focus-visible:outline-ring/60"
              >
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 className="font-serif text-[19px] font-semibold">{mockBook.title}</h2>
                  <span className="font-mono text-[11.5px] whitespace-nowrap text-muted-foreground">
                    {sampleNodes.length} nodos · ⏱ {estimatedMinutes(sampleNodes[0].node)} min c/u
                  </span>
                </div>
                <p className="font-sans text-[13px] text-muted-foreground">
                  {mockBook.author} · texto de prueba (contenido inventado)
                </p>
              </Link>
            </li>
          </ul>

          {signedIn && documents.length === 0 && (
            <p className="mt-8 font-sans text-[14px] leading-relaxed text-muted-foreground">
              Todavía no subiste textos. Podés subir PDF (también escaneados), Word, EPUB o texto plano:
              Nodos los divide en micro-dosis de 5 a 10 minutos sin tocar las palabras del autor.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
