import { q } from "./db";
import { brl, chaveMes, diaDoFixo, fixos, parcelaNoMes, type Fixo } from "./financas";
import { hojeSP } from "./datas";

/** Bancos mais comuns pelo código que abre a linha digitável do boleto. */
const BANCOS: Record<string, string> = {
  "001": "Banco do Brasil", "033": "Santander", "041": "Banrisul", "070": "BRB", "077": "Inter", "104": "Caixa",
  "208": "BTG Pactual", "212": "Banco Original", "237": "Bradesco", "260": "Nubank", "336": "C6 Bank", "341": "Itaú",
  "389": "Mercantil", "422": "Safra", "623": "Banco Pan", "633": "Rendimento", "655": "Banco BV", "707": "Daycoval",
  "748": "Sicredi", "756": "Sicoob",
};

export type Boleto = {
  banco: string; contrato: string; parcela: number; total: number; valor: number;
  /** AAAA-MM-DD */
  vencimento: string; linha: string;
};

const iso = (br: string) => `${br.slice(6, 10)}-${br.slice(3, 5)}-${br.slice(0, 2)}`;

/** Vencimento pelo "fator" da linha digitável (o contador reiniciou em 22/02/2025 com o fator 1000). */
function vencPorFator(fator: number, perto: string) {
  const dia = (base: string, n: number) => new Date(Date.parse(base + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const velho = dia("1997-10-07", fator), novo = dia("2025-02-22", fator - 1000);
  const dist = (d: string) => Math.abs(Date.parse(d) - Date.parse(perto));
  return dist(novo) <= dist(velho) ? novo : velho;
}

/**
 * Lê o boleto de um financiamento (PDF com "Parcela N de M").
 * Devolve null quando o texto não é de um boleto parcelado.
 */
export function lerBoleto(texto: string): Boleto | null {
  const t = texto.replace(/\s+/g, " ");
  const par = t.match(/Parcela\s+(\d{1,3})\s*(?:de|\/)\s*(\d{1,3})/i);
  const lin = t.match(/(\d{3})\d{2}\.\d{5} \d{5}\.\d{6} \d{5}\.\d{6} \d (\d{4})(\d{10})/);
  if (!par || !lin) return null;
  const parcela = Number(par[1]), total = Number(par[2]);
  if (!(parcela >= 1 && total >= parcela && total <= 480)) return null;
  const valorLinha = Number(lin[3]) / 100;
  // vencimento: a data que aparece junto do valor do documento; se não achar, calcula pela linha digitável
  const junto = t.match(/(\d{2}\/\d{2}\/\d{4}) R?\$? ?(\d{1,3}(?:[.,]?\d{3})*[.,]\d{2})\b/);
  const vencimento = junto ? iso(junto[1]) : vencPorFator(Number(lin[2]), hojeSP());
  const valor = valorLinha > 0 ? valorLinha : junto ? Number(junto[2].replace(/[.,](?=\d{3})/g, "").replace(",", ".")) : 0;
  const nomeBanco = t.match(/\b(BANCO [A-Z0-9][A-Z0-9 ]{0,30}?) S\.?\/?A\.?/);
  const banco = BANCOS[lin[1]] ?? (nomeBanco ? nomeBanco[1].replace(/^BANCO /, "Banco ").trim() : `Banco ${lin[1]}`);
  const contrato = (t.match(/\b([A-Z]{1,4}\d{6,})\s+Parcela/i)?.[1] ?? t.match(/Contrato[:\s]+([A-Z0-9./-]{5,})/i)?.[1] ?? "").toUpperCase();
  return { banco, contrato, parcela, total, valor, vencimento, linha: lin[0] };
}

export type Financiamento = Fixo & {
  pagas: number; restantes: number; falta: number; termina: string;
  proxima: { parcela: number; data: string; atrasada: boolean } | null;
  atrasadas: number; atual: number | null;
  /** quitado antes da hora ou vendido (preencheu "encerrar") */
  encerrado: boolean;
};

const somaMes = (m: string, n: number) => {
  const [a, ms] = m.split("-").map(Number);
  const i = a * 12 + ms - 1 + n;
  return chaveMes(Math.floor(i / 12), (i % 12) + 1);
};

/** Financiamentos cadastrados, com quantas parcelas já foram pagas e quanto falta. */
export async function listarFinanciamentos(): Promise<Financiamento[]> {
  const lista = (await fixos()).filter((f) => f.parcelas && f.parcela_inicio);
  if (!lista.length) return [];
  const pagos = await q<{ fixo_id: number; mes: string }>(
    `SELECT fixo_id, mes FROM fixos_pagos WHERE pago AND fixo_id = ANY($1)`, [lista.map((f) => f.id)]);
  const hoje = hojeSP();
  const [ha, hm] = hoje.split("-").map(Number);
  return lista.map((f) => {
    const total = f.parcelas!, ini = f.inicio.slice(0, 7);
    const meses = total - f.parcela_inicio! + 1; // meses que o site acompanha
    const pagosF = new Set(pagos.filter((p) => p.fixo_id === f.id).map((p) => p.mes));
    let pagas = f.parcela_inicio! - 1, atrasadas = 0;
    let proxima: Financiamento["proxima"] = null;
    for (let i = 0; i < meses; i++) {
      const m = somaMes(ini, i);
      const [a, ms] = m.split("-").map(Number);
      const data = `${m}-${String(diaDoFixo(f, a, ms)).padStart(2, "0")}`;
      if (pagosF.has(m)) { pagas++; continue; }
      if (f.fim && m > f.fim.slice(0, 7)) break; // quitado / encerrado antes
      if (data < hoje) atrasadas++;
      if (!proxima) proxima = { parcela: f.parcela_inicio! + i, data, atrasada: data < hoje };
    }
    const termina = somaMes(ini, meses - 1);
    const encerrado = !!f.fim && f.fim.slice(0, 7) < termina;
    const restantes = encerrado ? 0 : Math.max(0, total - pagas);
    return {
      ...f, pagas, restantes, falta: restantes * f.valor, atrasadas: encerrado ? 0 : atrasadas, proxima: encerrado ? null : proxima,
      termina, encerrado, atual: parcelaNoMes(f, ha, hm),
    };
  });
}

/**
 * Pagamentos do financiamento que já estavam lançados à mão ou importados do extrato
 * (mesmo valor, até 5 dias do vencimento) viram "parcela paga" — sem contar em dobro.
 */
export async function juntarPagamentosJaLancados(f: Fixo) {
  const hoje = hojeSP();
  const ini = f.inicio.slice(0, 7);
  let n = 0;
  for (let i = 0; ; i++) {
    const m = somaMes(ini, i);
    if (`${m}-01` > hoje || (f.fim && m > f.fim.slice(0, 7))) break;
    const [a, ms] = m.split("-").map(Number);
    const data = `${m}-${String(diaDoFixo(f, a, ms)).padStart(2, "0")}`;
    const ja = await q<{ n: number }>(`SELECT count(*)::int AS n FROM fixos_pagos WHERE fixo_id=$1 AND mes=$2 AND pago`, [f.id, m]);
    if (ja[0].n) continue;
    const l = await q<{ id: number; valor: number }>(
      `SELECT id, valor::float AS valor FROM lancamentos
        WHERE tipo <> 'Renda' AND forma NOT LIKE 'Cartão%' AND abs(valor - $1) <= 0.01
          AND data BETWEEN $2::date - 5 AND $2::date + 5 AND meta_id IS NULL
        ORDER BY abs(data - $2::date) LIMIT 1`, [f.valor, data]);
    if (!l.length) continue;
    await q(`INSERT INTO fixos_pagos (fixo_id, mes, pago, valor) VALUES ($1,$2,true,$3)
             ON CONFLICT (fixo_id, mes) DO UPDATE SET pago=true, valor=EXCLUDED.valor`, [f.id, m, l[0].valor]);
    await q(`DELETE FROM lancamentos WHERE id=$1`, [l[0].id]);
    n++;
  }
  return n;
}

export const textoBoleto = (b: Boleto) =>
  `${b.banco}${b.contrato ? ` · contrato ${b.contrato}` : ""} · parcela ${b.parcela} de ${b.total} · ${brl(b.valor)} · vence ${b.vencimento.split("-").reverse().join("/")}`;
