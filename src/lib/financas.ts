import { q } from "./db";
import { hojeSP } from "./datas";

export const TIPOS = ["Necessidades", "Desejos", "Renda", "Poupança"] as const;
/** Lançamentos também podem ser "Transferência": pagamento de fatura com Pix, dinheiro entre contas suas.
 *  Fica registrado (e no saldo do banco), mas não conta como gasto nem como entrada — a compra já conta no cartão. */
export const TRANSFERENCIA = "Transferência";
export const TIPOS_LANC = [...TIPOS, TRANSFERENCIA] as const;
/** É gasto de verdade (não é entrada nem transferência). */
export const ehGasto = (tipo: string) => tipo !== "Renda" && tipo !== TRANSFERENCIA;
export const FORMAS_FIXAS = ["Pix", "Débito", "Dinheiro", "Vale-alimentação"];

/** De onde sai/entra o dinheiro em cada forma que não é cartão de crédito. */
export const ORIGEM_FORMA: Record<string, { icone: string; onde: string; nome: string; cor: string }> = {
  "Pix": { icone: "🏦", onde: "Bradesco", nome: "Pix (conta Bradesco)", cor: "#cc092f" },
  "Débito": { icone: "🏦", onde: "Bradesco", nome: "Débito (conta Bradesco)", cor: "#cc092f" },
  "Dinheiro": { icone: "💵", onde: "Dinheiro", nome: "Dinheiro (espécie)", cor: "#15803d" },
  "Vale-alimentação": { icone: "🍽️", onde: "Flash", nome: "Vale-alimentação (Flash)", cor: "#ea580c" },
};

/** Opções de "Forma / onde" para os formulários: contas primeiro, depois os cartões. */
export function opcoesForma(cards: Cartao[]) {
  return [
    ...FORMAS_FIXAS.map((f) => ({ valor: f, nome: `${ORIGEM_FORMA[f]?.icone ?? ""} ${ORIGEM_FORMA[f]?.nome ?? f}`.trim(), grupo: "conta" as const })),
    ...cards.map((c) => ({ valor: codigoCartao(c.numero), nome: `💳 ${nomeCartao(c)} · crédito`, grupo: "cartao" as const })),
  ];
}
export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho",
  "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export type Cartao = { numero: number; banco: string; limite: number; fechamento: number | null; cor: string; vencimento?: number | null };
export type Lancamento = {
  id: number; data: string; descricao: string; tipo: string; valor: number;
  categoria: string; forma: string; pago: boolean; obs: string;
  meta_id?: number | null;
  /** Mês da fatura informado pelo banco (AAAA-MM-01), quando veio de importação. */
  fatura?: string | null;
  /** Preenchido quando a linha vem de uma Entrada Fixa (não é um lançamento gravado). */
  fixoId?: number;
  /** Comprei para outra pessoa: quem vai me pagar. */
  terceiro?: string | null;
  /** Mês em que a entrada conta (AAAA-MM), quando é diferente do mês da data — ex.: crédito do Flash do dia 28 vale para o mês seguinte. */
  competencia?: string | null;
};

/** Mês (AAAA-MM) em que o lançamento conta nos totais. */
export const mesDoLancamento = (l: Pick<Lancamento, "data" | "competencia">) => l.competencia || l.data.slice(0, 7);
export type ParcelaMes = {
  id: number; descricao: string; cartao: number; valor_total: number; parcelas: number;
  atual: number; valor_parcela: number; data: string; categoria?: string; terceiro?: string | null;
};

export const codigoCartao = (n: number) => `Cartão ${String(n).padStart(2, "0")}`;
export const nomeCartao = (c: Cartao) => (c.banco ? `${c.banco} (${codigoCartao(c.numero)})` : codigoCartao(c.numero));

export function brl(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "2027-03" -> {ano, mes}; sem valor usa o mês atual (fuso de São Paulo). */
export function lerMes(m?: string) {
  const r = /^(\d{4})-(\d{2})$/.exec(m ?? "");
  if (r) return { ano: Number(r[1]), mes: Number(r[2]) };
  const hoje = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  return { ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 };
}

export const chaveMes = (ano: number, mes: number) => `${ano}-${String(mes).padStart(2, "0")}`;

export function mesVizinho(ano: number, mes: number, delta: number) {
  const d = new Date(ano, mes - 1 + delta, 1);
  return chaveMes(d.getFullYear(), d.getMonth() + 1);
}

function intervalo(ano: number, mes: number) {
  const ini = `${chaveMes(ano, mes)}-01`;
  const fim = mesVizinho(ano, mes, 1) + "-01";
  return [ini, fim];
}

export async function cartoes(): Promise<Cartao[]> {
  const rows = await q(`SELECT numero, banco, limite::float AS limite, fechamento, cor, vencimento FROM cartoes ORDER BY numero`);
  return rows as Cartao[];
}

export async function categorias(): Promise<{ id: number; nome: string; descricao: string }[]> {
  return (await q(`SELECT id, nome, descricao FROM categorias ORDER BY id`)) as any;
}

export async function lancamentosDoMes(ano: number, mes: number): Promise<Lancamento[]> {
  const [ini, fim] = intervalo(ano, mes);
  const rows = await q(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, tipo, valor::float AS valor,
            categoria, forma, pago, obs, meta_id, terceiro
       FROM lancamentos WHERE data >= $1 AND data < $2 ORDER BY data DESC, id DESC`,
    [ini, fim]
  );
  return rows as Lancamento[];
}

/** Índice do mês (ano*12 + mês-1) da fatura em que uma compra no cartão entra.
 *  Compra feita DEPOIS do dia de fechamento vai para a fatura do mês seguinte, como no banco. */
export function idxFatura(data: string, fechamento: number | null | undefined) {
  const a = Number(data.slice(0, 4)), m = Number(data.slice(5, 7)), d = Number(data.slice(8, 10));
  return a * 12 + m - 1 + (fechamento && d > fechamento ? 1 : 0);
}

const numeroDoCartao = (forma: string) => (/^Cartão \d{2}$/.test(forma) ? Number(forma.slice(7)) : 0);

/** Parcelas que caem no mês idx: a 1ª parcela entra na fatura da compra (respeitando o fechamento),
 *  a 2ª no mês seguinte e assim por diante. */
export function expandirParcelas(parcs: any[], cards: Cartao[], idx: number): ParcelaMes[] {
  const fech = new Map(cards.map((c) => [c.numero, c.fechamento]));
  return parcs.flatMap((p) => {
    // se o banco informou em que fatura caiu a 1ª parcela (importação), usa isso; senão calcula pelo fechamento
    const ini = p.inicio_fatura
      ? Number(p.inicio_fatura.slice(0, 4)) * 12 + Number(p.inicio_fatura.slice(5, 7)) - 1
      : idxFatura(p.data, fech.get(p.cartao));
    const k = idx - ini + 1;
    return k >= 1 && k <= p.parcelas
      ? [{ ...p, atual: k, valor_parcela: Math.round((p.valor_total / p.parcelas) * 100) / 100 }]
      : [];
  });
}

async function parceladosDesde(dataIni: string) {
  return q(
    `SELECT id, descricao, cartao, valor_total::float AS valor_total, parcelas, to_char(data,'YYYY-MM-DD') AS data, categoria,
            to_char(inicio_fatura,'YYYY-MM-DD') AS inicio_fatura, terceiro
       FROM parcelados WHERE data >= $1 ORDER BY data DESC, id DESC`, [dataIni]);
}

/** Parcelas que caem no mês (com o fechamento de cada cartão). */
export async function parcelasDoMes(ano: number, mes: number, cards?: Cartao[]): Promise<ParcelaMes[]> {
  const [cs, parcs] = await Promise.all([cards ? Promise.resolve(cards) : cartoes(), parceladosDesde(`${ano - 5}-01-01`)]);
  return expandirParcelas(parcs as any[], cs, ano * 12 + (mes - 1));
}

/** Compras à vista no cartão que entram na fatura do mês idx (podem ser do mês anterior, depois do fechamento). */
export function lancamentosNaFatura(lista: Lancamento[], cards: Cartao[], idx: number): Lancamento[] {
  const fech = new Map(cards.map((c) => [c.numero, c.fechamento]));
  return lista.filter((l) => {
    const n = numeroDoCartao(l.forma);
    if (!(n > 0) || l.tipo === "Renda") return false;
    if (l.fatura) return Number(l.fatura.slice(0, 4)) * 12 + Number(l.fatura.slice(5, 7)) - 1 === idx;
    return idxFatura(l.data, fech.get(n)) === idx;
  });
}

export async function rendaConfigurada(): Promise<number> {
  const r = await q<{ valor: string }>(`SELECT valor FROM config WHERE chave='renda_mensal'`);
  return Number(r[0]?.valor ?? 0);
}

/** Números do painel, com a mesma lógica da planilha. */
export function resumo(lanc: Lancamento[], parc: ParcelaMes[], cards: Cartao[], naFatura?: Lancamento[]) {
  const soma = (t: string) => lanc.filter((l) => l.tipo === t).reduce((s, l) => s + l.valor, 0);
  const totalParcelas = parc.reduce((s, p) => s + p.valor_parcela, 0);
  const entradas = soma("Renda");
  const necessidades = soma("Necessidades");
  const desejos = soma("Desejos");
  const investido = soma("Poupança");
  const saidas = necessidades + desejos + totalParcelas;
  const saldo = entradas - saidas - investido;

  const faturas = cards.map((c) => {
    const cod = codigoCartao(c.numero);
    const avulsos = (naFatura ?? lanc).filter((l) => l.forma === cod && ehGasto(l.tipo)).reduce((s, l) => s + l.valor, 0);
    const parcelas = parc.filter((p) => p.cartao === c.numero).reduce((s, p) => s + p.valor_parcela, 0);
    const fatura = avulsos + parcelas;
    return { ...c, fatura, usoPct: c.limite > 0 ? Math.min(100, (fatura / c.limite) * 100) : 0 };
  });

  const porDia: number[] = Array(31).fill(0);
  for (const l of lanc) if (l.tipo === "Necessidades" || l.tipo === "Desejos") porDia[Number(l.data.slice(8, 10)) - 1] += l.valor;
  for (const p of parc) porDia[Number(p.data.slice(8, 10)) - 1] += p.valor_parcela;

  const porCategoria = gastosPorCategoria(lanc, parc);

  return {
    entradas, necessidades, desejos, investido, saidas, saldo, totalParcelas,
    termometro: entradas > 0 ? (saidas / entradas) * 100 : 0,
    faturas, porDia,
    porCategoria: [...porCategoria.entries()].sort((a, b) => b[1] - a[1]),
    previsao: previsao(lanc, parc),
  };
}

/** Valida e grava um lançamento (usado pelo site e pela API do app). */
export async function gravarLancamento(d: Record<string, any>, origem: string) {
  const data = String(d.data ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error("Data inválida");
  const descricao = String(d.descricao ?? "").trim();
  if (!descricao) throw new Error("Preencha a descrição");
  const cards = await cartoes();
  const codigos = cards.map((c) => codigoCartao(c.numero));
  const editId = Number(d.id) > 0 ? Number(d.id) : 0; // preenchido = alterar em vez de criar
  const terceiro = String(d.terceiro ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || null; // comprei para alguém

  if (d.modo === "parcelado") {
    const total = Number(d.valorTotal);
    const n = Math.floor(Number(d.parcelas));
    const cartaoTxt = String(d.cartao ?? "");
    const numero = Number(cartaoTxt.replace(/\D/g, ""));
    if (!(total > 0)) throw new Error("Valor total inválido");
    if (!(n >= 1 && n <= 48)) throw new Error("Parcelas deve ser de 1 a 48");
    if (!cards.some((c) => c.numero === numero)) throw new Error("Cartão inválido");
    const valsP = [data, descricao, numero, Math.round(total * 100) / 100, n, String(d.categoria ?? "")];
    if (editId) {
      const u = await q<{ id: number }>(
        `UPDATE parcelados SET inicio_fatura = CASE WHEN data <> $1::date OR cartao <> $3 OR parcelas <> $5 THEN NULL ELSE inicio_fatura END,
                data=$1, descricao=$2, cartao=$3, valor_total=$4, parcelas=$5, categoria=$6, terceiro=$8 WHERE id=$7 RETURNING id`,
        [...valsP, editId, terceiro]
      );
      if (!u.length) throw new Error("Compra não encontrada");
      return { tabela: "parcelados", id: editId, msg: "Compra parcelada alterada" };
    }
    const r = await q<{ id: number }>(
      `INSERT INTO parcelados (data, descricao, cartao, valor_total, parcelas, categoria, origem, terceiro) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [...valsP, origem, terceiro]
    );
    return { tabela: "parcelados", id: r[0].id, msg: `${n}x de ${brl(total / n)} lançado a partir de ${data.slice(5, 7)}/${data.slice(0, 4)}` };
  }

  const valor = Number(d.valor);
  const tipo = String(d.tipo ?? "");
  const forma = String(d.forma ?? "");
  if (!(valor > 0)) throw new Error("Valor inválido");
  if (!(TIPOS_LANC as readonly string[]).includes(tipo)) throw new Error("Tipo inválido");
  if (forma && ![...FORMAS_FIXAS, ...codigos].includes(forma)) throw new Error("Forma de pagamento inválida");
  const metaId = tipo === "Poupança" && Number(d.meta_id) > 0 ? Number(d.meta_id) : null;
  const competencia = tipo === "Renda" && /^\d{4}-\d{2}$/.test(String(d.competencia ?? "")) && String(d.competencia) !== data.slice(0, 7)
    ? String(d.competencia) : null;
  const vals = [data, descricao, tipo, Math.round(valor * 100) / 100, String(d.categoria ?? ""), forma,
    d.pago !== false && d.pago !== "false", String(d.obs ?? "").trim()];
  if (editId) {
    const u = await q<{ id: number }>(
      `UPDATE lancamentos SET fatura = CASE WHEN data <> $1::date OR forma <> $6 THEN NULL ELSE fatura END,
              data=$1, descricao=$2, tipo=$3, valor=$4, categoria=$5, forma=$6, pago=$7, obs=$8, meta_id=$9, terceiro=$11, competencia=$12
        WHERE id=$10 RETURNING id`,
      [...vals, metaId, editId, tipo === "Renda" ? null : terceiro, competencia]
    );
    if (!u.length) throw new Error("Lançamento não encontrado");
    return { tabela: "lancamentos", id: editId, msg: "Lançamento alterado" };
  }
  const r = await q<{ id: number }>(
    `INSERT INTO lancamentos (data, descricao, tipo, valor, categoria, forma, pago, obs, origem, meta_id, terceiro, competencia)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [...vals, origem, metaId, tipo === "Renda" ? null : terceiro, competencia]
  );
  return { tabela: "lancamentos", id: r[0].id, msg: `Lançado em ${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}` };
}

export async function lancamentoPorId(id: number): Promise<Lancamento | null> {
  const r = await q(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, tipo, valor::float AS valor,
            categoria, forma, pago, obs, meta_id, terceiro, competencia FROM lancamentos WHERE id=$1`, [id]);
  return (r[0] as Lancamento) ?? null;
}

export type Parcelado = { id: number; data: string; descricao: string; cartao: number; valor_total: number; parcelas: number; categoria: string; terceiro?: string | null };

export async function parceladoPorId(id: number): Promise<Parcelado | null> {
  const r = await q(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, cartao, valor_total::float AS valor_total, parcelas, categoria, terceiro
       FROM parcelados WHERE id=$1`, [id]);
  return (r[0] as Parcelado) ?? null;
}

// ---------- Busca ----------
export type Filtros = { q?: string; tipo?: string; categoria?: string; forma?: string; de?: string; ate?: string };

/** Procura lançamentos e compras parceladas com os filtros informados (todos opcionais). */
export async function buscar(f: Filtros, limite = 500) {
  const lim = Math.max(1, Math.min(50000, Math.floor(limite)));
  const conds: string[] = [];
  const params: unknown[] = [];
  const add = (sqlTxt: string, v: unknown) => { params.push(v); conds.push(sqlTxt.replace("?", `$${params.length}`)); };
  if (f.q?.trim()) add(`(descricao ILIKE ? OR obs ILIKE $X)`.replace("$X", `$${params.length + 1}`), `%${f.q.trim()}%`);
  if (f.tipo) add(`tipo = ?`, f.tipo);
  if (f.categoria) add(`categoria = ?`, f.categoria);
  if (f.forma) add(`forma = ?`, f.forma);
  if (f.de && /^\d{4}-\d{2}-\d{2}$/.test(f.de)) add(`data >= ?`, f.de);
  if (f.ate && /^\d{4}-\d{2}-\d{2}$/.test(f.ate)) add(`data <= ?`, f.ate);
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const lanc = (await q(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, tipo, valor::float AS valor,
            categoria, forma, pago, obs, meta_id
       FROM lancamentos ${where} ORDER BY data DESC, id DESC LIMIT ${lim}`, params)) as Lancamento[];

  // Compras parceladas: só entram se o filtro não exclui (tipo/categoria não se aplicam a elas)
  let parc: Parcelado[] = [];
  if (!f.tipo) {
    const pc: string[] = [];
    const pp: unknown[] = [];
    const addP = (sqlTxt: string, v: unknown) => { pp.push(v); pc.push(sqlTxt.replace("?", `$${pp.length}`)); };
    if (f.q?.trim()) addP(`descricao ILIKE ?`, `%${f.q.trim()}%`);
    if (f.categoria) addP(`categoria = ?`, f.categoria);
    if (f.forma) {
      const n = Number(f.forma.replace(/\D/g, ""));
      if (f.forma.startsWith("Cartão") && n) addP(`cartao = ?`, n); else pc.push("false");
    }
    if (f.de && /^\d{4}-\d{2}-\d{2}$/.test(f.de)) addP(`data >= ?`, f.de);
    if (f.ate && /^\d{4}-\d{2}-\d{2}$/.test(f.ate)) addP(`data <= ?`, f.ate);
    parc = (await q(
      `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, cartao, valor_total::float AS valor_total, parcelas, categoria
         FROM parcelados ${pc.length ? "WHERE " + pc.join(" AND ") : ""} ORDER BY data DESC, id DESC LIMIT ${lim}`, pp)) as Parcelado[];
  }
  return { lanc, parc };
}

// ======================= Fase 2 =======================

export type Fixo = {
  id: number; descricao: string; dia: number; tipo: string; valor: number;
  categoria: string; forma: string; obs: string; inicio: string; fim: string | null;
  /** Quando preenchido, o fixo cai no N-ésimo dia útil do mês (e "dia" é ignorado) */
  dia_util: number | null;
  /** Financiamento: total de parcelas, nº da parcela no mês de início e nº do contrato */
  parcelas?: number | null; parcela_inicio?: number | null; contrato?: string | null;
};

/** Nº da parcela do financiamento que vence naquele mês (null se não for financiamento). */
export function parcelaNoMes(f: Pick<Fixo, "inicio" | "parcelas" | "parcela_inicio">, ano: number, mes: number) {
  if (!f.parcelas || !f.parcela_inicio) return null;
  const [a0, m0] = f.inicio.split("-").map(Number);
  return f.parcela_inicio + (ano * 12 + mes) - (a0 * 12 + m0);
}

/** fixo_id|AAAA-MM → valor confirmado naquele mês (null = marcado como pago, sem valor) */
export type PagosFixos = Map<string, number | null>;

/** Páscoa (algoritmo de Meeus) — para achar a Sexta-feira Santa. */
function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

/** Feriados nacionais (MM-DD) do ano. */
function feriados(ano: number) {
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];
  const sexta = new Date(pascoa(ano).getTime() - 2 * 86400000);
  return new Set([...fixos, `${String(sexta.getUTCMonth() + 1).padStart(2, "0")}-${String(sexta.getUTCDate()).padStart(2, "0")}`]);
}

/** Dia do mês do N-ésimo dia útil (seg a sex, sem feriados nacionais). */
export function diaUtil(ano: number, mes: number, n: number) {
  const fer = feriados(ano);
  const ultimo = new Date(ano, mes, 0).getDate();
  let conta = 0;
  for (let d = 1; d <= ultimo; d++) {
    const sem = new Date(Date.UTC(ano, mes - 1, d)).getUTCDay();
    if (sem === 0 || sem === 6 || fer.has(`${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`)) continue;
    if (++conta === n) return d;
  }
  return ultimo;
}

/** Dia em que o fixo cai naquele mês. */
export function diaDoFixo(f: Pick<Fixo, "dia" | "dia_util">, ano: number, mes: number) {
  return f.dia_util ? diaUtil(ano, mes, f.dia_util) : Math.min(f.dia, new Date(ano, mes, 0).getDate());
}

export const textoDiaFixo = (f: Pick<Fixo, "dia" | "dia_util">) => (f.dia_util ? `${f.dia_util}º dia útil` : `dia ${f.dia}`);

const ultimoDia = (ano: number, mes: number) => new Date(ano, mes, 0).getDate();

export async function fixos(): Promise<Fixo[]> {
  return (await q(
    `SELECT id, descricao, dia, dia_util, tipo, valor::float AS valor, categoria, forma, obs,
            to_char(inicio,'YYYY-MM-DD') AS inicio, to_char(fim,'YYYY-MM-DD') AS fim,
            parcelas, parcela_inicio, contrato
       FROM fixos ORDER BY dia, id`
  )) as Fixo[];
}

/** O fixo vale no mês se começou até o fim do mês e não terminou antes do início dele. */
function fixoValeNoMes(f: Fixo, ano: number, mes: number) {
  const ini = `${chaveMes(ano, mes)}-01`;
  const fim = `${chaveMes(ano, mes)}-${String(ultimoDia(ano, mes)).padStart(2, "0")}`;
  return f.inicio <= fim && (!f.fim || f.fim >= ini);
}

/** Transforma os fixos do mês em linhas de lançamento (com o "pago" daquele mês). */
export function fixosComoLancamentos(lista: Fixo[], pagos: PagosFixos, ano: number, mes: number): Lancamento[] {
  const chave = chaveMes(ano, mes);
  return lista.filter((f) => fixoValeNoMes(f, ano, mes)).map((f) => {
    const real = pagos.get(`${f.id}|${chave}`);
    const np = parcelaNoMes(f, ano, mes);
    const obsBase = np ? [`parcela ${np} de ${f.parcelas}`, f.obs].filter(Boolean).join(" · ") : f.obs;
    return {
      id: -f.id, fixoId: f.id,
      data: `${chave}-${String(diaDoFixo(f, ano, mes)).padStart(2, "0")}`,
      descricao: f.descricao, tipo: f.tipo, valor: real ?? f.valor, categoria: f.categoria,
      forma: f.forma, obs: real != null && Math.abs(real - f.valor) > 0.009 ? [obsBase, `previsto ${brl(f.valor)}`].filter(Boolean).join(" · ") : obsBase,
      pago: pagos.has(`${f.id}|${chave}`), meta_id: null,
    };
  });
}

export async function pagosDosFixos(meses: string[]): Promise<PagosFixos> {
  if (!meses.length) return new Map();
  const r = await q<{ fixo_id: number; mes: string; valor: number | null }>(
    `SELECT fixo_id, mes, valor::float AS valor FROM fixos_pagos WHERE mes = ANY($1) AND pago`, [meses]);
  return new Map(r.map((x) => [`${x.fixo_id}|${x.mes}`, x.valor]));
}

/** Tudo o que o painel e a tela de lançamentos precisam de um mês. */
export async function dadosDoMes(ano: number, mes: number) {
  const ant = lerMes(mesVizinho(ano, mes, -1));
  const [cards, lancDoisMeses, parcs, fx, pagos] = await Promise.all([
    cartoes(),
    lancamentosEntre(`${chaveMes(ant.ano, ant.mes)}-01`, `${mesVizinho(ano, mes, 1)}-01`),
    parceladosDesde(`${ano - 5}-01-01`),
    fixos(),
    pagosDosFixos([chaveMes(ano, mes)]),
  ]);
  const chave = chaveMes(ano, mes);
  const lanc = lancDoisMeses.filter((l) => mesDoLancamento(l) === chave);
  const fixosMes = fixosComoLancamentos(fx, pagos, ano, mes);
  const idx = ano * 12 + mes - 1;
  const parc = expandirParcelas(parcs as any[], cards, idx);
  // fatura do mês = compras deste mês até o fechamento + compras do mês anterior depois do fechamento
  const naFatura = lancamentosNaFatura(
    [...lancDoisMeses, ...fixosMes, ...fixosComoLancamentos(fx, new Map(), ant.ano, ant.mes)], cards, idx);
  return { cards, lanc, parc, fixosMes, todos: [...fixosMes, ...lanc], naFatura };
}

async function lancamentosEntre(ini: string, fimExclusivo: string): Promise<Lancamento[]> {
  return (await q(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, tipo, valor::float AS valor,
            categoria, forma, pago, obs, meta_id, to_char(fatura,'YYYY-MM-DD') AS fatura, competencia
       FROM lancamentos
      WHERE (data >= $1 AND data < $2)
         OR (competencia >= to_char($1::date,'YYYY-MM') AND competencia < to_char($2::date,'YYYY-MM'))
      ORDER BY data DESC, id DESC`, [ini, fimExclusivo])) as Lancamento[];
}

/** Balanço do ano: o resumo de cada um dos 12 meses, com poucas consultas. */
export async function balancoDoAno(ano: number) {
  const [cards, fx, pagos, lancs, parcs] = await Promise.all([
    cartoes(), fixos(),
    pagosDosFixos(Array.from({ length: 12 }, (_, i) => chaveMes(ano, i + 1))),
    lancamentosEntre(`${ano - 1}-12-01`, `${ano + 1}-01-01`), // inclui dezembro anterior (fatura de janeiro)
    parceladosDesde(`${ano - 5}-01-01`),
  ]);
  return Array.from({ length: 12 }, (_, i) => {
    const mes = i + 1;
    const idx = ano * 12 + i;
    const ant = lerMes(mesVizinho(ano, mes, -1));
    const fixosMes = fixosComoLancamentos(fx, pagos, ano, mes);
    const lanc = [...fixosMes, ...lancs.filter((l) => mesDoLancamento(l) === chaveMes(ano, mes))];
    const naFatura = lancamentosNaFatura(
      [...lanc, ...fixosComoLancamentos(fx, new Map(), ant.ano, ant.mes),
       ...lancs.filter((l) => l.data.startsWith(chaveMes(ant.ano, ant.mes)))], cards, idx);
    return { mes, ...resumo(lanc, expandirParcelas(parcs as any[], cards, idx), cards, naFatura) };
  });
}

// ---------- Metas ----------
export type Meta = { id: number; nome: string; valor_alvo: number; prazo: string | null; cor: string; poupado: number };

export async function metas(): Promise<Meta[]> {
  return (await q(
    `SELECT m.id, m.nome, m.valor_alvo::float AS valor_alvo, to_char(m.prazo,'YYYY-MM-DD') AS prazo, m.cor,
            COALESCE(SUM(l.valor), 0)::float AS poupado
       FROM metas m LEFT JOIN lancamentos l ON l.meta_id = m.id AND l.tipo = 'Poupança'
      GROUP BY m.id ORDER BY m.id`
  )) as Meta[];
}

// ---------- Patrimônio ----------
export type Campo = { nome: string; rotulo: string; tipo?: "texto" | "numero" | "data" | "sim_nao" };

/** Mesmos grupos e colunas da aba Patrimônio da planilha. */
export const GRUPOS_PATRIMONIO: Record<string, { titulo: string; icone: string; descricao: string; valor: string; campos: Campo[] }> = {
  guardado: {
    titulo: "Dinheiro guardado", icone: "🏦", descricao: "Descrição", valor: "Valor",
    campos: [
      { nome: "objetivo", rotulo: "Objetivo" }, { nome: "banco", rotulo: "Banco" },
      { nome: "liquidez", rotulo: "Liquidez" }, { nome: "pode_mexer", rotulo: "Pode mexer?", tipo: "sim_nao" },
    ],
  },
  investimento: {
    titulo: "Investimentos", icone: "📈", descricao: "Tipo", valor: "Valor atual",
    campos: [{ nome: "corretora", rotulo: "Corretora" }, { nome: "categoria", rotulo: "Categoria" }],
  },
  veiculo: {
    titulo: "Veículos", icone: "🚗", descricao: "Modelo", valor: "Tabela FIPE",
    campos: [
      { nome: "categoria", rotulo: "Categoria" }, { nome: "marca", rotulo: "Marca" },
      { nome: "seguro", rotulo: "Seguro (R$/ano)", tipo: "numero" }, { nome: "ipva", rotulo: "IPVA (R$)", tipo: "numero" },
    ],
  },
  imovel: {
    titulo: "Imóveis", icone: "🏠", descricao: "Tipo", valor: "Valor de mercado",
    campos: [
      { nome: "valor_pago", rotulo: "Valor pago (R$)", tipo: "numero" }, { nome: "estado", rotulo: "Estado" },
      { nome: "condominio", rotulo: "Condomínio (R$/mês)", tipo: "numero" },
    ],
  },
};

export type ItemPatrimonio = { id: number; grupo: string; descricao: string; valor: number; dados: Record<string, string>; atualizado_em: string };

export async function patrimonio(): Promise<ItemPatrimonio[]> {
  return (await q(
    `SELECT id, grupo, descricao, valor::float AS valor, dados, to_char(atualizado_em,'YYYY-MM-DD') AS atualizado_em
       FROM patrimonio ORDER BY grupo, id`
  )) as ItemPatrimonio[];
}

// ======================= Melhoria 3 =======================

/** Gastos do mês por categoria: Necessidades + Desejos (lançamentos e fixos) + parcelas do cartão. */
export function gastosPorCategoria(lanc: Lancamento[], parc: ParcelaMes[]) {
  const m = new Map<string, number>();
  const somar = (cat: string, v: number) => m.set(cat || "Sem categoria", (m.get(cat || "Sem categoria") ?? 0) + v);
  for (const l of lanc) if (l.tipo === "Necessidades" || l.tipo === "Desejos") somar(l.categoria, l.valor);
  for (const p of parc) somar(p.categoria ?? "", p.valor_parcela);
  return m;
}

/** O que já aconteceu e o que ainda falta no mês, para prever o saldo final. */
export function previsao(lanc: Lancamento[], parc: ParcelaMes[]) {
  const s = (f: (l: Lancamento) => boolean) => lanc.filter(f).reduce((t, l) => t + l.valor, 0);
  const recebido = s((l) => l.tipo === "Renda" && l.pago);
  const aReceber = s((l) => l.tipo === "Renda" && !l.pago);
  const pago = s((l) => ehGasto(l.tipo) && l.pago);
  const aPagar = s((l) => ehGasto(l.tipo) && !l.pago);
  const parcelas = parc.reduce((t, p) => t + p.valor_parcela, 0);
  return { recebido, aReceber, pago, aPagar, parcelas, saldoAtual: recebido - pago, saldoPrevisto: recebido + aReceber - pago - aPagar - parcelas };
}

/** No ritmo atual, quanto os gastos variáveis (lançados à mão, sem fixos) devem somar no fim do mês. */
export function projecaoVariaveis(lanc: Lancamento[], diaHoje: number, diasNoMes: number) {
  const variaveis = lanc.filter((l) => !l.fixoId && (l.tipo === "Necessidades" || l.tipo === "Desejos"))
    .reduce((t, l) => t + l.valor, 0);
  return diaHoje > 0 ? (variaveis / diaHoje) * diasNoMes : variaveis;
}

export async function orcamentos(): Promise<Map<string, number>> {
  const r = await q<{ categoria: string; limite: number }>(`SELECT categoria, limite::float AS limite FROM orcamentos`);
  return new Map(r.map((x) => [x.categoria, x.limite]));
}


// ---------- Guia de primeiros passos ----------
export type PassoGuia = { chave: string; titulo: string; texto: string; link: string; feito: boolean };

/** O que já foi configurado no site, para o checklist do painel. */
export async function progressoGuia(): Promise<PassoGuia[]> {
  const [r] = await q<Record<string, boolean>>(`SELECT
      EXISTS (SELECT 1 FROM cartoes WHERE banco <> '' AND fechamento IS NOT NULL) AS cartoes,
      EXISTS (SELECT 1 FROM fixos WHERE tipo = 'Renda') AS renda,
      EXISTS (SELECT 1 FROM fixos WHERE tipo <> 'Renda') AS contas,
      EXISTS (SELECT 1 FROM lancamentos) OR EXISTS (SELECT 1 FROM parcelados) AS lancou,
      EXISTS (SELECT 1 FROM lancamentos WHERE origem = 'importacao') OR EXISTS (SELECT 1 FROM parcelados WHERE origem = 'importacao') AS importou,
      EXISTS (SELECT 1 FROM orcamentos) AS orcamento,
      EXISTS (SELECT 1 FROM metas) AS meta`);
  return [
    { chave: "cartoes", titulo: "Confira seus cartões", link: "/cartoes", feito: r.cartoes,
      texto: "Nome do banco, limite e dia de FECHAMENTO de cada cartão. É o fechamento que decide em qual fatura cada compra cai." },
    { chave: "renda", titulo: "Cadastre o salário como fixo", link: "/fixos", feito: r.renda,
      texto: "Salário no 5º dia útil e adiantamento no dia 20. Ou importe o contracheque em PDF, que cria os dois sozinho." },
    { chave: "contas", titulo: "Cadastre as contas fixas", link: "/fixos", feito: r.contas,
      texto: "Aluguel, internet, luz, assinaturas… Entram sozinhas todo mês; você só marca o \"pago\"." },
    { chave: "importou", titulo: "Importe uma fatura ou extrato", link: "/importar", feito: r.importou,
      texto: "Fatura do cartão (.xlsx), extrato do banco ou do Flash (.csv) e contracheque (.pdf). Poupa digitação e não duplica." },
    { chave: "lancou", titulo: "Faça um lançamento à mão", link: "/lancamentos", feito: r.lancou,
      texto: "Para o que não vem em arquivo: compra em dinheiro, Pix avulso, parcelado novo. Também dá pelo app do celular." },
    { chave: "orcamento", titulo: "Defina limites por categoria", link: "/orcamento", feito: r.orcamento,
      texto: "Ex.: Mercado R$ 800, iFood R$ 150. O painel avisa quando chegar a 90% e quando estourar." },
    { chave: "meta", titulo: "Crie uma meta", link: "/metas", feito: r.meta,
      texto: "Reserva de emergência, viagem, carro… Lançamentos de Poupança ligados à meta enchem a barra." },
  ];
}

// ---------- Saldo das contas (Bradesco e Flash) ----------
export const CONTAS_SALDO = [
  { conta: "bradesco", nome: "Bradesco", icone: "🏦", formas: ["Pix", "Débito"], cor: "#cc092f" },
  { conta: "flash", nome: "Flash", icone: "🍽️", formas: ["Vale-alimentação"], cor: "#ea580c" },
  { conta: "dinheiro", nome: "Dinheiro", icone: "💵", formas: ["Dinheiro"], cor: "#15803d" },
] as const;

export const contaDaForma = (forma: string) => CONTAS_SALDO.find((c) => (c.formas as readonly string[]).includes(forma))?.conta ?? null;

export type SaldoConta = {
  conta: string; nome: string; icone: string; cor: string;
  base: { saldo: number; data: string; origem: string } | null;
  depois: number;      // entradas − saídas lançadas depois da data do extrato (até hoje)
  atual: number | null;
};

/**
 * Saldo de cada conta = saldo do último extrato importado (ou ajustado à mão)
 * + o que foi lançado nessa conta depois daquela data, até hoje (lançamentos e fixos marcados como pagos).
 */
export async function saldosContas(): Promise<SaldoConta[]> {
  const hoje = hojeSP();
  const bases = await q<{ conta: string; saldo: number; data: string; origem: string }>(
    `SELECT conta, saldo::float AS saldo, to_char(data,'YYYY-MM-DD') AS data, origem FROM saldos`);
  const lista = await fixos();
  const out: SaldoConta[] = [];
  for (const c of CONTAS_SALDO) {
    const base = bases.find((b) => b.conta === c.conta) ?? null;
    if (!base) { out.push({ ...c, base: null, depois: 0, atual: null }); continue; }
    const depois = await movimentoConta(c.formas, lista, base.data, hoje, c.conta);
    out.push({ ...c, base, depois, atual: Math.round((base.saldo + depois) * 100) / 100 });
  }
  return out;
}

/** Entradas − saídas de uma conta no período (de, ate] — lançamentos e fixos marcados como pagos. */
async function movimentoConta(formas: readonly string[], lista: Fixo[], de: string, ate: string, conta = "") {
  if (ate <= de) return 0;
  const [m] = await q<{ v: number }>(
    `SELECT COALESCE(SUM(CASE WHEN tipo='Renda' THEN valor ELSE -valor END),0)::float AS v
     FROM lancamentos WHERE forma = ANY($1) AND data > $2::date AND data <= $3::date`, [formas, de, ate]);
  // dinheiro em espécie: o saque no banco (Transferência "SAQUE…") é dinheiro que entra na carteira
  if (conta === "dinheiro") {
    const [s] = await q<{ v: number }>(
      `SELECT COALESCE(SUM(valor),0)::float AS v FROM lancamentos
        WHERE forma IN ('Pix','Débito') AND tipo='Transferência' AND descricao ~* '^\\s*saque' AND data > $1::date AND data <= $2::date`, [de, ate]);
    m.v += s.v;
  }
  let fx = 0;
  const meses: string[] = [];
  for (let d = new Date(`${de.slice(0, 7)}-01T12:00:00Z`); d.toISOString().slice(0, 7) <= ate.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1))
    meses.push(d.toISOString().slice(0, 7));
  const pagos = await pagosDosFixos(meses);
  const daConta = lista.filter((f) => formas.includes(f.forma));
  for (const mes of meses) {
    const [a, ms] = mes.split("-").map(Number);
    for (const l of fixosComoLancamentos(daConta, pagos, a, ms))
      if (l.pago && l.data > de && l.data <= ate) fx += l.tipo === "Renda" ? l.valor : -l.valor;
  }
  return Math.round((m.v + fx) * 100) / 100;
}

/** Saldo da conta no fim do dia "data", a partir do saldo do extrato (para frente ou para trás). */
export async function saldoContaEm(conta: string, data: string): Promise<number | null> {
  const c = CONTAS_SALDO.find((x) => x.conta === conta);
  if (!c) return null;
  const [base] = await q<{ saldo: number; data: string }>(`SELECT saldo::float AS saldo, to_char(data,'YYYY-MM-DD') AS data FROM saldos WHERE conta=$1`, [conta]);
  if (!base) return null;
  const lista = await fixos();
  const v = data >= base.data
    ? base.saldo + (await movimentoConta(c.formas, lista, base.data, data, c.conta))
    : base.saldo - (await movimentoConta(c.formas, lista, data, base.data, c.conta));
  return Math.round(v * 100) / 100;
}

/** Grava o saldo informado por um extrato (só se for igual ou mais novo que o já guardado). */
export async function gravarSaldoExtrato(conta: string, saldo: number, data: string) {
  const r = await q(`INSERT INTO saldos (conta, saldo, data, origem) VALUES ($1,$2,$3,'extrato')
     ON CONFLICT (conta) DO UPDATE SET saldo=EXCLUDED.saldo, data=EXCLUDED.data, origem='extrato', atualizado=now()
     WHERE saldos.data <= EXCLUDED.data RETURNING conta`, [conta, saldo, data]);
  return r.length > 0;
}
