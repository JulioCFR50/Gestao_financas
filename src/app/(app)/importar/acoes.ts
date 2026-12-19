"use server";

import { revalidatePath } from "next/cache";
import { exigirLogin } from "@/lib/auth";
import { gravarImportacao, prepararPrevia, type Destino, type InfoFatura, type LinhaImport } from "@/lib/importar";
import { guardarDocumento } from "@/lib/documentos";
import { contaDaForma, gravarSaldoExtrato } from "@/lib/financas";

export type EstadoImport = {
  erro?: string;
  arquivo?: string;
  destino?: Destino;
  linhas?: LinhaImport[];
  info?: InfoFatura;
  gravado?: { nLanc: number; nParc: number; nFixos?: number; nTransf?: number; nNomes?: number };
};

function lerDestino(v: string): Destino {
  if (v.startsWith("cartao:")) return { tipo: "cartao", cartao: Number(v.slice(7)) };
  return { tipo: "conta", forma: v.slice(6) || "Débito" };
}

/** Passo 1: lê o arquivo e devolve a prévia (nada é gravado ainda). */
export async function analisarArquivo(_: EstadoImport, form: FormData): Promise<EstadoImport> {
  await exigirLogin();
  const arq = form.get("arquivo");
  if (!(arq instanceof File) || arq.size === 0) return { erro: "Escolha o arquivo da fatura, do extrato ou do contracheque." };
  if (arq.size > 5 * 1024 * 1024) return { erro: "Arquivo grande demais (máximo 5 MB)." };
  // contracheque (PDF): o salário sempre entra na conta
  // PDF pode ser o contracheque (cai na conta) ou a fatura do Mercado Pago (cartão escolhido)
  let destino: Destino = lerDestino(String(form.get("destino") ?? ""));
  try {
    const buf = await arq.arrayBuffer();
    const previa = await prepararPrevia(arq.name, buf, destino);
    const { linhas, info } = previa;
    if (previa.destino) destino = previa.destino; // ex.: extrato do Bradesco em PDF vai sempre para a conta
    if (info.saldo && destino.tipo === "conta") {
      // o extrato traz o saldo final da conta: guarda para o site mostrar o saldo real (Bradesco / Flash)
      const conta = contaDaForma(destino.forma);
      if (conta) {
        info.saldo.conta = conta;
        try { info.saldo.atualizado = await gravarSaldoExtrato(conta, info.saldo.valor, info.saldo.data); } catch { /* segue */ }
        revalidatePath("/"); revalidatePath("/lancamentos");
      }
    }
    if (info.contracheque) {
      destino = { tipo: "conta", forma: "Débito" }; // salário sempre cai na conta
      // guarda o PDF do contracheque em Documentos (o mesmo arquivo não duplica)
      try {
        info.documento = await guardarDocumento({ tipo: "Contracheque", competencia: info.contracheque.competencia, nome: arq.name, buf, resumo: info.contracheque });
        revalidatePath("/documentos");
      } catch { /* se não der para guardar, a importação segue normal */ }
    }
    return { arquivo: arq.name, destino, linhas, info };
  } catch (e: any) {
    return { erro: e?.message ?? "Não consegui ler o arquivo." };
  }
}

/** Passo 2: grava as linhas confirmadas na prévia. */
export async function confirmarImportacao(_: EstadoImport, form: FormData): Promise<EstadoImport> {
  await exigirLogin();
  try {
    const destino = JSON.parse(String(form.get("destino"))) as Destino;
    const linhas = JSON.parse(String(form.get("linhas"))) as LinhaImport[];
    const info = JSON.parse(String(form.get("info") || "{}")) as InfoFatura;
    const r = await gravarImportacao(linhas, destino, info, form.get("atualizarFechamento") === "on");
    revalidatePath("/");
    revalidatePath("/lancamentos");
    return { gravado: r };
  } catch (e: any) {
    return { erro: e?.message ?? "Erro ao gravar a importação." };
  }
}

/** Revisão: marca como Transferência os Pix escolhidos que pagavam fatura de cartão. */
export async function marcarPagamentosFatura(form: FormData) {
  await exigirLogin();
  const ids = form.getAll("id").map(Number).filter((n) => n > 0);
  const { marcarComoTransferencia } = await import("@/lib/pagfatura");
  await marcarComoTransferencia(ids);
  for (const p of ["/", "/lancamentos", "/importar", "/busca", "/balanco", "/orcamento"]) revalidatePath(p);
}
