import { createHash } from "node:crypto";
import { q } from "./db";

export const TIPOS_DOC = ["Contracheque", "Boleto", "Informe de rendimentos", "Comprovante", "Outro"];
export const LIMITE_DOC = 5 * 1024 * 1024;

export type Documento = {
  id: number; tipo: string; competencia: string | null; nome: string; mime: string; tamanho: number;
  resumo: Record<string, any> | null; criado_em: string;
};

const MIMES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
export const mimeDoNome = (nome: string) => MIMES[nome.toLowerCase().split(".").pop() ?? ""] ?? null;

/** Guarda o arquivo (ou devolve o que já existe, se for o mesmo arquivo). */
export async function guardarDocumento(d: { tipo: string; competencia: string | null; nome: string; buf: ArrayBuffer; resumo?: object | null }) {
  const bytes = Buffer.from(d.buf);
  const mime = mimeDoNome(d.nome);
  if (!mime) throw new Error("Envie um PDF, JPG ou PNG.");
  if (bytes.length > LIMITE_DOC) throw new Error("Arquivo grande demais (máximo 5 MB).");
  if (mime === "application/pdf" && bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Esse arquivo não parece ser um PDF.");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const comp = d.competencia && /^\d{4}-\d{2}$/.test(d.competencia) ? d.competencia : null;
  const r = await q<{ id: number; novo: boolean }>(
    `INSERT INTO documentos (tipo, competencia, nome, mime, tamanho, hash, resumo, conteudo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (hash) DO UPDATE SET competencia = COALESCE(documentos.competencia, EXCLUDED.competencia),
       resumo = COALESCE(EXCLUDED.resumo, documentos.resumo)
     RETURNING id, (xmax = 0) AS novo`,
    [TIPOS_DOC.includes(d.tipo) ? d.tipo : "Outro", comp, d.nome.slice(0, 200), mime, bytes.length, hash,
     d.resumo ? JSON.stringify(d.resumo) : null, bytes.toString("base64")]);
  return r[0];
}

export async function listarDocumentos(): Promise<Documento[]> {
  return q<Documento>(`SELECT id, tipo, competencia, nome, mime, tamanho, resumo, to_char(criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') AS criado_em
                       FROM documentos ORDER BY competencia DESC NULLS LAST, id DESC`);
}

export async function lerDocumento(id: number) {
  const r = await q<{ nome: string; mime: string; conteudo: string }>(`SELECT nome, mime, conteudo FROM documentos WHERE id=$1`, [id]);
  return r[0] ? { nome: r[0].nome, mime: r[0].mime, bytes: Buffer.from(r[0].conteudo, "base64") } : null;
}

/** Contracheques de alguns meses (AAAA-MM), para mostrar o 📎 nos lançamentos. */
export async function contrachequesDe(meses: string[]) {
  if (!meses.length) return [] as { id: number; competencia: string }[];
  return q<{ id: number; competencia: string }>(
    `SELECT DISTINCT ON (competencia) id, competencia FROM documentos WHERE tipo='Contracheque' AND competencia = ANY($1) ORDER BY competencia, id DESC`, [meses]);
}
