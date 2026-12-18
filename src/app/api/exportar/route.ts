// Exporta para Excel (.xlsx): resumo do ano, lançamentos, compras parceladas e fixos.
// Aceita os mesmos filtros da tela de Busca: ?q=&tipo=&categoria=&forma=&de=AAAA-MM-DD&ate=AAAA-MM-DD
import { NextRequest, NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { filtrosPadrao, gerarExcel } from "@/lib/excel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!(await logado())) return NextResponse.json({ erro: "Faça login no site para exportar." }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const f = filtrosPadrao({ q: sp.get("q") ?? "", tipo: sp.get("tipo") ?? "", categoria: sp.get("categoria") ?? "", forma: sp.get("forma") ?? "",
    de: sp.get("de") ?? "", ate: sp.get("ate") ?? "" });
  const { buf, nome } = await gerarExcel(f);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
