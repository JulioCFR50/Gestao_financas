"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirLogin } from "@/lib/auth";
import { q } from "@/lib/db";
import { gravarLancamento } from "@/lib/financas";

function num(v: FormDataEntryValue | null) {
  let s = String(v ?? "").replace("R$", "").replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}

export async function lancar(form: FormData) {
  await exigirLogin();
  const data = String(form.get("data") ?? "");
  const volta = `/lancamentos?m=${data.slice(0, 7)}`;
  try {
    const modo = String(form.get("modo") ?? "variavel");
    const r = await gravarLancamento(
      modo === "parcelado"
        ? { modo, data, descricao: form.get("descricao"), cartao: form.get("cartao"),
            valorTotal: num(form.get("valorTotal")), parcelas: form.get("parcelas") }
        : { modo, data, descricao: form.get("descricao"), tipo: form.get("tipo"), valor: num(form.get("valor")),
            categoria: form.get("categoria"), forma: form.get("forma"), pago: form.get("pago") === "on",
            obs: form.get("obs") },
      "site"
    );
    revalidatePath("/");
    redirect(`${volta}&ok=${encodeURIComponent(r.msg)}`);
  } catch (e: any) {
    if (e?.digest?.startsWith?.("NEXT_REDIRECT")) throw e;
    redirect(`${volta}&erro=${encodeURIComponent(e.message ?? "Erro ao salvar")}`);
  }
}

export async function excluirLancamento(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM lancamentos WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/lancamentos");
  revalidatePath("/");
}

export async function excluirParcelado(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM parcelados WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/lancamentos");
  revalidatePath("/");
}

export async function alternarPago(form: FormData) {
  await exigirLogin();
  await q(`UPDATE lancamentos SET pago = NOT pago WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/lancamentos");
}

export async function salvarCartao(form: FormData) {
  await exigirLogin();
  const fech = Number(form.get("fechamento"));
  await q(`UPDATE cartoes SET banco=$2, limite=$3, fechamento=$4, cor=$5 WHERE numero=$1`, [
    Number(form.get("numero")),
    String(form.get("banco") ?? "").trim(),
    num(form.get("limite")) || 0,
    fech >= 1 && fech <= 31 ? fech : null,
    /^#[0-9a-fA-F]{6}$/.test(String(form.get("cor"))) ? String(form.get("cor")) : "#444444",
  ]);
  revalidatePath("/cartoes");
  revalidatePath("/");
}

export async function salvarRenda(form: FormData) {
  await exigirLogin();
  await q(`INSERT INTO config (chave, valor) VALUES ('renda_mensal', $1)
           ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [String(num(form.get("renda")) || 0)]);
  revalidatePath("/");
  revalidatePath("/cartoes");
}

export async function adicionarCategoria(form: FormData) {
  await exigirLogin();
  const nome = String(form.get("nome") ?? "").trim();
  if (nome) await q(`INSERT INTO categorias (nome, descricao) VALUES ($1,$2) ON CONFLICT (nome) DO NOTHING`,
    [nome, String(form.get("descricao") ?? "").trim()]);
  revalidatePath("/categorias");
}

export async function excluirCategoria(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM categorias WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/categorias");
}
