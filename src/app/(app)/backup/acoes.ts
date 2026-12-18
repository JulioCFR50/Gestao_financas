"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirLogin } from "@/lib/auth";
import { enviarBackupAutomatico, restaurarBackup, type Backup } from "@/lib/backup";

const voltar = (msg: string, erro = false) => redirect(`/backup?${erro ? "erro" : "ok"}=${encodeURIComponent(msg)}`);

export async function enviarAgora() {
  await exigirLogin();
  const r = await enviarBackupAutomatico();
  revalidatePath("/backup");
  voltar(r.msg, !r.ok);
}

export async function restaurar(form: FormData) {
  await exigirLogin();
  if (String(form.get("confirmar") ?? "").trim().toUpperCase() !== "RESTAURAR") voltar("Para restaurar, digite RESTAURAR no campo de confirmação.", true);
  const arq = form.get("arquivo");
  if (!(arq instanceof File) || arq.size === 0) voltar("Escolha o arquivo de backup (.json).", true);
  let b: Backup;
  try { b = JSON.parse(await (arq as File).text()); } catch { voltar("Esse arquivo não é um backup válido (.json).", true); }
  let n: Record<string, number>;
  try { n = await restaurarBackup(b!); } catch (e: any) { voltar(`Não restaurei: ${e?.message ?? e}. Nada foi alterado.`, true); }
  revalidatePath("/", "layout");
  voltar(`Backup de ${new Date(b!.gerado_em).toLocaleDateString("pt-BR")} restaurado: ${n!.lancamentos} lançamentos, ${n!.parcelados} compras parceladas, ${n!.fixos} fixos.`);
}
