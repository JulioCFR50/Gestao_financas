import { q } from "./db";

export const TIPOS = ["Necessidades", "Desejos", "Renda", "Poupança"] as const;
export const FORMAS_FIXAS = ["Pix", "Débito", "Dinheiro"];
export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho",
  "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export type Cartao = { numero: number; banco: string; limite: number; fechamento: number | null; cor: string };
export type Lancamento = {
  id: number; data: string; descricao: string; tipo: string; valor: number;
  categoria: string; forma: string; pago: boolean; obs: string;
};
export type ParcelaMes = {
  id: number; descricao: string; cartao: number; valor_total: number; parcelas: number;
  atual: number; valor_parcela: number; data: string;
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
  const rows = await q(`SELECT numero, banco, limite::float AS limite, fechamento, cor FROM cartoes ORDER BY numero`);
  return rows as Cartao[];
}

export async function categorias(): Promise<{ id: number; nome: string; descricao: string }[]> {
  return (await q(`SELECT id, nome, descricao FROM categorias ORDER BY id`)) as any;
}

export async function lancamentosDoMes(ano: number, mes: number): Promise<Lancamento[]> {
  const [ini, fim] = intervalo(ano, mes);
  const rows = await q(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, descricao, tipo, valor::float AS valor,
            categoria, forma, pago, obs
       FROM lancamentos WHERE data >= $1 AND data < $2 ORDER BY data DESC, id DESC`,
    [ini, fim]
  );
  return rows as Lancamento[];
}

/** Parcelas que caem no mês: a parcela k de uma compra cai no mês da compra + (k-1). */
export async function parcelasDoMes(ano: number, mes: number): Promise<ParcelaMes[]> {
  const idx = ano * 12 + (mes - 1);
  const rows = await q(
    `SELECT id, descricao, cartao, valor_total::float AS valor_total, parcelas,
            to_char(data,'YYYY-MM-DD') AS data,
            ($1 - (EXTRACT(YEAR FROM data)::int * 12 + EXTRACT(MONTH FROM data)::int - 1)) + 1 AS atual
       FROM parcelados
      WHERE $1 BETWEEN (EXTRACT(YEAR FROM data)::int * 12 + EXTRACT(MONTH FROM data)::int - 1)
                   AND (EXTRACT(YEAR FROM data)::int * 12 + EXTRACT(MONTH FROM data)::int - 1) + parcelas - 1
      ORDER BY data DESC, id DESC`,
    [idx]
  );
  return (rows as any[]).map((r) => ({ ...r, valor_parcela: Math.round((r.valor_total / r.parcelas) * 100) / 100 }));
}

export async function rendaConfigurada(): Promise<number> {
  const r = await q<{ valor: string }>(`SELECT valor FROM config WHERE chave='renda_mensal'`);
  return Number(r[0]?.valor ?? 0);
}

/** Números do painel, com a mesma lógica da planilha. */
export function resumo(lanc: Lancamento[], parc: ParcelaMes[], cards: Cartao[]) {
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
    const avulsos = lanc.filter((l) => l.forma === cod && l.tipo !== "Renda").reduce((s, l) => s + l.valor, 0);
    const parcelas = parc.filter((p) => p.cartao === c.numero).reduce((s, p) => s + p.valor_parcela, 0);
    const fatura = avulsos + parcelas;
    return { ...c, fatura, usoPct: c.limite > 0 ? Math.min(100, (fatura / c.limite) * 100) : 0 };
  });

  const porDia: number[] = Array(31).fill(0);
  for (const l of lanc) if (l.tipo === "Necessidades" || l.tipo === "Desejos") porDia[Number(l.data.slice(8, 10)) - 1] += l.valor;
  for (const p of parc) porDia[Number(p.data.slice(8, 10)) - 1] += p.valor_parcela;

  const porCategoria = new Map<string, number>();
  for (const l of lanc) if (l.tipo !== "Renda") porCategoria.set(l.categoria || "Sem categoria", (porCategoria.get(l.categoria || "Sem categoria") ?? 0) + l.valor);

  return {
    entradas, necessidades, desejos, investido, saidas, saldo, totalParcelas,
    termometro: entradas > 0 ? (saidas / entradas) * 100 : 0,
    faturas, porDia,
    porCategoria: [...porCategoria.entries()].sort((a, b) => b[1] - a[1]),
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

  if (d.modo === "parcelado") {
    const total = Number(d.valorTotal);
    const n = Math.floor(Number(d.parcelas));
    const cartaoTxt = String(d.cartao ?? "");
    const numero = Number(cartaoTxt.replace(/\D/g, ""));
    if (!(total > 0)) throw new Error("Valor total inválido");
    if (!(n >= 1 && n <= 48)) throw new Error("Parcelas deve ser de 1 a 48");
    if (!cards.some((c) => c.numero === numero)) throw new Error("Cartão inválido");
    const r = await q<{ id: number }>(
      `INSERT INTO parcelados (data, descricao, cartao, valor_total, parcelas, origem) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [data, descricao, numero, Math.round(total * 100) / 100, n, origem]
    );
    return { tabela: "parcelados", id: r[0].id, msg: `${n}x de ${brl(total / n)} lançado a partir de ${data.slice(5, 7)}/${data.slice(0, 4)}` };
  }

  const valor = Number(d.valor);
  const tipo = String(d.tipo ?? "");
  const forma = String(d.forma ?? "");
  if (!(valor > 0)) throw new Error("Valor inválido");
  if (!(TIPOS as readonly string[]).includes(tipo)) throw new Error("Tipo inválido");
  if (forma && ![...FORMAS_FIXAS, ...codigos].includes(forma)) throw new Error("Forma de pagamento inválida");
  const r = await q<{ id: number }>(
    `INSERT INTO lancamentos (data, descricao, tipo, valor, categoria, forma, pago, obs, origem)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [data, descricao, tipo, Math.round(valor * 100) / 100, String(d.categoria ?? ""), forma,
     d.pago !== false && d.pago !== "false", String(d.obs ?? "").trim(), origem]
  );
  return { tabela: "lancamentos", id: r[0].id, msg: `Lançado em ${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}` };
}
