"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirLogin } from "@/lib/auth";
import { q } from "@/lib/db";
import { guardarDocumento, mimeDoNome } from "@/lib/documentos";
import { lerContracheque, textoDoPdf } from "@/lib/importar";

const voltar = (msg: string, erro = false) => redirect(`/documentos?${erro ? "erro" : "ok"}=${encodeURIComponent(msg)}`);

export async function enviarDocumento(form: FormData) {
  await exigirLogin();
  const arq = form.get("arquivo");
  if (!(arq instanceof File) || arq.size === 0) voltar("Escolha um arquivo.", true);
  const f = arq as File;
  if (!mimeDoNome(f.name)) voltar("Envie um PDF, JPG ou PNG.", true);
  const tipo = String(form.get("tipo") || "Outro");
  let comp = String(form.get("mes") || "") || null;
  const buf = await f.arrayBuffer();
  let resumo = null;
  // contracheque em PDF: o mês e os valores saem do próprio arquivo
  if (tipo === "Contracheque" && f.name.toLowerCase().endsWith(".pdf")) {
    try { const cc = lerContracheque(await textoDoPdf(buf)); resumo = cc; comp = comp || cc.competencia; } catch { /* PDF sem texto: guarda assim mesmo */ }
  }
  let r;
  try { r = await guardarDocumento({ tipo, competencia: comp, nome: f.name, buf, resumo }); }
  catch (e: any) { voltar(e?.message ?? "Não consegui guardar o arquivo.", true); }
  revalidatePath("/documentos");
  voltar(r!.novo ? "Documento guardado." : "Esse arquivo já estava guardado.");
}

export async function excluirDocumento(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM documentos WHERE id=$1`, [Number(form.get("id"))]);
  revalidatePath("/documentos");
  voltar("Documento excluído.");
}
