// Compras feitas para outras pessoas: quem me deve, quanto e até quando (vencimento da fatura do cartão).
import { q } from "./db";
import { brl, cartoes, codigoCartao, idxFatura, type Cartao } from "./financas";
import { hojeSP } from "./datas";

export type Cobranca = {
  chave: string;              // "p-12-3" = compra parcelada 12, parcela 3
  origem: "l" | "p"; ref: number; parcela: number; parcelas: number;
  pessoa: string; descricao: string; forma: string; cartao: Cartao | null;
  valor: number; dataCompra: string;
  vencimento: string;         // AAAA-MM-DD: dia em que a fatura vence (ou a data, se não foi no cartão)
  recebido: string | null;    // data em que a pessoa pagou
};

const dia = (idx: number, d: number) => {
  const ano = Math.floor(idx / 12), mes = (idx % 12) + 1;
  const ultimo = new Date(ano, mes, 0).getDate();
  return `${ano}-${String(mes).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
};

/**
 * Vencimento da fatura "idx" (a que fecha no dia de fechamento daquele mês).
 * Se o vencimento é depois do fechamento (fecha 18, vence 25), vence no mesmo mês; senão, no mês seguinte.
 * Sem dia de vencimento cadastrado, considera 7 dias depois do fechamento (sem fechamento: dia 10 do mês seguinte).
 */
export function vencimentoDaFatura(c: Cartao, idx: number) {
  if (!c.fechamento) {
    // cartão sem dia de fechamento: a compra entra na fatura do próprio mês, que vence no mês seguinte
    return dia(idx + 1, c.vencimento ?? 10);
  }
  const fech = c.fechamento;
  if (c.vencimento) return dia(c.vencimento > fech ? idx : idx + 1, c.vencimento);
  const base = new Date(`${dia(idx, fech)}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + 7);
  return base.toISOString().slice(0, 10);
}

const idxDe = (aaaamm: string) => Number(aaaamm.slice(0, 4)) * 12 + Number(aaaamm.slice(5, 7)) - 1;

/** Todas as parcelas/compras feitas para outras pessoas, com vencimento e se já foram pagas. */
export async function listarCobrancas(): Promise<Cobranca[]> {
  const [cards, lancs, parcs, recs] = await Promise.all([
    cartoes(),
    q<{ id: number; data: string; descricao: string; valor: number; forma: string; terceiro: string; fatura: string | null }>(
      `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, valor::float AS valor, forma, terceiro, to_char(fatura,'YYYY-MM-DD') AS fatura
         FROM lancamentos WHERE COALESCE(terceiro,'') <> '' AND tipo <> 'Renda'`),
    q<{ id: number; data: string; descricao: string; valor_total: number; parcelas: number; cartao: number; terceiro: string; inicio_fatura: string | null }>(
      `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, valor_total::float AS valor_total, parcelas, cartao, terceiro,
              to_char(inicio_fatura,'YYYY-MM-DD') AS inicio_fatura
         FROM parcelados WHERE COALESCE(terceiro,'') <> ''`),
    q<{ origem: string; ref: number; parcela: number; recebido_em: string }>(
      `SELECT origem, ref, parcela, to_char(recebido_em,'YYYY-MM-DD') AS recebido_em FROM terceiros_recebidos`),
  ]);
  const pago = new Map(recs.map((r) => [`${r.origem.trim()}-${r.ref}-${r.parcela}`, r.recebido_em]));
  const porNumero = new Map(cards.map((c) => [c.numero, c]));
  const out: Cobranca[] = [];

  for (const l of lancs) {
    const n = /^Cartão \d{2}$/.test(l.forma) ? Number(l.forma.slice(7)) : 0;
    const c = porNumero.get(n) ?? null;
    const venc = c ? vencimentoDaFatura(c, l.fatura ? idxDe(l.fatura) : idxFatura(l.data, c.fechamento)) : l.data;
    const chave = `l-${l.id}-1`;
    out.push({ chave, origem: "l", ref: l.id, parcela: 1, parcelas: 1, pessoa: l.terceiro, descricao: l.descricao, forma: l.forma,
      cartao: c, valor: l.valor, dataCompra: l.data, vencimento: venc, recebido: pago.get(chave) ?? null });
  }
  for (const p of parcs) {
    const c = porNumero.get(p.cartao) ?? null;
    const ini = p.inicio_fatura ? idxDe(p.inicio_fatura) : idxFatura(p.data, c?.fechamento);
    const valorParcela = Math.round((p.valor_total / p.parcelas) * 100) / 100;
    for (let k = 1; k <= p.parcelas; k++) {
      const chave = `p-${p.id}-${k}`;
      out.push({ chave, origem: "p", ref: p.id, parcela: k, parcelas: p.parcelas, pessoa: p.terceiro, descricao: p.descricao,
        forma: codigoCartao(p.cartao), cartao: c, valor: valorParcela, dataCompra: p.data,
        vencimento: c ? vencimentoDaFatura(c, ini + k - 1) : p.data, recebido: pago.get(chave) ?? null });
    }
  }
  return out.sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.pessoa.localeCompare(b.pessoa));
}

/** Diferença em dias entre duas datas AAAA-MM-DD. */
export const diasAte = (data: string, hoje = hojeSP()) => Math.round((Date.parse(data) - Date.parse(hoje)) / 86400000);

export function quandoVence(data: string, hoje = hojeSP()) {
  const d = diasAte(data, hoje);
  if (d === 0) return "vence hoje";
  if (d === 1) return "vence amanhã";
  if (d > 1) return `vence em ${d} dias`;
  return d === -1 ? "venceu ontem" : `venceu há ${-d} dias`;
}

/** Mensagem pronta para mandar no WhatsApp cobrando as parcelas de uma pessoa. */
export function mensagemCobranca(pessoa: string, itens: Cobranca[]) {
  const linhas = itens.map((c) => `• ${c.descricao}${c.parcelas > 1 ? ` (parcela ${c.parcela}/${c.parcelas})` : ""}: ${brl(c.valor)} — vence ${c.vencimento.slice(8, 10)}/${c.vencimento.slice(5, 7)}`);
  const total = itens.reduce((t, c) => t + c.valor, 0);
  return `Oi, ${pessoa}! Passando para lembrar das compras que fiz para você:\n${linhas.join("\n")}\nTotal: ${brl(total)}.\nPode me fazer o Pix até o vencimento? Obrigado! 🙏`;
}

/** Nomes já usados, para sugerir no formulário. */
export async function pessoasConhecidas(): Promise<string[]> {
  const r = await q<{ p: string }>(
    `SELECT DISTINCT terceiro AS p FROM (SELECT terceiro FROM lancamentos UNION SELECT terceiro FROM parcelados) x
      WHERE COALESCE(terceiro,'') <> '' ORDER BY 1`);
  return r.map((x) => x.p);
}
