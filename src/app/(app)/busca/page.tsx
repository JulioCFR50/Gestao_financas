import Link from "next/link";
import { excluirLancamento, excluirParcelado } from "../acoes";
import {
  brl, buscar, cartoes, categorias, codigoCartao, FORMAS_FIXAS, lerMes, nomeCartao, TIPOS, type Filtros,
} from "@/lib/financas";

export const dynamic = "force-dynamic";

const dataBr = (d: string) => d.split("-").reverse().join("/");

export default async function Busca({ searchParams }: { searchParams: Promise<Filtros & { ok?: string }> }) {
  const sp = await searchParams;
  const ano = lerMes().ano;
  // Sem nenhum filtro, mostra o ano atual inteiro
  const f: Filtros = {
    q: sp.q ?? "", tipo: sp.tipo ?? "", categoria: sp.categoria ?? "", forma: sp.forma ?? "",
    de: sp.de ?? `${ano}-01-01`, ate: sp.ate ?? `${ano}-12-31`,
  };
  const [{ lanc, parc }, cats, cards] = await Promise.all([buscar(f), categorias(), cartoes()]);
  const formas = [...FORMAS_FIXAS.map((x) => ({ v: x, n: x })), ...cards.map((c) => ({ v: codigoCartao(c.numero), n: nomeCartao(c) }))];
  const nomeForma = Object.fromEntries(formas.map((x) => [x.v, x.n]));
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const voltar = `/busca?${qs}`;

  const porTipo = TIPOS.map((t) => [t, lanc.filter((l) => l.tipo === t).reduce((s, l) => s + l.valor, 0)] as const);
  const totalParc = parc.reduce((s, p) => s + p.valor_total, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">🔎 Buscar lançamentos</h1>
      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}

      <form className="card p-4 grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div className="lg:col-span-2">
          <label className="rotulo">Texto (descrição ou observação)</label>
          <input name="q" defaultValue={f.q} className="campo" placeholder="Ex.: Uber, mercado, farmácia" />
        </div>
        <div>
          <label className="rotulo">Tipo</label>
          <select name="tipo" defaultValue={f.tipo} className="campo">
            <option value="">Todos</option>{TIPOS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">Categoria</label>
          <select name="categoria" defaultValue={f.categoria} className="campo">
            <option value="">Todas</option>{cats.map((c) => <option key={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div className="lg:col-span-2">
          <label className="rotulo">Forma de pagamento / cartão</label>
          <select name="forma" defaultValue={f.forma} className="campo">
            <option value="">Todas</option>{formas.map((x) => <option key={x.v} value={x.v}>{x.n}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">De</label>
          <input name="de" type="date" defaultValue={f.de} className="campo" />
        </div>
        <div>
          <label className="rotulo">Até</label>
          <input name="ate" type="date" defaultValue={f.ate} className="campo" />
        </div>
        <div className="flex flex-wrap gap-2 lg:col-span-2">
          <button className="btn">Buscar</button>
          <Link href="/busca" className="btn-sec">Limpar</Link>
          <a href={`/api/exportar?${qs}`} className="btn-sec" title="Baixa um arquivo Excel com o resultado desta busca">📥 Excel</a>
        </div>
      </form>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
        {porTipo.map(([t, v]) => (
          <div key={t} className="card p-3">{t}<div className={`text-lg font-bold ${t === "Renda" ? "text-green-700" : ""}`}>{brl(v)}</div></div>
        ))}
        <div className="card p-3">Compras parceladas<div className="text-lg font-bold">{brl(totalParc)}</div></div>
      </section>

      <div className="card overflow-x-auto">
        <div className="p-3 pb-0 text-sm text-gray-600">{lanc.length} lançamento(s){lanc.length === 500 ? " (mostrando os 500 mais recentes)" : ""}</div>
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th><th className="p-3">Categoria</th>
              <th className="p-3">Forma</th><th className="p-3 text-right">Valor</th><th className="p-3"></th></tr>
          </thead>
          <tbody className="divide-y">
            {lanc.map((l) => (
              <tr key={l.id}>
                <td className="p-3 whitespace-nowrap">{dataBr(l.data)}</td>
                <td className="p-3">{l.descricao}{l.obs && <div className="text-xs text-gray-400">{l.obs}</div>}</td>
                <td className="p-3">{l.tipo}</td>
                <td className="p-3">{l.categoria}</td>
                <td className="p-3">{nomeForma[l.forma] ?? l.forma}</td>
                <td className={`p-3 text-right whitespace-nowrap ${l.tipo === "Renda" ? "text-green-700" : ""}`}>{brl(l.valor)}</td>
                <td className="p-3 whitespace-nowrap">
                  <Link href={`/lancamentos?editar=${l.id}&voltar=${encodeURIComponent(voltar)}`} className="mr-2" title="Editar">✏️</Link>
                  <form action={excluirLancamento} className="inline"><input type="hidden" name="id" value={l.id} />
                    <button className="text-red-600" title="Excluir">🗑️</button></form>
                </td>
              </tr>
            ))}
            {lanc.length === 0 && <tr><td colSpan={7} className="p-3 text-gray-500">Nada encontrado com esses filtros.</td></tr>}
          </tbody>
        </table>
      </div>

      {parc.length > 0 && (
        <div className="card overflow-x-auto">
          <h2 className="font-semibold p-3 pb-0">💳 Compras parceladas encontradas</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr><th className="p-3">Compra em</th><th className="p-3">Descrição</th><th className="p-3">Cartão</th>
                <th className="p-3">Parcelas</th><th className="p-3 text-right">Total</th><th className="p-3"></th></tr>
            </thead>
            <tbody className="divide-y">
              {parc.map((p) => (
                <tr key={p.id}>
                  <td className="p-3 whitespace-nowrap">{dataBr(p.data)}</td>
                  <td className="p-3">{p.descricao}</td>
                  <td className="p-3">{nomeForma[codigoCartao(p.cartao)]}</td>
                  <td className="p-3">{p.parcelas}x de {brl(p.valor_total / p.parcelas)}</td>
                  <td className="p-3 text-right whitespace-nowrap">{brl(p.valor_total)}</td>
                  <td className="p-3 whitespace-nowrap">
                    <Link href={`/lancamentos?editarParc=${p.id}&voltar=${encodeURIComponent(voltar)}`} className="mr-2" title="Editar">✏️</Link>
                    <form action={excluirParcelado} className="inline"><input type="hidden" name="id" value={p.id} />
                      <button className="text-red-600" title="Excluir a compra inteira">🗑️</button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
