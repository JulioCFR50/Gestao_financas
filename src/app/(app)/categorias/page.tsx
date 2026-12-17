import { adicionarCategoria, excluirCategoria } from "../acoes";
import { categorias } from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Categorias() {
  const cats = await categorias();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">🏷️ Categorias</h1>

      <form action={adicionarCategoria} className="card p-4 grid sm:grid-cols-[1fr_2fr_auto] gap-3 items-end">
        <div>
          <label className="rotulo">Nome (pode usar emoji)</label>
          <input name="nome" className="campo" required placeholder="Ex.: 🏋️ Academia" />
        </div>
        <div>
          <label className="rotulo">Descrição</label>
          <input name="descricao" className="campo" />
        </div>
        <button className="btn">Adicionar</button>
      </form>

      <div className="card divide-y">
        {cats.map((c) => (
          <div key={c.id} className="p-3 flex items-center gap-3">
            <div className="flex-1">
              <div className="font-medium">{c.nome}</div>
              {c.descricao && <div className="text-xs text-gray-500">{c.descricao}</div>}
            </div>
            <form action={excluirCategoria}>
              <input type="hidden" name="id" value={c.id} />
              <button className="text-red-600 text-sm" title="Excluir categoria">🗑️</button>
            </form>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-500">Excluir uma categoria não apaga os lançamentos que já a usam.</p>
    </div>
  );
}
