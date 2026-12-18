// Chamado pela Vercel todo dia às 6h (horário de Brasília):
//  - lembrete por e-mail das cobranças que vencem amanhã/hoje (e atrasadas);
//  - aos domingos, também o backup no Google Drive.
import { NextRequest, NextResponse } from "next/server";
import { senhaConfere } from "@/lib/auth";
import { enviarBackupAutomatico } from "@/lib/backup";
import { enviarLembretes } from "@/lib/lembretes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const cron = process.env.CRON_SECRET;
  if (!cron || !senhaConfere(req.headers.get("authorization") ?? "", `Bearer ${cron}`))
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const lembrete = await enviarLembretes();
  const domingo = new Date().toLocaleDateString("en-US", { timeZone: "America/Sao_Paulo", weekday: "short" }) === "Sun";
  const backup = domingo ? await enviarBackupAutomatico() : null;
  return NextResponse.json({ lembrete, backup });
}
