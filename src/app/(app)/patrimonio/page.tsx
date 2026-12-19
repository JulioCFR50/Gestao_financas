import { excluirPatrimonio, salvarPatrimonio } from "../acoes";
import { brl, GRUPOS_PATRIMONIO, patrimonio } from "@/lib/financas";
import { listarFinanciamentos } from "@/lib/financiamentos";

export const dynamic = "force-dynamic";

export default async function Patrimonio({ searchParams }: { searchParams: Promise<{ editar?: string }> }) {
  const sp = await searchParams;
  const [itens, fins] = await Promise.all([patrimonio(), listarFinanciamentos()]);
  const dividas = fins.filter((f) => f.restantes > 0);
  const totalDivida = dividas.reduce((s, f) => s + f.falta, 0);
  const ed = itens.find((i) => i.id === Number(sp.editar));
  const totalGrupo = (g: string) => itens.filter((i) => i.grupo === g).reduce((s, i) => s + i.valor, 0);
  const total = itens.reduce((s, i) => s + i.valor, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">💰 Patrimônio</h1>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl p-4 text-white bg-[#1f232b] col-span-2 lg:col-span-1">
          <div className="text-sm opacity-90">Patrimônio total</div>
          <div className="text-xl font-bold">{brl(total)}</div>
          {totalDivida > 0 && <div className="text-xs opacity-80 mt-1">menos dívidas: {brl(total - totalDivida)}</div>}
        </div>
        {Object.entries(GRUPOS_PATRIMONIO).map(([g, def]) => (
          <div key={g} className="card p-4">
            <div className="text-sm text-gray-600">{def.icone} {def.titulo}</div>
            <div className="text-lg font-bold">{brl(totalGrupo(g))}</div>
          </div>
        ))}
      </section>

      {dividas.length > 0 && (
        <section className="card p-4 space-y-2">
          <h2 className="font-semibold text-lg">🏍️ Dívidas (financiamentos)</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y">
              {dividas.map((f) => (
                <tr key={f.id}><td className="p-2">{f.descricao}<div className="text-xs text-gray-500">{f.restantes} parcela(s) de {brl(f.valor)}</div></td>
                  <td className="p-2 text-right text-red-700 whitespace-nowrap">-{brl(f.falta)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-gray-500">Soma das parcelas que faltam (sem desconto de juros por quitar antes). Detalhes em <a href="/financiamentos" className="underline">🏍️ Financiamentos</a>.</p>
        </section>
      )}

      {Object.entries(GRUPOS_PATRIMONIO).map(([g, def]) => {
        const lista = itens.filter((i) => i.grupo === g);
        const editando = ed && ed.grupo === g ? ed : undefined;
        return (
          <section key={g} className="card p-4 space-y-3">
            <h2 className="font-semibold text-lg">{def.icone} {def.titulo}</h2>

            {lista.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-gray-500 border-b">
                    <tr>
                      <th className="p-2">{def.descricao}</th>
                      {def.campos.map((c) => <th key={c.nome} className="p-2">{c.rotulo}</th>)}
                      <th className="p-2 text-right">{def.valor}</th><th className="p-2">Atualizado</th><th className="p-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {lista.map((i) => (
                      <tr key={i.id}>
                        <td className="p-2">{i.descricao}</td>
                        {def.campos.map((c) => (
                          <td key={c.nome} className="p-2">
                            {c.tipo === "numero" && i.dados[c.nome] ? brl(Number(i.dados[c.nome].replace(/\./g, "").replace(",", "."))) : i.dados[c.nome]}
                          </td>
                        ))}
                        <td className="p-2 text-right whitespace-nowrap">{brl(i.valor)}</td>
                        <td className="p-2 whitespace-nowrap">{i.atualizado_em.split("-").reverse().join("/")}</td>
                        <td className="p-2 whitespace-nowrap">
                          <a href={`/patrimonio?editar=${i.id}#${g}`} className="mr-2">✏️</a>
                          <form action={excluirPatrimonio} className="inline"><input type="hidden" name="id" value={i.id} />
                            <button className="text-red-600">🗑️</button></form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <form action={salvarPatrimonio} id={g} key={editando?.id ?? `novo-${g}`} className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2 items-end bg-gray-50 rounded-xl p-3">
              <input type="hidden" name="grupo" value={g} />
              <input type="hidden" name="id" value={editando?.id ?? ""} />
              <div className="lg:col-span-2">
                <label className="rotulo">{def.descricao}</label>
                <input name="descricao" defaultValue={editando?.descricao} className="campo" required />
              </div>
              {def.campos.map((c) => (
                <div key={c.nome}>
                  <label className="rotulo">{c.rotulo}</label>
                  {c.tipo === "sim_nao" ? (
                    <select name={`d_${c.nome}`} defaultValue={editando?.dados[c.nome] ?? "Sim"} className="campo">
                      <option>Sim</option><option>Não</option>
                    </select>
                  ) : (
                    <input name={`d_${c.nome}`} defaultValue={editando?.dados[c.nome]} className="campo"
                      inputMode={c.tipo === "numero" ? "decimal" : undefined} />
                  )}
                </div>
              ))}
              <div>
                <label className="rotulo">{def.valor} (R$)</label>
                <input name="valor" inputMode="decimal" defaultValue={editando ? editando.valor.toFixed(2).replace(".", ",") : ""} className="campo" required />
              </div>
              <div className="flex gap-2">
                <button className="btn">{editando ? "Salvar" : "Adicionar"}</button>
                {editando && <a href="/patrimonio" className="btn-sec">Cancelar</a>}
              </div>
            </form>
          </section>
        );
      })}
    </div>
  );
}
