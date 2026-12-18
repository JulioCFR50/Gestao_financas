// GET /api/relatorio?m=AAAA-MM  → relatório em PDF do mês (padrão: mês atual). Só com login.
import { NextRequest, NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { lerMes } from "@/lib/financas";
import { gerarRelatorioPdf } from "@/lib/relatorio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!(await logado())) return NextResponse.json({ erro: "Faça login no site para baixar o relatório." }, { status: 401 });
  const { ano, mes } = lerMes(req.nextUrl.searchParams.get("m") ?? undefined);
  const { buf, nome } = await gerarRelatorioPdf(ano, mes);
  return new NextResponse(buf, {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nome}"`, "Cache-Control": "private, no-store" },
  });
}
