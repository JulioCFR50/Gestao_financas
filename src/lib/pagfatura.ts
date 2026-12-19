// Pagamento da fatura do cartão feito com Pix/boleto pela conta (Bradesco).
// As compras já contam como gasto pela fatura do cartão; o Pix que paga a fatura é só dinheiro
// mudando de lugar. Ele vira "Transferência": fica registrado, mas não conta em dobro.
import { q } from "./db";
import { brl, cartoes, codigoCartao, dadosDoMes, nomeCartao, resumo, TRANSFERENCIA, type Cartao } from "./financas";
import { vencimentoDaFatura } from "./cobrancas";
import { hojeSP } from "./datas";

export const VALOR_MINIMO = 50; // Pix pequenos não são comparados com o total da fatura

/** Nome da categoria "🧾 Fatura do Cartão" (ou vazio se a pessoa apagou). */
export async function categoriaFatura() {
  const r = await q<{ nome: string }>(`SELECT nome FROM categorias WHERE nome ~* 'fatura' ORDER BY id LIMIT 1`);
  return r[0]?.nome ?? "";
}

export type TotalFatura = { cartao: number; nome: string; total: number; vencimento: string };

const addDias = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** Total de cada fatura (como o site calcula) dos meses entre ini e fim, com o vencimento. */
export async function totaisDeFaturas(ini: string, fim: string, cards?: Cartao[]): Promise<TotalFatura[]> {
  const cs = cards ?? (await cartoes());
  const i0 = Number(ini.slice(0, 4)) * 12 + Number(ini.slice(5, 7)) - 2; // um mês antes
  const i1 = Number(fim.slice(0, 4)) * 12 + Number(fim.slice(5, 7)) - 1;
  const out: TotalFatura[] = [];
  for (let idx = i0; idx <= i1 && idx - i0 < 6; idx++) {
    const ano = Math.floor(idx / 12), mes = (idx % 12) + 1;
    const d = await dadosDoMes(ano, mes);
    for (const f of resumo(d.todos, d.parc, d.cards, d.naFatura).faturas) {
      if (f.fatura < 0.01) continue;
      out.push({ cartao: f.numero, nome: nomeCartao(f), total: Math.round(f.fatura * 100) / 100, vencimento: vencimentoDaFatura(f, idx) });
    }
  }
  return out;
}

export type PagamentoLido = { cartao: number; data: string; valor: number };

export async function pagamentosLidos(ini: string, fim: string): Promise<PagamentoLido[]> {
  return q<PagamentoLido>(
    `SELECT cartao, to_char(data,'YYYY-MM-DD') AS data, valor::float AS valor FROM pagamentos_fatura
      WHERE data BETWEEN $1::date - 10 AND $2::date + 10`, [ini, fim]);
}

/**
 * Este Pix/débito de valor V no dia D é pagamento de alguma fatura?
 * 1º pelo pagamento que aparece dentro da fatura (certeza), 2º pelo valor igual ao total da fatura perto do vencimento.
 */
export function acharFatura(valor: number, data: string, pags: PagamentoLido[], totais: TotalFatura[], cards: Cartao[]) {
  const nome = (n: number) => { const c = cards.find((x) => x.numero === n); return c ? nomeCartao(c) : codigoCartao(n); };
  const p = pags.find((x) => Math.abs(x.valor - valor) <= 0.01 && data >= addDias(x.data, -3) && data <= addDias(x.data, 4));
  if (p) return { cartao: p.cartao, nome: nome(p.cartao), certeza: true, texto: `pagamento da fatura do ${nome(p.cartao)} (aparece na fatura)` };
  if (valor < VALOR_MINIMO) return null;
  const t = totais.find((x) => Math.abs(x.total - valor) <= 0.01 && data >= addDias(x.vencimento, -20) && data <= addDias(x.vencimento, 5));
  if (t) return { cartao: t.cartao, nome: t.nome, certeza: false, texto: `parece pagamento da fatura do ${t.nome} (mesmo valor: ${brl(t.total)})` };
  return null;
}

export type Candidato = { id: number; data: string; descricao: string; valor: number; tipo: string; motivo: string; certeza: boolean };

/** Pix/débitos dos últimos meses que parecem pagamento de fatura mas ainda contam como gasto. */
export async function candidatosPagamentoFatura(): Promise<Candidato[]> {
  const hoje = hojeSP();
  const ini = addDias(hoje, -100);
  const lanc = await q<{ id: number; data: string; descricao: string; valor: number; tipo: string }>(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, valor::float AS valor, tipo FROM lancamentos
      WHERE tipo IN ('Necessidades','Desejos') AND forma NOT LIKE 'Cartão%' AND data >= $1 ORDER BY data DESC`, [ini]);
  if (!lanc.length) return [];
  const cards = await cartoes();
  const [pags, totais] = await Promise.all([pagamentosLidos(ini, hoje), totaisDeFaturas(ini, hoje, cards)]);
  const out: Candidato[] = [];
  const usados = new Set<string>();
  for (const l of lanc) {
    const f = acharFatura(l.valor, l.data, pags, totais, cards);
    if (!f) continue;
    const chave = `${f.cartao}|${l.valor.toFixed(2)}|${f.certeza}`;
    if (!f.certeza && usados.has(chave)) continue; // um total de fatura casa com um Pix só
    usados.add(chave);
    out.push({ ...l, motivo: f.texto, certeza: f.certeza });
  }
  return out;
}

/** Marca lançamentos como Transferência (pagamento de fatura). */
export async function marcarComoTransferencia(ids: number[]) {
  if (!ids.length) return 0;
  const cat = await categoriaFatura();
  const r = await q<{ id: number }>(
    `UPDATE lancamentos SET tipo=$2, categoria=CASE WHEN $3 = '' THEN categoria ELSE $3 END
      WHERE id = ANY($1) AND tipo IN ('Necessidades','Desejos') RETURNING id`, [ids, TRANSFERENCIA, cat]);
  return r.length;
}
