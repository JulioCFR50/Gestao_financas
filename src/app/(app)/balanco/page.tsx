import Link from "next/link";
import { balancoDoAno, brl, codigoCartao, lerMes, MESES } from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Balanco({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const sp = await searchParams;
  const ano = Number(sp.ano) || lerMes().ano;
  const meses = await balancoDoAno(ano);
  const tot = (k: "entradas" | "saidas" | "investido" | "saldo" | "necessidades" | "desejos") => meses.reduce((s, m) => s + m[k], 0);
  const maior = Math.max(1, ...meses.map((m) => Math.max(m.entradas, m.saidas)));
  const cartoesAno = meses[0].faturas.map((c, i) => ({ ...c, total: meses.reduce((s, m) => s + m.faturas[i].fatura, 0) }));
  const totE = tot("entradas"), totS = tot("saidas");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/balanco?ano=${ano - 1}`} className="btn-sec">◀</Link>
        <h1 className="text-2xl font-bold flex-1 text-center">📅 Balanço anual {ano}</h1>
        <Link href={`/balanco?ano=${ano + 1}`} className="btn-sec">▶</Link>
      </div>
      <div className="flex justify-end">
        <a href={`/api/exportar?de=${ano}-01-01&ate=${ano}-12-31`} className="btn-sec text-sm">📥 Exportar {ano} para Excel</a>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[["Entradas no ano", totE, "#16794c"], ["Saídas no ano", totS, "#b4282e"],
          ["Investido no ano", tot("investido"), "#2f5f8a"], ["Saldo do ano", tot("saldo"), "#1f232b"]].map(([t, v, c]) => (
          <div key={t as string} className="rounded-2xl p-3 sm:p-4 text-white shadow min-w-0" style={{ background: c as string }}>
            <div className="text-sm opacity-90">{t}</div>
            <div className="text-lg sm:text-2xl font-bold font-mono truncate">{brl(v as number)}</div>
          </div>
        ))}
      </section>

      <div className="card p-4">
        <h2 className="font-semibold">Entradas × Saídas por mês</h2>
        <div className="flex gap-3 text-xs mt-1"><span>🟩 Entradas</span><span>🟥 Saídas</span></div>
        <div className="mt-3 flex items-end gap-1 sm:gap-2 h-48">
          {meses.map((m) => (
            <div key={m.mes} className="flex-1 flex items-end justify-center gap-[2px] h-full">
              <div className="w-1/2 bg-[#22a06b] rounded-t" style={{ height: `${(m.entradas / maior) * 100}%` }} title={`Entradas: ${brl(m.entradas)}`} />
              <div className="w-1/2 bg-[#e5484d] rounded-t" style={{ height: `${(m.saidas / maior) * 100}%` }} title={`Saídas: ${brl(m.saidas)}`} />
            </div>
          ))}
        </div>
        <div className="flex gap-1 sm:gap-2 text-[10px] sm:text-xs text-gray-500 mt-1">
          {meses.map((m) => <span key={m.mes} className="flex-1 text-center">{MESES[m.mes - 1].slice(0, 3)}</span>)}
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr><th className="p-3">Mês</th><th className="p-3 text-right">Entradas</th><th className="p-3 text-right">Necessidades</th>
              <th className="p-3 text-right">Desejos</th><th className="p-3 text-right">Parcelas</th><th className="p-3 text-right">Investido</th>
              <th className="p-3 text-right">Saldo</th><th className="p-3 text-right">% gasto</th></tr>
          </thead>
          <tbody className="divide-y">
            {meses.map((m) => (
              <tr key={m.mes}>
                <td className="p-3"><Link href={`/?m=${ano}-${String(m.mes).padStart(2, "0")}`} className="text-[#147a3d]">{MESES[m.mes - 1]}</Link></td>
                <td className="p-3 text-right">{brl(m.entradas)}</td>
                <td className="p-3 text-right">{brl(m.necessidades)}</td>
                <td className="p-3 text-right">{brl(m.desejos)}</td>
                <td className="p-3 text-right">{brl(m.totalParcelas)}</td>
                <td className="p-3 text-right">{brl(m.investido)}</td>
                <td className={`p-3 text-right font-medium ${m.saldo < 0 ? "text-red-600" : ""}`}>{brl(m.saldo)}</td>
                <td className="p-3 text-right">{m.entradas > 0 ? `${m.termometro.toFixed(0)}%` : "—"}</td>
              </tr>
            ))}
            <tr className="font-bold bg-gray-50">
              <td className="p-3">Total</td>
              <td className="p-3 text-right">{brl(totE)}</td>
              <td className="p-3 text-right">{brl(tot("necessidades"))}</td>
              <td className="p-3 text-right">{brl(tot("desejos"))}</td>
              <td className="p-3 text-right">{brl(meses.reduce((s, m) => s + m.totalParcelas, 0))}</td>
              <td className="p-3 text-right">{brl(tot("investido"))}</td>
              <td className="p-3 text-right">{brl(tot("saldo"))}</td>
              <td className="p-3 text-right">{totE > 0 ? `${((totS / totE) * 100).toFixed(0)}%` : "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="card p-4">
        <h2 className="font-semibold">💳 Total gasto nos cartões em {ano}: {brl(cartoesAno.reduce((s, c) => s + c.total, 0))}</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
          {cartoesAno.map((c) => (
            <div key={c.numero} className="rounded-xl p-3 text-white" style={{ background: c.cor }}>
              <div className="text-sm">{c.banco || codigoCartao(c.numero)}</div>
              <div className="text-lg font-bold">{brl(c.total)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
