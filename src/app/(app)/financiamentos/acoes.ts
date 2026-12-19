"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirLogin } from "@/lib/auth";
import { q } from "@/lib/db";
import { categorias, fixos } from "@/lib/financas";
import { guardarDocumento } from "@/lib/documentos";
import { juntarPagamentosJaLancados, lerBoleto } from "@/lib/financiamentos";
import { textoDoPdf } from "@/lib/importar";
import { hojeSP } from "@/lib/datas";

function num(v: FormDataEntryValue | null) {
  let s = String(v ?? "").replace("R$", "").replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}
const erro = (m: string) => redirect("/financiamentos?erro=" + encodeURIComponent(m));

function atualizar() {
  for (const p of ["/financiamentos", "/fixos", "/", "/lancamentos", "/balanco", "/patrimonio"]) revalidatePath(p);
}

/** Cadastra ou altera um financiamento (vira um fixo mensal com nº de parcelas). */
export async function salvarFinanciamento(form: FormData) {
  await exigirLogin();
  const id = Number(form.get("id")) || 0;
  const descricao = String(form.get("descricao") ?? "").trim();
  const banco = String(form.get("banco") ?? "").trim();
  const contrato = String(form.get("contrato") ?? "").trim().toUpperCase() || null;
  const valor = num(form.get("valor"));
  const dia = Math.min(31, Math.max(1, Number(form.get("dia")) || 0));
  const total = Number(form.get("total")) || 0;
  const parcela = Number(form.get("parcela")) || 0;
  const mes = String(form.get("mes") ?? "");
  const forma = String(form.get("forma") || "Débito");
  let categoria = String(form.get("categoria") ?? "");
  if (!descricao || !(valor > 0) || !dia) erro("Preencha descrição, valor da parcela e dia do vencimento.");
  if (!(total >= 1 && total <= 480) || !(parcela >= 1 && parcela <= total)) erro("Confira as parcelas: a parcela do mês precisa estar entre 1 e o total.");
  if (!/^\d{4}-\d{2}$/.test(mes)) erro("Escolha o mês dessa parcela.");
  if (!categoria) categoria = (await categorias()).find((c) => /ve[ií]culo/i.test(c.nome))?.nome ?? "";

  const campos = [descricao, dia, valor, categoria, forma, banco, `${mes}-01`, total - parcela, total, parcela, contrato];
  let fixoId = id;
  if (id) {
    await q(`UPDATE fixos SET descricao=$1, dia=$2, dia_util=NULL, valor=$3, categoria=$4, forma=$5, obs=$6, inicio=$7::date,
               fim=(date_trunc('month', $7::date) + make_interval(months => $8::int + 1) - interval '1 day')::date,
               parcelas=$9, parcela_inicio=$10, contrato=$11
             WHERE id=$12`, [...campos, id]);
  } else {
    const r = await q<{ id: number }>(
      `INSERT INTO fixos (descricao, dia, tipo, valor, categoria, forma, obs, inicio, fim, parcelas, parcela_inicio, contrato)
       VALUES ($1,$2,'Necessidades',$3,$4,$5,$6,$7::date,
               (date_trunc('month', $7::date) + make_interval(months => $8::int + 1) - interval '1 day')::date, $9,$10,$11)
       RETURNING id`, campos);
    fixoId = r[0].id;
  }
  const f = (await fixos()).find((x) => x.id === fixoId);
  const juntou = f ? await juntarPagamentosJaLancados(f) : 0;
  atualizar();
  redirect(`/financiamentos?ok=${id ? "alterado" : "novo"}${juntou ? `&juntou=${juntou}` : ""}`);
}

/** Encerra (quitado ou vendido): para de aparecer nos meses seguintes, sem apagar o histórico. */
export async function encerrarFinanciamento(form: FormData) {
  await exigirLogin();
  const id = Number(form.get("id"));
  await q(`UPDATE fixos SET fim=(date_trunc('month', $2::date) + interval '1 month - 1 day')::date WHERE id=$1 AND parcelas IS NOT NULL`,
    [id, hojeSP()]);
  atualizar();
  redirect("/financiamentos?ok=encerrado");
}

/** Lê o PDF do boleto, guarda em Documentos e preenche o cadastro (ou reconhece o financiamento já cadastrado). */
export async function lerBoletoFinanciamento(form: FormData) {
  await exigirLogin();
  const arq = form.get("arquivo");
  if (!(arq instanceof File) || arq.size === 0) erro("Escolha o PDF do boleto.");
  const a = arq as File;
  if (a.size > 5 * 1024 * 1024) erro("Arquivo grande demais (máximo 5 MB).");
  const buf = await a.arrayBuffer();
  let b;
  try { b = lerBoleto(await textoDoPdf(buf)); } catch { erro("Não consegui ler esse PDF."); }
  if (!b) erro("Não achei um boleto de financiamento nesse PDF (procuro “Parcela N de M” e a linha digitável).");
  const bol = b!;
  let doc = 0;
  try {
    doc = (await guardarDocumento({ tipo: "Boleto", competencia: bol.vencimento.slice(0, 7), nome: a.name, buf, resumo: bol })).id;
    revalidatePath("/documentos");
  } catch { /* segue sem guardar */ }
  const lista = (await fixos()).filter((f) => f.parcelas);
  const ja = lista.find((f) => bol.contrato && f.contrato === bol.contrato)
    ?? lista.find((f) => Math.abs(f.valor - bol.valor) <= 0.01 && f.parcelas === bol.total);
  if (ja) redirect(`/financiamentos?ok=boleto&fin=${ja.id}&p=${bol.parcela}&doc=${doc}`);
  const sp = new URLSearchParams({
    novo: "1", banco: bol.banco, contrato: bol.contrato, valor: bol.valor.toFixed(2).replace(".", ","),
    dia: String(Number(bol.vencimento.slice(8, 10))), parcela: String(bol.parcela), total: String(bol.total),
    mes: bol.vencimento.slice(0, 7), doc: String(doc),
  });
  redirect(`/financiamentos?${sp}`);
}
