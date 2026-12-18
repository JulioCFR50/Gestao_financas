// Lembrete por e-mail (via o mesmo script do Google do backup): cobranças que vencem amanhã/hoje e as atrasadas.
import { q } from "./db";
import { brl } from "./financas";
import { hojeSP } from "./datas";
import { postar } from "./backup";
import { diasAte, listarCobrancas, mensagemCobranca, type Cobranca } from "./cobrancas";

const SITE = "https://gestao-financas-julio.vercel.app";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Quais cobranças entram no e-mail de hoje: vencem amanhã, vencem hoje, ou estão atrasadas (lembra a cada 3 dias). */
export function paraLembrar(lista: Cobranca[], hoje = hojeSP()) {
  return lista.filter((c) => {
    if (c.recebido) return false;
    const d = diasAte(c.vencimento, hoje);
    return d === 1 || d === 0 || (d < 0 && -d % 3 === 1);
  });
}

function montarEmail(itens: Cobranca[], hoje: string) {
  const pessoas = [...new Set(itens.map((c) => c.pessoa))];
  const total = itens.reduce((t, c) => t + c.valor, 0);
  const amanha = itens.filter((c) => diasAte(c.vencimento, hoje) === 1);
  const assunto = amanha.length
    ? `🤝 Cobrar amanhã: ${pessoas.join(", ")} — ${brl(total)}`
    : `🤝 Lembrete de cobrança: ${pessoas.join(", ")} — ${brl(total)}`;
  const blocos = pessoas.map((p) => {
    const its = itens.filter((c) => c.pessoa === p);
    const soma = its.reduce((t, c) => t + c.valor, 0);
    const linhas = its.map((c) => {
      const d = diasAte(c.vencimento, hoje);
      const quando = d === 1 ? "vence <b>amanhã</b>" : d === 0 ? "vence <b>hoje</b>" : `<b style="color:#b42318">${d === -1 ? "venceu ontem" : `venceu há ${-d} dias`}</b>`;
      return `<tr><td style="padding:4px 8px">${esc(c.descricao)}${c.parcelas > 1 ? ` (${c.parcela}/${c.parcelas})` : ""}<br><span style="color:#6b7280;font-size:12px">${esc(c.cartao?.banco || (c.forma === "Pix" || c.forma === "Débito" ? `Bradesco · ${c.forma}` : c.forma))} · ${dataBr(c.vencimento)} · ${quando}</span></td><td style="padding:4px 8px;text-align:right;white-space:nowrap">${brl(c.valor)}</td></tr>`;
    }).join("");
    const wa = `https://wa.me/?text=${encodeURIComponent(mensagemCobranca(p, its))}`;
    return `<h3 style="margin:18px 0 6px">🤝 ${esc(p)} — ${brl(soma)}</h3>
      <table style="border-collapse:collapse;width:100%;max-width:520px">${linhas}</table>
      <p><a href="${wa}" style="display:inline-block;background:#25d366;color:#fff;padding:8px 14px;border-radius:8px;text-decoration:none">📲 Cobrar ${esc(p)} no WhatsApp</a></p>`;
  }).join("");
  const html = `<div style="font-family:Arial,sans-serif;color:#1d2430">
    <h2 style="color:#147a3d;margin:0 0 4px">Gestão Julio Cesar</h2>
    <p style="margin:0 0 8px">Compras que você fez para outras pessoas e que precisam ser cobradas:</p>
    ${blocos}
    <p style="margin-top:20px"><a href="${SITE}/cobrancas">Abrir Cobranças no site</a> — quando a pessoa pagar, toque em “✅ Recebi”.</p>
    <p style="color:#9ca3af;font-size:12px">Lembrete automático enviado pelo seu site (um dia antes e no dia do vencimento da fatura; atrasados a cada 3 dias).</p></div>`;
  const texto = itens.map((c) => `${c.pessoa}: ${c.descricao} ${brl(c.valor)} (vence ${dataBr(c.vencimento)})`).join("\n");
  return { assunto, html, texto };
}

/** Envia o lembrete do dia (se houver o que cobrar). teste = manda mesmo sem nada vencendo (para conferir). */
export async function enviarLembretes(teste = false): Promise<{ ok: boolean; msg: string }> {
  const url = process.env.BACKUP_URL, segredo = process.env.BACKUP_SEGREDO;
  if (!url || !segredo) return { ok: false, msg: "Configure primeiro o backup no Google Drive (o e-mail usa o mesmo script)." };
  const hoje = hojeSP();
  const todas = await listarCobrancas();
  let itens = paraLembrar(todas, hoje);
  if (teste && !itens.length) itens = todas.filter((c) => !c.recebido).slice(0, 5);
  if (!itens.length) return registrar(true, teste ? "Nada em aberto para mostrar no e-mail de teste." : "Nada para cobrar hoje.", !teste);
  // não manda o mesmo lembrete duas vezes no mesmo dia
  if (!teste) {
    const [u] = await q<{ valor: string }>(`SELECT valor FROM config WHERE chave='lembrete_dia'`);
    if (u?.valor === hoje) return { ok: true, msg: "O lembrete de hoje já foi enviado." };
  }
  const { assunto, html, texto } = montarEmail(itens, hoje);
  try {
    const r = await postar(url, { segredo, tipo: "email", assunto: teste ? `[teste] ${assunto}` : assunto, html, texto });
    if (Number(r?.versao) < 3) return registrar(false, "Atualize o script do Google (versão 3) para enviar e-mails — veja em Cobranças.");
    if (!teste) await q(`INSERT INTO config (chave, valor) VALUES ('lembrete_dia', $1) ON CONFLICT (chave) DO UPDATE SET valor=EXCLUDED.valor`, [hoje]);
    return registrar(true, `E-mail enviado: ${assunto}`);
  } catch (e: any) {
    return registrar(false, `Falhou: ${e?.message ?? e}`);
  }
}

async function registrar(ok: boolean, msg: string, guardar = true) {
  if (guardar) await q(`INSERT INTO config (chave, valor) VALUES ('lembrete_ultimo', $1) ON CONFLICT (chave) DO UPDATE SET valor=EXCLUDED.valor`,
    [JSON.stringify({ quando: new Date().toISOString(), ok, msg })]);
  return { ok, msg };
}

export async function statusLembretes(): Promise<{ quando: string; ok: boolean; msg: string } | null> {
  const [r] = await q<{ valor: string }>(`SELECT valor FROM config WHERE chave='lembrete_ultimo'`);
  return r ? JSON.parse(r.valor) : null;
}
