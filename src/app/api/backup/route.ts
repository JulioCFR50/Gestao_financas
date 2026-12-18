// GET /api/backup
//  - chamado pela Vercel toda semana (cron, com o CRON_SECRET): envia o backup ao Google Drive
//  - aberto com login no site: baixa o backup completo em .json
import { NextRequest, NextResponse } from "next/server";
import { logado, senhaConfere } from "@/lib/auth";
import { enviarBackupAutomatico, gerarBackup, marcarBaixado, nomeBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const cron = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (cron && senhaConfere(auth, `Bearer ${cron}`)) {
    const r = await enviarBackupAutomatico();
    return NextResponse.json(r, { status: r.ok ? 200 : 500 });
  }
  if (!(await logado())) return NextResponse.json({ erro: "Faça login no site para baixar o backup." }, { status: 401 });
  const b = await gerarBackup();
  await marcarBaixado();
  return new NextResponse(JSON.stringify(b, null, 1), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nomeBackup()}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
