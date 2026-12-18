import { q, transacao, type Comando } from "./db";
import { filtrosPadrao, gerarExcel } from "./excel";
import { gerarRelatorioPdf } from "./relatorio";
import { hojeSP } from "./datas";

/**
 * Backup = todas as tabelas em JSON (os PDFs dos Documentos vão à parte, um arquivo cada).
 * A ordem importa para restaurar: primeiro o que outras tabelas referenciam.
 */
const TABELAS = ["cartoes", "categorias", "config", "metas", "fixos", "fixos_pagos", "lancamentos", "parcelados", "terceiros_recebidos",
  "orcamentos", "regras_categoria", "patrimonio", "saldos"] as const;
/** Chaves de config que são deste site em funcionamento e não voltam num restore. */
const CONFIG_LOCAL = ["sessao_versao", "backup_ultimo", "backup_baixado", "esquema_versao", "lembrete_dia", "lembrete_ultimo"];

export type Backup = {
  app: "gestao-julio"; versao: 1; gerado_em: string;
  tabelas: Record<string, Record<string, unknown>[]>;
  documentos: Record<string, unknown>[]; // só a lista (sem o conteúdo dos arquivos)
};

export async function gerarBackup(): Promise<Backup> {
  const tabelas: Backup["tabelas"] = {};
  for (const t of TABELAS) {
    const [r] = await q<{ j: Record<string, unknown>[] }>(`SELECT COALESCE(json_agg(x), '[]'::json) AS j FROM ${t} x`);
    tabelas[t] = t === "config" ? r.j.filter((c) => !CONFIG_LOCAL.includes(String(c.chave))) : r.j;
  }
  const [d] = await q<{ j: Record<string, unknown>[] }>(
    `SELECT COALESCE(json_agg(x), '[]'::json) AS j FROM (SELECT id, tipo, competencia, nome, mime, tamanho, hash, resumo, criado_em FROM documentos ORDER BY id) x`);
  return { app: "gestao-julio", versao: 1, gerado_em: new Date().toISOString(), tabelas, documentos: d.j };
}

export const nomeBackup = () => `gestao-backup-${hojeSP()}.json`;

/** Resumo para mostrar antes de restaurar. */
export function contarBackup(b: Backup) {
  return Object.fromEntries(TABELAS.map((t) => [t, b.tabelas?.[t]?.length ?? 0]));
}

/** Troca TODOS os dados pelos do backup, numa transação só (se falhar, nada muda). Documentos não são apagados. */
export async function restaurarBackup(b: Backup) {
  if (b?.app !== "gestao-julio" || !b.tabelas || typeof b.tabelas !== "object") throw new Error("esse arquivo não é um backup da Gestão");
  const cmds: Comando[] = [];
  // apaga na ordem inversa (por causa das referências entre tabelas)
  for (const t of [...TABELAS].reverse())
    cmds.push({ text: t === "config" ? `DELETE FROM config WHERE chave <> ALL($1)` : `DELETE FROM ${t}`, params: t === "config" ? [CONFIG_LOCAL] : [] });
  for (const t of TABELAS) {
    let linhas = Array.isArray(b.tabelas[t]) ? b.tabelas[t] : [];
    if (t === "config") linhas = linhas.filter((c) => !CONFIG_LOCAL.includes(String(c.chave)));
    if (!linhas.length) continue;
    // json_populate_recordset: cada objeto vira uma linha da tabela (colunas que faltarem ficam vazias)
    cmds.push({ text: `INSERT INTO ${t} SELECT * FROM json_populate_recordset(NULL::${t}, $1::json)`, params: [JSON.stringify(linhas)] });
  }
  // contadores de id continuam depois do maior id restaurado
  for (const t of ["categorias", "lancamentos", "parcelados", "metas", "fixos", "patrimonio"])
    cmds.push({ text: `SELECT setval(pg_get_serial_sequence('${t}','id'), COALESCE((SELECT MAX(id) FROM ${t}), 0) + 1, false)` });
  await transacao(cmds);
  return contarBackup(b);
}

// ---------- Backup automático no Google Drive (via Apps Script do próprio usuário) ----------

export type StatusBackup = { quando: string; ok: boolean; msg: string } | null;

export async function statusBackup(): Promise<{ auto: StatusBackup; baixado: string | null; configurado: boolean }> {
  const r = await q<{ chave: string; valor: string }>(`SELECT chave, valor FROM config WHERE chave IN ('backup_ultimo','backup_baixado')`);
  const auto = r.find((x) => x.chave === "backup_ultimo");
  return {
    auto: auto ? (JSON.parse(auto.valor) as StatusBackup) : null,
    baixado: r.find((x) => x.chave === "backup_baixado")?.valor ?? null,
    configurado: Boolean(process.env.BACKUP_URL && process.env.BACKUP_SEGREDO),
  };
}

export async function marcarBaixado() {
  await q(`INSERT INTO config (chave, valor) VALUES ('backup_baixado', $1) ON CONFLICT (chave) DO UPDATE SET valor=EXCLUDED.valor`, [new Date().toISOString()]);
}

async function registrar(ok: boolean, msg: string) {
  const v = JSON.stringify({ quando: new Date().toISOString(), ok, msg });
  await q(`INSERT INTO config (chave, valor) VALUES ('backup_ultimo', $1) ON CONFLICT (chave) DO UPDATE SET valor=EXCLUDED.valor`, [v]);
}

/** Quantas cópias o Drive guarda de cada tipo (as mais antigas vão para a lixeira). */
export const MANTER = { dados: 4, excel: 1, pdf: 1 };

export async function postar(url: string, corpo: object): Promise<any> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), redirect: "follow" });
  const txt = await r.text();
  let j: any = null;
  try { j = JSON.parse(txt); } catch { /* o Google devolveu uma página: script não publicado como "Qualquer pessoa" */ }
  if (!r.ok || !j?.ok) throw new Error(j?.erro || `o Google respondeu ${r.status}${j ? "" : " (confira se o script foi implantado como App da Web com acesso para Qualquer pessoa)"}`);
  return j;
}

/** Manda o backup dos dados + os PDFs ainda não enviados para a pasta do Google Drive. */
export async function enviarBackupAutomatico(): Promise<{ ok: boolean; msg: string }> {
  const url = process.env.BACKUP_URL, segredo = process.env.BACKUP_SEGREDO;
  if (!url || !segredo) return { ok: false, msg: "Backup automático não configurado (faltam BACKUP_URL e BACKUP_SEGREDO na Vercel)." };
  try {
    const b = await gerarBackup();
    const resp = await postar(url, { segredo, tipo: "dados", nome: nomeBackup(), conteudo: JSON.stringify(b), manter: MANTER.dados });
    // planilha e relatório em PDF (para ler): o Drive fica só com a versão mais recente de cada
    let extras = "";
    if (Number(resp?.versao) >= 2) {
      const xl = await gerarExcel(filtrosPadrao());
      await postar(url, { segredo, tipo: "arquivo", nome: xl.nome, prefixo: "gestao-julio_", manter: MANTER.excel,
        mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", base64: Buffer.from(xl.buf).toString("base64") });
      const pdf = await gerarRelatorioPdf();
      await postar(url, { segredo, tipo: "arquivo", nome: pdf.nome, prefixo: "gestao-relatorio-", manter: MANTER.pdf,
        mime: "application/pdf", base64: Buffer.from(pdf.buf).toString("base64") });
      extras = ", planilha Excel e relatório PDF";
    } else extras = " (atualize o código do script no Google para receber também a planilha e o PDF — veja em Backup)";
    // PDFs: um por vez, só os que ainda não foram (no máximo 15 por execução, para não estourar o tempo)
    const docs = await q<{ id: number; nome: string; mime: string; competencia: string | null; tipo: string; conteudo: string }>(
      `SELECT id, nome, mime, competencia, tipo, conteudo FROM documentos WHERE enviado_backup IS NULL ORDER BY id LIMIT 15`);
    for (const d of docs) {
      await postar(url, { segredo, tipo: "documento", nome: `${d.competencia ?? "sem-mes"} - ${d.tipo} - ${d.nome}`, mime: d.mime, base64: d.conteudo });
      await q(`UPDATE documentos SET enviado_backup = now() WHERE id=$1`, [d.id]);
    }
    const n = Object.values(contarBackup(b)).reduce((a, x) => a + x, 0);
    const msg = `Backup enviado ao Google Drive: ${n} registros${docs.length ? `, ${docs.length} documento(s) novo(s)` : ""}${extras}.`;
    await registrar(true, msg);
    return { ok: true, msg };
  } catch (e: any) {
    const msg = `Falhou: ${e?.message ?? e}`;
    await registrar(false, msg);
    return { ok: false, msg };
  }
}
