import { adicionarCategoria, editarCategoria, excluirCategoria } from "../acoes";
import { categorias } from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Categorias({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const cats = await categorias();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">🏷️ Categorias</h1>
      {sp.ok && <p className="card p-3 text-green-700">✅ Categoria alterada. Os lançamentos, fixos e parcelas que usavam o nome antigo já mostram o novo.</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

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
      <p className="text-xs text-gray-500 -mt-2">Sem emoji no nome? O site coloca um sozinho (ex.: “Internet” vira “🌐 Internet”). Para escolher outro, edite no ✏️. No celular, o teclado tem os emojis; no computador, use Windows + . (ponto).</p>

      <div className="card divide-y">
        {cats.map((c) => (
          <details key={c.id} className="group">
            <summary className="p-3 flex items-center gap-3 cursor-pointer list-none">
              <div className="flex-1">
                <div className="font-medium">{c.nome}</div>
                {c.descricao && <div className="text-xs text-gray-500">{c.descricao}</div>}
              </div>
              <span className="text-sm" title="Editar nome, emoji ou descrição">✏️</span>
            </summary>
            <div className="px-3 pb-3 flex flex-wrap items-end gap-2">
              <form action={editarCategoria} className="flex flex-wrap items-end gap-2 flex-1">
                <input type="hidden" name="id" value={c.id} />
                <div><label className="rotulo">Nome</label><input name="nome" defaultValue={c.nome} className="campo !w-56" required /></div>
                <div className="flex-1 min-w-48"><label className="rotulo">Descrição</label><input name="descricao" defaultValue={c.descricao} className="campo" /></div>
                <button className="btn-sec">Salvar</button>
              </form>
              <form action={excluirCategoria}>
                <input type="hidden" name="id" value={c.id} />
                <button className="text-red-600 text-sm py-2" title="Excluir categoria">🗑️ Excluir</button>
              </form>
            </div>
          </details>
        ))}
      </div>
      <p className="text-xs text-gray-500">Mudar o nome atualiza todos os lançamentos que usam a categoria. Excluir uma categoria não apaga os lançamentos que já a usam.</p>
    </div>
  );
}
