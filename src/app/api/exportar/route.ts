// Exporta para Excel (.xlsx): resumo do ano, lançamentos, compras parceladas e fixos.
// Aceita os mesmos filtros da tela de Busca: ?q=&tipo=&categoria=&forma=&de=AAAA-MM-DD&ate=AAAA-MM-DD
import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import {
  balancoDoAno, buscar, cartoes, codigoCartao, fixos, lerMes, MESES, nomeCartao, type Filtros,
} from "@/lib/financas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MOEDA = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
const VERDE = "FF147A3D";

/** Converte "AAAA-MM-DD" numa data do Excel (sem problema de fuso). */
const dataExcel = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), 12));

function cabecalho(ws: ExcelJS.Worksheet, colunas: { header: string; key: string; width: number; fmt?: string }[]) {
  ws.columns = colunas.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.fmt ? { numFmt: c.fmt } : {} }));
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: VERDE } };
  h.alignment = { vertical: "middle" };
  h.height = 20;
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

function totalNoFim(ws: ExcelJS.Worksheet, colunasSoma: string[], rotuloCol = 1) {
  const n = ws.rowCount;
  if (n < 2) return;
  const r = ws.addRow({});
  r.getCell(rotuloCol).value = "Total";
  for (const key of colunasSoma) {
    const col = ws.getColumn(key);
    const letra = col.letter;
    r.getCell(col.number).value = { formula: `SUBTOTAL(9,${letra}2:${letra}${n})` };
    r.getCell(col.number).numFmt = MOEDA;
  }
  r.font = { bold: true };
}

export async function GET(req: NextRequest) {
  if (!(await logado())) return NextResponse.json({ erro: "Faça login no site para exportar." }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const anoAtual = lerMes().ano;
  const f: Filtros = {
    q: sp.get("q") ?? "", tipo: sp.get("tipo") ?? "", categoria: sp.get("categoria") ?? "", forma: sp.get("forma") ?? "",
    de: sp.get("de") || `${anoAtual}-01-01`, ate: sp.get("ate") || `${anoAtual}-12-31`,
  };
  const ano = Number(f.de!.slice(0, 4)) || anoAtual;

  const [{ lanc, parc }, cards, listaFixos, meses] = await Promise.all([
    buscar(f, 50000), cartoes(), fixos(), balancoDoAno(ano),
  ]);
  const nomeForma: Record<string, string> = Object.fromEntries(cards.map((c) => [codigoCartao(c.numero), nomeCartao(c)]));

  const wb = new ExcelJS.Workbook();
  wb.creator = "Gestão Julio Cesar";
  wb.created = new Date();

  // 1) Resumo do ano
  const ws1 = wb.addWorksheet(`Resumo ${ano}`);
  cabecalho(ws1, [
    { header: "Mês", key: "mes", width: 12 },
    { header: "Entradas", key: "entradas", width: 14, fmt: MOEDA },
    { header: "Necessidades", key: "necessidades", width: 14, fmt: MOEDA },
    { header: "Desejos", key: "desejos", width: 14, fmt: MOEDA },
    { header: "Parcelas", key: "parcelas", width: 14, fmt: MOEDA },
    { header: "Investido", key: "investido", width: 14, fmt: MOEDA },
    { header: "Saldo", key: "saldo", width: 14, fmt: MOEDA },
    { header: "% gasto", key: "pct", width: 10, fmt: "0%" },
    ...cards.map((c) => ({ header: `Fatura ${c.banco || codigoCartao(c.numero)}`, key: `c${c.numero}`, width: 16, fmt: MOEDA })),
  ]);
  for (const m of meses) {
    ws1.addRow({
      mes: MESES[m.mes - 1], entradas: m.entradas, necessidades: m.necessidades, desejos: m.desejos,
      parcelas: m.totalParcelas, investido: m.investido, saldo: m.saldo,
      pct: m.entradas > 0 ? m.saidas / m.entradas : null,
      ...Object.fromEntries(m.faturas.map((c) => [`c${c.numero}`, c.fatura])),
    });
  }
  totalNoFim(ws1, ["entradas", "necessidades", "desejos", "parcelas", "investido", "saldo", ...cards.map((c) => `c${c.numero}`)]);

  // 2) Lançamentos (com os filtros da busca)
  const ws2 = wb.addWorksheet("Lançamentos");
  cabecalho(ws2, [
    { header: "Data", key: "data", width: 12, fmt: "dd/mm/yyyy" },
    { header: "Descrição", key: "descricao", width: 32 },
    { header: "Tipo", key: "tipo", width: 14 },
    { header: "Categoria", key: "categoria", width: 22 },
    { header: "Forma de pagamento", key: "forma", width: 26 },
    { header: "Valor", key: "valor", width: 14, fmt: MOEDA },
    { header: "Pago/Recebido", key: "pago", width: 14 },
    { header: "Observações", key: "obs", width: 30 },
  ]);
  for (const l of [...lanc].reverse()) {
    ws2.addRow({
      data: dataExcel(l.data), descricao: l.descricao, tipo: l.tipo, categoria: l.categoria,
      forma: nomeForma[l.forma] ?? l.forma, valor: l.valor, pago: l.pago ? "Sim" : "Não", obs: l.obs,
    });
  }
  if (lanc.length) ws2.autoFilter = { from: "A1", to: `H${lanc.length + 1}` };
  totalNoFim(ws2, ["valor"]);

  // 3) Compras parceladas
  const ws3 = wb.addWorksheet("Compras parceladas");
  cabecalho(ws3, [
    { header: "Data da compra", key: "data", width: 14, fmt: "dd/mm/yyyy" },
    { header: "Descrição", key: "descricao", width: 30 },
    { header: "Cartão", key: "cartao", width: 26 },
    { header: "Categoria", key: "categoria", width: 22 },
    { header: "Parcelas", key: "parcelas", width: 10 },
    { header: "Valor da parcela", key: "parcela", width: 16, fmt: MOEDA },
    { header: "Valor total", key: "total", width: 14, fmt: MOEDA },
  ]);
  for (const p of [...parc].reverse()) {
    ws3.addRow({
      data: dataExcel(p.data), descricao: p.descricao, cartao: nomeForma[codigoCartao(p.cartao)] ?? codigoCartao(p.cartao),
      categoria: p.categoria, parcelas: p.parcelas, parcela: Math.round((p.valor_total / p.parcelas) * 100) / 100, total: p.valor_total,
    });
  }
  totalNoFim(ws3, ["total"]);

  // 4) Fixos
  const ws4 = wb.addWorksheet("Fixos");
  cabecalho(ws4, [
    { header: "Dia", key: "dia", width: 6 },
    { header: "Descrição", key: "descricao", width: 30 },
    { header: "Tipo", key: "tipo", width: 14 },
    { header: "Categoria", key: "categoria", width: 22 },
    { header: "Forma", key: "forma", width: 26 },
    { header: "Valor", key: "valor", width: 14, fmt: MOEDA },
    { header: "Início", key: "inicio", width: 12, fmt: "mm/yyyy" },
    { header: "Fim", key: "fim", width: 12, fmt: "mm/yyyy" },
    { header: "Observações", key: "obs", width: 30 },
  ]);
  for (const x of listaFixos) {
    ws4.addRow({
      dia: x.dia_util ? `${x.dia_util}º dia útil` : x.dia, descricao: x.descricao, tipo: x.tipo, categoria: x.categoria, forma: nomeForma[x.forma] ?? x.forma,
      valor: x.valor, inicio: dataExcel(x.inicio), fim: x.fim ? dataExcel(x.fim) : null, obs: x.obs,
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  const nome = `gestao-julio_${f.de}_a_${f.ate}.xlsx`;
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
