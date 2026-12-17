import Link from "next/link";
import { salvarOrcamentos } from "../acoes";
import {
  brl, categorias, chaveMes, dadosDoMes, gastosPorCategoria, lerMes, MESES, mesVizinho, orcamentos,
} from "@/lib/financas";

export const dynamic = "force-dynamic";

function corBarra(pct: number) {
  return pct >= 100 ? "#dc2626" : pct >= 90 ? "#f59e0b" : "#16a34a";
}

export default async function Orcamento({ searchParams }: { searchParams: Promise<{ m?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { ano, mes } = lerMes(sp.m);
  const ant = lerMes(mesVizinho(ano, mes, -1));
  const [atual, anterior, cats, limites] = await Promise.all([
    dadosDoMes(ano, mes), dadosDoMes(ant.ano, ant.mes), categorias(), orcamentos(),
  ]);
  const gasto = gastosPorCategoria(atual.todos, atual.parc);
  const gastoAnt = gastosPorCategoria(anterior.todos, anterior.parc);

  // Categorias cadastradas + qualquer categoria que tenha gasto (ex.: "Sem categoria")
  const nomes = [...new Set([...cats.map((c) => c.nome), ...gasto.keys()])];
  const linhas = nomes.map((nome) => {
    const g = gasto.get(nome) ?? 0;
    const lim = limites.get(nome) ?? 0;
    const a = gastoAnt.get(nome) ?? 0;
    return { nome, g, lim, a, pct: lim > 0 ? (g / lim) * 100 : 0, varPct: a > 0 ? ((g - a) / a) * 100 : null };
  }).sort((x, y) => (y.lim > 0 ? 1 : 0) - (x.lim > 0 ? 1 : 0) || y.pct - x.pct || y.g - x.g);

  const totLim = linhas.reduce((s, l) => s + l.lim, 0);
  const totGastoComLim = linhas.filter((l) => l.lim > 0).reduce((s, l) => s + l.g, 0);
  const totGasto = linhas.reduce((s, l) => s + l.g, 0);
  const totAnt = linhas.reduce((s, l) => s + l.a, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/orcamento?m=${mesVizinho(ano, mes, -1)}`} className="btn-sec">◀</Link>
        <h1 className="text-2xl font-bold flex-1 text-center">📊 Orçamento · {MESES[mes - 1]} {ano}</h1>
        <Link href={`/orcamento?m=${mesVizinho(ano, mes, 1)}`} className="btn-sec">▶</Link>
      </div>
      <p className="text-sm text-gray-600">
        Defina quanto quer gastar por mês em cada categoria. O limite vale para todos os meses. Contam como gasto os
        lançamentos de <b>Necessidades</b> e <b>Desejos</b> (inclusive fixos) e as parcelas do cartão daquela categoria.
      </p>
      {sp.ok && <p className="card p-3 text-green-700">✅ Orçamento salvo.</p>}

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4">
          <div className="text-sm text-gray-600">Orçado (categorias com limite)</div>
          <div className="text-xl font-bold">{brl(totGastoComLim)} <span className="text-sm font-normal text-gray-500">de {brl(totLim)}</span></div>
          {totLim > 0 && (
            <div className="h-2 bg-gray-100 rounded-full mt-2 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, (totGastoComLim / totLim) * 100)}%`, background: corBarra((totGastoComLim / totLim) * 100) }} />
            </div>
          )}
        </div>
        <div className="card p-4">
          <div className="text-sm text-gray-600">Total gasto no mês</div>
          <div className="text-xl font-bold">{brl(totGasto)}</div>
        </div>
        <div className="card p-4">
          <div className="text-sm text-gray-600">Comparado a {MESES[ant.mes - 1].toLowerCase()}</div>
          <div className={`text-xl font-bold ${totGasto > totAnt ? "text-red-600" : "text-green-700"}`}>
            {totAnt > 0 ? `${totGasto >= totAnt ? "+" : ""}${(((totGasto - totAnt) / totAnt) * 100).toFixed(0)}%` : "—"}
          </div>
          <div className="text-xs text-gray-500">{brl(totAnt)} no mês anterior</div>
        </div>
      </section>

      <form action={salvarOrcamentos} className="card overflow-x-auto">
        <input type="hidden" name="m" value={chaveMes(ano, mes)} />
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr>
              <th className="p-3">Categoria</th>
              <th className="p-3 w-36">Limite mensal (R$)</th>
              <th className="p-3 text-right">Gasto</th>
              <th className="p-3 w-48">Uso</th>
              <th className="p-3 text-right">{MESES[ant.mes - 1].slice(0, 3)}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {linhas.map((l) => (
              <tr key={l.nome}>
                <td className="p-3">{l.nome}</td>
                <td className="p-3">
                  <input name={`lim::${l.nome}`} defaultValue={l.lim ? l.lim.toFixed(2).replace(".", ",") : ""}
                    inputMode="decimal" className="campo py-1.5" placeholder="sem limite" />
                </td>
                <td className="p-3 text-right whitespace-nowrap">{brl(l.g)}</td>
                <td className="p-3">
                  {l.lim > 0 ? (
                    <>
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, l.pct)}%`, background: corBarra(l.pct) }} />
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: corBarra(l.pct) }}>
                        {l.pct.toFixed(0)}%{l.g > l.lim ? ` · passou ${brl(l.g - l.lim)}` : ` · resta ${brl(l.lim - l.g)}`}
                      </div>
                    </>
                  ) : <span className="text-xs text-gray-400">—</span>}
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  {brl(l.a)}
                  {l.varPct !== null && l.g > 0 && (
                    <div className={`text-xs ${l.varPct > 0 ? "text-red-600" : "text-green-700"}`}>
                      {l.varPct > 0 ? "▲" : "▼"} {Math.abs(l.varPct).toFixed(0)}%
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="p-3 border-t"><button className="btn">Salvar limites</button></div>
      </form>
    </div>
  );
}
