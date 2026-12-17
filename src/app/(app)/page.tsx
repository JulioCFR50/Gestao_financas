import Link from "next/link";
import {
  brl, chaveMes, codigoCartao, dadosDoMes, lerMes, MESES, mesVizinho, metas, orcamentos, projecaoVariaveis,
  rendaConfigurada, resumo,
} from "@/lib/financas";

type Alerta = { nivel: "perigo" | "atencao" | "info"; texto: string; link?: string };

const CORES_ALERTA = {
  perigo: "bg-red-50 border-red-300 text-red-800",
  atencao: "bg-amber-50 border-amber-300 text-amber-900",
  info: "bg-blue-50 border-blue-200 text-blue-900",
};

/** Período de compras que entra na fatura do mês: do dia seguinte ao fechamento do mês anterior até o fechamento. */
function periodoFatura(ano: number, mes: number, fech: number) {
  const ant = new Date(ano, mes - 2, 1);
  const ultimoAnt = new Date(ano, mes - 1, 0).getDate();
  const ultimo = new Date(ano, mes, 0).getDate();
  const iniDia = Math.min(fech + 1, ultimoAnt + 1);
  const ini = iniDia > ultimoAnt ? `01/${String(mes).padStart(2, "0")}` : `${String(iniDia).padStart(2, "0")}/${String(ant.getMonth() + 1).padStart(2, "0")}`;
  return `${ini} a ${String(Math.min(fech, ultimo)).padStart(2, "0")}/${String(mes).padStart(2, "0")}`;
}

export const dynamic = "force-dynamic";

function Kpi({ titulo, valor, cor, icone }: { titulo: string; valor: number; cor: string; icone: string }) {
  return (
    <div className="rounded-2xl p-3 sm:p-4 text-white shadow min-w-0" style={{ background: cor }}>
      <div className="text-sm opacity-90">{icone} {titulo}</div>
      <div className="text-lg sm:text-2xl font-bold mt-1 font-mono truncate">{brl(valor)}</div>
    </div>
  );
}

export default async function Painel({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const { ano, mes } = lerMes(m);
  const [{ cards, lanc: soLanc, parc, todos, fixosMes, naFatura }, renda, listaMetas, limites] = await Promise.all([
    dadosDoMes(ano, mes), rendaConfigurada(), metas(), orcamentos(),
  ]);
  const r = resumo(todos, parc, cards, naFatura);

  // ---------- Alertas ----------
  const hojeTxt = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const hoje = lerMes();
  const ehMesAtual = hoje.ano === ano && hoje.mes === mes;
  const diaHoje = Number(hojeTxt.slice(8, 10));
  const mesTxt = chaveMes(ano, mes);
  const alertas: Alerta[] = [];
  for (const c of r.faturas) {
    if (c.limite > 0 && c.fatura >= c.limite) alertas.push({ nivel: "perigo", texto: `${c.banco || codigoCartao(c.numero)}: fatura de ${brl(c.fatura)} passou do limite de ${brl(c.limite)}.` });
    else if (c.limite > 0 && c.usoPct >= 80) alertas.push({ nivel: "atencao", texto: `${c.banco || codigoCartao(c.numero)}: ${c.usoPct.toFixed(0)}% do limite já usado nesta fatura.` });
  }
  if (r.entradas > 0 && r.termometro > 100) alertas.push({ nivel: "perigo", texto: `As saídas (${brl(r.saidas)}) passaram das entradas (${brl(r.entradas)}).` });
  else if (r.saldo < 0) alertas.push({ nivel: "perigo", texto: `Saldo do mês negativo: ${brl(r.saldo)}.` });
  if (mesTxt <= hojeTxt.slice(0, 7)) {
    const vencidos = [...fixosMes, ...soLanc].filter((l) => !l.pago && l.data < hojeTxt);
    const despesas = vencidos.filter((l) => l.tipo !== "Renda");
    const receitas = vencidos.filter((l) => l.tipo === "Renda");
    if (despesas.length) alertas.push({ nivel: "atencao", link: `/lancamentos?m=${mesTxt}`,
      texto: `${despesas.length} conta(s) vencida(s) ainda não marcada(s) como paga(s): ${despesas.slice(0, 3).map((l) => l.descricao).join(", ")}${despesas.length > 3 ? "…" : ""} (${brl(despesas.reduce((s, l) => s + l.valor, 0))}).` });
    if (receitas.length) alertas.push({ nivel: "info", link: `/lancamentos?m=${mesTxt}`,
      texto: `${receitas.length} entrada(s) prevista(s) ainda não marcada(s) como recebida(s): ${receitas.map((l) => l.descricao).slice(0, 3).join(", ")}.` });
  }
  for (const [cat, v] of r.porCategoria) {
    const lim = limites.get(cat);
    if (!lim) continue;
    if (v > lim) alertas.push({ nivel: "perigo", link: `/orcamento?m=${mesTxt}`, texto: `Orçamento de ${cat} estourado: ${brl(v)} de ${brl(lim)} (passou ${brl(v - lim)}).` });
    else if (v >= lim * 0.9) alertas.push({ nivel: "atencao", link: `/orcamento?m=${mesTxt}`, texto: `${cat}: ${((v / lim) * 100).toFixed(0)}% do orçamento usado (resta ${brl(lim - v)}).` });
  }
  const diasNoMesAtual = new Date(ano, mes, 0).getDate();
  const projecao = ehMesAtual ? projecaoVariaveis(todos, diaHoje, diasNoMesAtual) : null;
  const pv = r.previsao;
  if (ehMesAtual) {
    for (const c of cards) {
      if (!c.fechamento) continue;
      const falta = c.fechamento - diaHoje;
      if (falta >= 0 && falta <= 3) alertas.push({ nivel: "info", texto: `${c.banco || codigoCartao(c.numero)} fecha ${falta === 0 ? "hoje" : `em ${falta} dia(s)`} (dia ${c.fechamento}). Compras depois disso vão para a fatura do mês seguinte.` });
    }
    for (const m of listaMetas) {
      if (!m.prazo || m.poupado >= m.valor_alvo) continue;
      const dias = Math.round((new Date(m.prazo).getTime() - new Date(hojeTxt).getTime()) / 86400000);
      if (dias >= 0 && dias <= 60) alertas.push({ nivel: "atencao", link: "/metas", texto: `Meta "${m.nome}" vence em ${dias} dia(s) e faltam ${brl(m.valor_alvo - m.poupado)}.` });
    }
  }
  const maxDia = Math.max(1, ...r.porDia);
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const termo = Math.min(100, r.termometro);
  const corTermo = r.termometro <= 70 ? "#16a34a" : r.termometro <= 100 ? "#f59e0b" : "#dc2626";
  const status = r.entradas === 0 ? "Lance suas entradas do mês" : r.termometro <= 70 ? "No azul 💚" : r.termometro <= 100 ? "Atenção ⚠️" : "No vermelho 🔴";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/?m=${mesVizinho(ano, mes, -1)}`} className="btn-sec">◀</Link>
        <h1 className="text-2xl font-bold flex-1 text-center">{MESES[mes - 1]} {ano}</h1>
        <Link href={`/?m=${mesVizinho(ano, mes, 1)}`} className="btn-sec">▶</Link>
      </div>

      {alertas.length > 0 && (
        <section className="space-y-2">
          {alertas.map((a, i) => (
            <div key={i} className={`border rounded-xl px-4 py-2 text-sm flex items-center gap-2 ${CORES_ALERTA[a.nivel]}`}>
              <span>{a.nivel === "perigo" ? "🔴" : a.nivel === "atencao" ? "⚠️" : "ℹ️"}</span>
              <span className="flex-1">{a.texto}</span>
              {a.link && <Link href={a.link} className="underline whitespace-nowrap">ver</Link>}
            </div>
          ))}
        </section>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi titulo="Entradas do mês" valor={r.entradas} cor="linear-gradient(135deg,#22a06b,#16794c)" icone="⬆️" />
        <Kpi titulo="Saídas do mês" valor={r.saidas} cor="linear-gradient(135deg,#e5484d,#b4282e)" icone="⬇️" />
        <Kpi titulo="Total investido" valor={r.investido} cor="linear-gradient(135deg,#4b86b4,#2f5f8a)" icone="🐷" />
        <Kpi titulo="Saldo do mês" valor={r.saldo} cor="linear-gradient(135deg,#3a3f4b,#1f232b)" icone="💲" />
      </section>

      <section className="card p-4">
        <div className="flex flex-wrap justify-between items-baseline gap-2">
          <h2 className="font-semibold">🔮 Previsão do mês</h2>
          <span className="text-xs text-gray-500">baseada no que está marcado como pago / recebido</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mt-3 text-sm">
          <div><div className="text-gray-500">Recebido</div><div className="font-semibold text-green-700">{brl(pv.recebido)}</div></div>
          <div><div className="text-gray-500">A receber</div><div className="font-semibold">{brl(pv.aReceber)}</div></div>
          <div><div className="text-gray-500">Pago</div><div className="font-semibold text-red-700">{brl(pv.pago)}</div></div>
          <div><div className="text-gray-500">A pagar</div><div className="font-semibold">{brl(pv.aPagar)}</div></div>
          <div><div className="text-gray-500">Parcelas do cartão</div><div className="font-semibold">{brl(pv.parcelas)}</div></div>
          <div className="rounded-lg bg-gray-50 p-2 -m-2 md:m-0">
            <div className="text-gray-500">Saldo previsto no fim</div>
            <div className={`font-bold text-base ${pv.saldoPrevisto < 0 ? "text-red-600" : "text-green-700"}`}>{brl(pv.saldoPrevisto)}</div>
          </div>
        </div>
        {projecao !== null && projecao > 0 && (
          <p className="text-xs text-gray-600 mt-3">
            📈 No ritmo atual, seus gastos variáveis (sem os fixos) devem fechar o mês em torno de <b>{brl(projecao)}</b>.
          </p>
        )}
      </section>

      <section className="grid lg:grid-cols-3 gap-3">
        <div className="card p-4">
          <h2 className="font-semibold">🌡️ Termômetro financeiro</h2>
          <p className="text-xs text-gray-500">% das entradas que já saiu</p>
          <div className="mt-4 h-4 rounded-full bg-gray-200 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${termo}%`, background: corTermo }} />
          </div>
          <div className="flex justify-between mt-2 text-sm">
            <span className="font-bold" style={{ color: corTermo }}>{r.termometro.toFixed(1)}%</span>
            <span>{status}</span>
          </div>
          <dl className="mt-4 text-sm space-y-1">
            <div className="flex justify-between"><dt>Necessidades</dt><dd>{brl(r.necessidades)}</dd></div>
            <div className="flex justify-between"><dt>Desejos</dt><dd>{brl(r.desejos)}</dd></div>
            <div className="flex justify-between"><dt>Parcelas no cartão</dt><dd>{brl(r.totalParcelas)}</dd></div>
            <div className="flex justify-between text-gray-500"><dt>Renda configurada</dt><dd>{brl(renda)}</dd></div>
          </dl>
        </div>

        <div className="card p-4 lg:col-span-2 min-w-0 overflow-hidden">
          <h2 className="font-semibold">📅 Gastos diários</h2>
          <div className="mt-4 flex items-end gap-[3px] h-40">
            {r.porDia.slice(0, diasNoMes).map((v, i) => (
              <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={`Dia ${i + 1}: ${brl(v)}`}>
                <div className="w-full rounded-t bg-[#3048b8]" style={{ height: `${(v / maxDia) * 100}%`, minHeight: v > 0 ? 3 : 0 }} />
              </div>
            ))}
          </div>
          <div className="flex gap-[3px] text-[9px] text-gray-500 mt-1">
            {Array.from({ length: diasNoMes }, (_, i) => (
              <span key={i} className="flex-1 text-center min-w-0">
                <span className={(i + 1) % 5 === 0 || i === 0 ? "" : "hidden sm:inline"}>{i + 1}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="font-semibold mb-2">💳 Cartões</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {r.faturas.map((c) => (
            <div key={c.numero} className="rounded-2xl p-4 text-white shadow-lg relative overflow-hidden" style={{ background: c.cor }}>
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-xl">{c.banco || codigoCartao(c.numero)}</div>
                  <div className="text-xs opacity-80">{codigoCartao(c.numero)}{c.fechamento ? ` · fecha dia ${c.fechamento}` : ""}</div>
                  {c.fechamento && <div className="text-[11px] opacity-75">compras de {periodoFatura(ano, mes, c.fechamento)}</div>}
                </div>
                <div className="flex">
                  <span className="w-7 h-7 rounded-full bg-[#eb001b]" />
                  <span className="w-7 h-7 rounded-full bg-[#f79e1b] -ml-3 opacity-90" />
                </div>
              </div>
              <div className="mt-3 text-xs opacity-85">Fatura de {MESES[mes - 1].toLowerCase()}</div>
              <div className="text-2xl font-bold">{brl(c.fatura)}</div>
              {c.limite > 0 && (
                <>
                  <div className="mt-3 h-2 rounded-full bg-white/25 overflow-hidden">
                    <div className="h-full bg-white" style={{ width: `${c.usoPct}%` }} />
                  </div>
                  <div className="text-xs mt-1 opacity-85">{c.usoPct.toFixed(0)}% de {brl(c.limite)} usado</div>
                </>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="grid lg:grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold">🏷️ Gastos por categoria</h2>
            <Link href={`/orcamento?m=${chaveMes(ano, mes)}`} className="text-sm text-[#147a3d]">orçamento →</Link>
          </div>
          {r.porCategoria.length === 0 && <p className="text-sm text-gray-500 mt-2">Nenhum gasto neste mês.</p>}
          <ul className="mt-2 space-y-2">
            {r.porCategoria.map(([cat, v]) => {
              const lim = limites.get(cat);
              const pct = lim ? (v / lim) * 100 : (v / r.porCategoria[0][1]) * 100;
              const cor = !lim ? "#147a3d" : pct >= 100 ? "#dc2626" : pct >= 90 ? "#f59e0b" : "#16a34a";
              return (
                <li key={cat} className="text-sm">
                  <div className="flex justify-between">
                    <span>{cat}</span>
                    <span>{brl(v)}{lim ? <span className="text-gray-400"> / {brl(lim)}</span> : null}</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded"><div className="h-full rounded" style={{ width: `${Math.min(100, pct)}%`, background: cor }} /></div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="card p-4">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold">🧾 Últimos lançamentos</h2>
            <Link href={`/lancamentos?m=${chaveMes(ano, mes)}`} className="text-sm text-[#147a3d]">ver todos / lançar →</Link>
          </div>
          <ul className="mt-2 divide-y">
            {soLanc.slice(0, 8).map((l) => (
              <li key={l.id} className="py-2 flex justify-between text-sm">
                <span>{l.data.slice(8, 10)}/{l.data.slice(5, 7)} · {l.descricao}<span className="text-gray-400"> · {l.tipo}</span></span>
                <span className={l.tipo === "Renda" ? "text-green-700" : ""}>{l.tipo === "Renda" ? "+" : "-"}{brl(l.valor)}</span>
              </li>
            ))}
            {soLanc.length === 0 && <li className="py-2 text-sm text-gray-500">Nenhum lançamento neste mês.</li>}
          </ul>
        </div>
      </section>
    </div>
  );
}
