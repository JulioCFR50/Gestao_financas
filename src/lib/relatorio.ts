// Relatório em PDF (para ler e imprimir): resumo do mês, cartões, categorias, ano, lançamentos, parcelas e metas.
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import {
  balancoDoAno, brl, codigoCartao, dadosDoMes, lerMes, MESES, metas, nomeCartao, orcamentos, previsao, resumo, saldosContas,
  ORIGEM_FORMA, type Cartao,
} from "./financas";

const A4 = { w: 595.28, h: 841.89 };
const M = 40; // margem
const VERDE = rgb(0.078, 0.478, 0.239), CINZA = rgb(0.42, 0.45, 0.5), ESCURO = rgb(0.11, 0.14, 0.19), CLARO = rgb(0.95, 0.96, 0.97);
const VERMELHO = rgb(0.7, 0.16, 0.18);

/** A fonte padrão do PDF só tem letras latinas: tira emojis e símbolos que ela não desenha. */
const EXTRAS = new Set([..."–—‘’“”•…€"]);
function limpar(s: unknown) {
  return String(s ?? "").replace(/−/g, "-").replace(/→/g, ">").split("")
    .filter((c) => c.charCodeAt(0) < 256 || EXTRAS.has(c)).join("").replace(/\s+/g, " ").trim();
}
const dataBr = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

class Pdf {
  doc!: PDFDocument; f!: PDFFont; b!: PDFFont; p!: PDFPage; y = 0; pagina = 0;
  static async criar() { const x = new Pdf(); x.doc = await PDFDocument.create(); x.f = await x.doc.embedFont(StandardFonts.Helvetica); x.b = await x.doc.embedFont(StandardFonts.HelveticaBold); x.nova(); return x; }
  nova() {
    this.p = this.doc.addPage([A4.w, A4.h]); this.pagina++; this.y = A4.h - M;
    this.p.drawText(limpar(`Gestão Julio Cesar · página ${this.pagina}`), { x: M, y: 20, size: 8, font: this.f, color: CINZA });
  }
  espaco(h: number) { if (this.y - h < M) this.nova(); }
  cortar(t: string, font: PDFFont, size: number, larg: number) {
    let s = limpar(t);
    if (font.widthOfTextAtSize(s, size) <= larg) return s;
    while (s.length > 1 && font.widthOfTextAtSize(s + "…", size) > larg) s = s.slice(0, -1);
    return s + "…";
  }
  texto(t: string, o: { size?: number; bold?: boolean; cor?: ReturnType<typeof rgb>; x?: number; gap?: number } = {}) {
    const size = o.size ?? 10; this.espaco(size + 4);
    this.p.drawText(this.cortar(t, o.bold ? this.b : this.f, size, A4.w - 2 * M - (o.x ?? 0)), { x: M + (o.x ?? 0), y: this.y - size, size, font: o.bold ? this.b : this.f, color: o.cor ?? ESCURO });
    this.y -= size + (o.gap ?? 4);
  }
  titulo(t: string) {
    this.espaco(40); this.y -= 8;
    this.p.drawText(limpar(t), { x: M, y: this.y - 13, size: 13, font: this.b, color: VERDE });
    this.y -= 18; this.p.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.8, color: VERDE }); this.y -= 8;
  }
  /** Tabela simples; colunas com "dir" ficam alinhadas à direita (valores). Quebra de página repete o cabeçalho. */
  tabela(cols: { t: string; w: number; dir?: boolean }[], linhas: (string | number)[][], o: { total?: (string | number)[]; corValor?: (l: (string | number)[], i: number) => ReturnType<typeof rgb> | undefined } = {}) {
    const larg = A4.w - 2 * M, soma = cols.reduce((a, c) => a + c.w, 0), ws = cols.map((c) => (c.w / soma) * larg);
    const alt = 15, size = 8.5;
    const cab = () => {
      this.espaco(alt * 2);
      this.p.drawRectangle({ x: M, y: this.y - alt, width: larg, height: alt, color: VERDE });
      let x = M; cols.forEach((c, i) => { this.cel(c.t, x, ws[i], c.dir, this.b, size, rgb(1, 1, 1)); x += ws[i]; });
      this.y -= alt;
    };
    cab();
    linhas.forEach((l, n) => {
      if (this.y - alt < M) { this.nova(); cab(); }
      if (n % 2) this.p.drawRectangle({ x: M, y: this.y - alt, width: larg, height: alt, color: CLARO });
      let x = M; cols.forEach((c, i) => { this.cel(String(l[i] ?? ""), x, ws[i], c.dir, this.f, size, o.corValor?.(l, i) ?? ESCURO); x += ws[i]; });
      this.y -= alt;
    });
    if (!linhas.length) { this.cel("Nada neste período.", M, larg, false, this.f, size, CINZA); this.y -= alt; }
    if (o.total) {
      if (this.y - alt < M) this.nova();
      this.p.drawLine({ start: { x: M, y: this.y }, end: { x: M + larg, y: this.y }, thickness: 0.6, color: CINZA });
      let x = M; cols.forEach((c, i) => { this.cel(String(o.total![i] ?? ""), x, ws[i], c.dir, this.b, size, ESCURO); x += ws[i]; });
      this.y -= alt;
    }
    this.y -= 6;
  }
  cel(t: string, x: number, w: number, dir: boolean | undefined, font: PDFFont, size: number, cor: ReturnType<typeof rgb>) {
    const s = this.cortar(t, font, size, w - 8);
    const tx = dir ? x + w - 4 - font.widthOfTextAtSize(s, size) : x + 4;
    this.p.drawText(s, { x: tx, y: this.y - 11, size, font, color: cor });
  }
}

const ondeTexto = (forma: string, cards: Cartao[]) => {
  const c = cards.find((x) => codigoCartao(x.numero) === forma);
  if (c) return `${c.banco || codigoCartao(c.numero)} (crédito)`;
  const o = ORIGEM_FORMA[forma];
  return o ? (o.onde === forma ? o.onde : `${o.onde} (${forma})`) : forma;
};

export async function gerarRelatorioPdf(ano?: number, mes?: number): Promise<{ buf: Uint8Array<ArrayBuffer>; nome: string }> {
  const hoje = lerMes();
  ano ??= hoje.ano; mes ??= hoje.mes;
  const [d, ano12, listaMetas, saldos, limites] = await Promise.all([dadosDoMes(ano, mes), balancoDoAno(ano), metas(), saldosContas(), orcamentos()]);
  const r = resumo(d.todos, d.parc, d.cards, d.naFatura);
  const pv = previsao(d.todos, d.parc);
  const pdf = await Pdf.criar();
  const gerado = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

  pdf.texto("Gestão Julio Cesar", { size: 20, bold: true, cor: VERDE, gap: 2 });
  pdf.texto(`Relatório financeiro de ${MESES[mes - 1]} de ${ano} · gerado em ${gerado}`, { size: 10, cor: CINZA, gap: 6 });

  pdf.titulo(`Resumo de ${MESES[mes - 1]}`);
  pdf.tabela([{ t: "Entradas", w: 1, dir: true }, { t: "Saídas", w: 1, dir: true }, { t: "Investido", w: 1, dir: true }, { t: "Saldo do mês", w: 1, dir: true }, { t: "% gasto", w: 0.7, dir: true }],
    [[brl(r.entradas), brl(r.saidas), brl(r.investido), brl(r.saldo), r.entradas > 0 ? `${r.termometro.toFixed(0)}%` : "-"]],
    { corValor: (_, i) => (i === 3 && r.saldo < 0 ? VERMELHO : undefined) });
  pdf.tabela([{ t: "Recebido", w: 1, dir: true }, { t: "A receber", w: 1, dir: true }, { t: "Pago", w: 1, dir: true }, { t: "A pagar", w: 1, dir: true }, { t: "Parcelas", w: 1, dir: true }, { t: "Saldo previsto", w: 1.1, dir: true }],
    [[brl(pv.recebido), brl(pv.aReceber), brl(pv.pago), brl(pv.aPagar), brl(pv.parcelas), brl(pv.saldoPrevisto)]]);
  const comSaldo = saldos.filter((s) => s.atual != null);
  if (comSaldo.length)
    pdf.tabela([{ t: "Conta", w: 1.2 }, { t: "Saldo agora", w: 1, dir: true }, { t: "Base", w: 2 }],
      comSaldo.map((s) => [s.nome, brl(s.atual!), `extrato/ajuste de ${dataBr(s.base!.data)}${s.depois ? ` + ${brl(s.depois)} lançado depois` : ""}`]));

  pdf.titulo(`Faturas dos cartões (${MESES[mes - 1]})`);
  const fats = r.faturas.filter((c) => c.banco || c.fatura > 0);
  pdf.tabela([{ t: "Cartão", w: 2 }, { t: "Fecha dia", w: 0.8, dir: true }, { t: "Fatura", w: 1, dir: true }, { t: "Limite", w: 1, dir: true }, { t: "Uso", w: 0.6, dir: true }],
    fats.map((c) => [nomeCartao(c), c.fechamento ?? "-", brl(c.fatura), c.limite ? brl(c.limite) : "-", c.limite ? `${c.usoPct.toFixed(0)}%` : "-"]),
    { total: ["Total", "", brl(fats.reduce((a, c) => a + c.fatura, 0)), "", ""] });

  pdf.titulo("Gastos por categoria");
  const lim = limites;
  pdf.tabela([{ t: "Categoria", w: 2 }, { t: "Gasto", w: 1, dir: true }, { t: "Limite", w: 1, dir: true }, { t: "% do limite", w: 0.8, dir: true }],
    r.porCategoria.map(([cat, v]) => { const l = lim.get(cat); return [cat, brl(v), l ? brl(l) : "-", l ? `${((v / l) * 100).toFixed(0)}%` : "-"]; }),
    { total: ["Total", brl(r.porCategoria.reduce((a, [, v]) => a + v, 0)), "", ""],
      corValor: (l, i) => (i === 3 && parseFloat(String(l[3])) > 100 ? VERMELHO : undefined) });

  pdf.titulo(`Resumo do ano de ${ano}`);
  const tot = (k: "entradas" | "saidas" | "investido" | "saldo") => brl(ano12.reduce((a, m) => a + m[k], 0));
  pdf.tabela([{ t: "Mês", w: 1.2 }, { t: "Entradas", w: 1, dir: true }, { t: "Saídas", w: 1, dir: true }, { t: "Investido", w: 1, dir: true }, { t: "Saldo", w: 1, dir: true }],
    ano12.map((m) => [MESES[m.mes - 1], brl(m.entradas), brl(m.saidas), brl(m.investido), brl(m.saldo)]),
    { total: ["Total", tot("entradas"), tot("saidas"), tot("investido"), tot("saldo")], corValor: (l, i) => (i === 4 && String(l[4]).includes("-") ? VERMELHO : undefined) });

  pdf.titulo(`Lançamentos de ${MESES[mes - 1]} (incluindo fixos)`);
  const lancs = [...d.todos].sort((a, b) => a.data.localeCompare(b.data));
  pdf.tabela([{ t: "Dia", w: 0.45 }, { t: "Descrição", w: 2.4 }, { t: "Categoria", w: 1.4 }, { t: "Onde", w: 1.8 }, { t: "Valor", w: 1, dir: true }, { t: "Pago", w: 0.5 }],
    lancs.map((l) => [l.data.slice(8, 10), l.descricao, l.categoria, ondeTexto(l.forma, d.cards), `${l.tipo === "Renda" ? "+" : ""}${brl(l.valor)}`, l.pago ? "sim" : "não"]),
    { corValor: (l, i) => (i === 4 && String(l[4]).startsWith("+") ? VERDE : undefined) });

  pdf.titulo(`Parcelas que caem em ${MESES[mes - 1]}`);
  pdf.tabela([{ t: "Compra", w: 2.6 }, { t: "Cartão", w: 1.8 }, { t: "Parcela", w: 0.7, dir: true }, { t: "Valor", w: 1, dir: true }],
    d.parc.map((p) => [`${p.descricao} (${dataBr(p.data)})`, ondeTexto(codigoCartao(p.cartao), d.cards), `${p.atual}/${p.parcelas}`, brl(p.valor_parcela)]),
    { total: ["Total", "", "", brl(d.parc.reduce((a, p) => a + p.valor_parcela, 0))] });

  if (listaMetas.length) {
    pdf.titulo("Metas");
    pdf.tabela([{ t: "Meta", w: 2 }, { t: "Guardado", w: 1, dir: true }, { t: "Objetivo", w: 1, dir: true }, { t: "%", w: 0.6, dir: true }, { t: "Prazo", w: 0.9 }],
      listaMetas.map((m) => [m.nome, brl(m.poupado), brl(m.valor_alvo), m.valor_alvo > 0 ? `${Math.min(100, (m.poupado / m.valor_alvo) * 100).toFixed(0)}%` : "-", m.prazo ? dataBr(m.prazo) : "-"]));
  }

  const bytes = await pdf.doc.save();
  const dia = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return { buf: new Uint8Array(bytes), nome: `gestao-relatorio-${dia}.pdf` };
}
