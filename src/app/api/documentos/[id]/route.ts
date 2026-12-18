// Abre (?baixar=1 para baixar) um documento guardado. Só com login.
import { NextRequest, NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { lerDocumento } from "@/lib/documentos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await logado())) return new NextResponse("Faça login", { status: 401 });
  const doc = await lerDocumento(Number((await params).id));
  if (!doc) return new NextResponse("Documento não encontrado", { status: 404 });
  const modo = req.nextUrl.searchParams.get("baixar") ? "attachment" : "inline";
  return new NextResponse(new Uint8Array(doc.bytes), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Disposition": `${modo}; filename*=UTF-8''${encodeURIComponent(doc.nome)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
