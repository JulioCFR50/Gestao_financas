import { depositarMeta, excluirMeta, salvarMeta } from "../acoes";
import { brl, lerMes, metas } from "@/lib/financas";

export const dynamic = "force-dynamic";

function mesesAte(prazo: string) {
  const hoje = lerMes(); // mês atual no horário de São Paulo
  const [a, m] = prazo.split("-").map(Number);
  return Math.max(0, (a - hoje.ano) * 12 + (m - hoje.mes));
}

export default async function Metas({ searchParams }: { searchParams: Promise<{ editar?: string; erro?: string }> }) {
  const sp = await searchParams;
  const lista = await metas();
  const ed = lista.find((m) => m.id === Number(sp.editar));
  const totalAlvo = lista.reduce((s, m) => s + m.valor_alvo, 0);
  const totalPoupado = lista.reduce((s, m) => s + m.poupado, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">🎯 Metas</h1>
        <p className="text-sm text-gray-600">
          O valor poupado de cada meta é a soma dos lançamentos de <b>Poupança</b> ligados a ela, feitos aqui
          ("Guardar") ou na tela de Lançamentos.
        </p>
      </div>
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <form action={salvarMeta} className="card p-4 grid sm:grid-cols-[2fr_1fr_1fr_auto_auto] gap-3 items-end" key={ed?.id ?? "nova"}>
        <input type="hidden" name="id" value={ed?.id ?? ""} />
        <div>
          <label className="rotulo">{ed ? "Editar meta" : "Nova meta"}</label>
          <input name="nome" defaultValue={ed?.nome} className="campo" required placeholder="Ex.: Viagem, Reserva de emergência" />
        </div>
        <div>
          <label className="rotulo">Valor da meta (R$)</label>
          <input name="valor_alvo" inputMode="decimal" defaultValue={ed ? ed.valor_alvo.toFixed(2).replace(".", ",") : ""} className="campo" required />
        </div>
        <div>
          <label className="rotulo">Prazo (opcional)</label>
          <input name="prazo" type="date" defaultValue={ed?.prazo ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo">Cor</label>
          <input name="cor" type="color" defaultValue={ed?.cor ?? "#147a3d"} className="h-10 w-14 rounded" />
        </div>
        <div className="flex gap-2">
          <button className="btn">{ed ? "Salvar" : "Criar"}</button>
          {ed && <a href="/metas" className="btn-sec">Cancelar</a>}
        </div>
      </form>

      {lista.length > 0 && (
        <div className="card p-4 text-sm">
          Total poupado em metas: <b>{brl(totalPoupado)}</b> de {brl(totalAlvo)}
          {totalAlvo > 0 && ` (${((totalPoupado / totalAlvo) * 100).toFixed(0)}%)`}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-3">
        {lista.map((m) => {
          const pct = m.valor_alvo > 0 ? Math.min(100, (m.poupado / m.valor_alvo) * 100) : 0;
          const falta = Math.max(0, m.valor_alvo - m.poupado);
          const meses = m.prazo ? mesesAte(m.prazo) : 0;
          return (
            <div key={m.id} className="card p-4 space-y-3 border-t-8" style={{ borderColor: m.cor }}>
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="font-semibold text-lg">{m.nome}</h2>
                  {m.prazo && <div className="text-xs text-gray-500">prazo {m.prazo.split("-").reverse().join("/")}</div>}
                </div>
                <div className="flex gap-2 text-sm">
                  <a href={`/metas?editar=${m.id}`} title="Editar">✏️</a>
                  <form action={excluirMeta}><input type="hidden" name="id" value={m.id} />
                    <button title="Excluir meta (os lançamentos continuam)">🗑️</button></form>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-sm"><span>{brl(m.poupado)}</span><span className="text-gray-500">de {brl(m.valor_alvo)}</span></div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden mt-1">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: m.cor }} />
                </div>
                <div className="text-xs text-gray-600 mt-1">
                  {pct >= 100 ? "🎉 Meta atingida!" : `${pct.toFixed(0)}% · faltam ${brl(falta)}`}
                  {pct < 100 && meses > 0 && ` · ${brl(falta / meses)}/mês até o prazo`}
                </div>
              </div>
              <form action={depositarMeta} className="flex gap-2">
                <input type="hidden" name="id" value={m.id} />
                <input name="valor" inputMode="decimal" className="campo" placeholder="Valor a guardar" required />
                <button className="btn whitespace-nowrap">Guardar</button>
              </form>
            </div>
          );
        })}
      </div>
      {lista.length === 0 && <p className="text-sm text-gray-500">Nenhuma meta ainda. Crie a primeira acima.</p>}
    </div>
  );
}
