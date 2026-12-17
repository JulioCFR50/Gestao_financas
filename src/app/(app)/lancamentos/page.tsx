import Link from "next/link";
import FormLancamento from "./FormLancamento";
import { alternarPago, excluirLancamento, excluirParcelado } from "../acoes";
import {
  brl, cartoes, categorias, codigoCartao, FORMAS_FIXAS, lancamentosDoMes, lerMes, MESES, mesVizinho,
  nomeCartao, parcelasDoMes,
} from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Lancamentos({ searchParams }: { searchParams: Promise<{ m?: string; ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const { ano, mes } = lerMes(sp.m);
  const [cards, cats, lanc, parc] = await Promise.all([
    cartoes(), categorias(), lancamentosDoMes(ano, mes), parcelasDoMes(ano, mes),
  ]);
  const atual = lerMes();
  const hoje = ano === atual.ano && mes === atual.mes
    ? new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })
    : `${ano}-${String(mes).padStart(2, "0")}-01`;
  const nomePorCodigo = Object.fromEntries(cards.map((c) => [codigoCartao(c.numero), nomeCartao(c)]));
  const formas = [...FORMAS_FIXAS.map((f) => ({ valor: f, nome: f })),
    ...cards.map((c) => ({ valor: codigoCartao(c.numero), nome: nomeCartao(c) }))];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/lancamentos?m=${mesVizinho(ano, mes, -1)}`} className="btn-sec">◀</Link>
        <h1 className="text-2xl font-bold flex-1 text-center">Lançamentos · {MESES[mes - 1]} {ano}</h1>
        <Link href={`/lancamentos?m=${mesVizinho(ano, mes, 1)}`} className="btn-sec">▶</Link>
      </div>

      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <FormLancamento hoje={hoje} categorias={cats.map((c) => c.nome)} formas={formas}
        cartoes={cards.map((c) => ({ valor: codigoCartao(c.numero), nome: nomeCartao(c) }))} />

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr>
              <th className="p-3">Dia</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th>
              <th className="p-3">Categoria</th><th className="p-3">Forma</th><th className="p-3 text-right">Valor</th>
              <th className="p-3">Pago</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {lanc.map((l) => (
              <tr key={l.id}>
                <td className="p-3">{l.data.slice(8, 10)}</td>
                <td className="p-3">{l.descricao}{l.obs && <div className="text-xs text-gray-400">{l.obs}</div>}</td>
                <td className="p-3">{l.tipo}</td>
                <td className="p-3">{l.categoria}</td>
                <td className="p-3">{nomePorCodigo[l.forma] ?? l.forma}</td>
                <td className={`p-3 text-right whitespace-nowrap ${l.tipo === "Renda" ? "text-green-700" : ""}`}>{brl(l.valor)}</td>
                <td className="p-3">
                  <form action={alternarPago}><input type="hidden" name="id" value={l.id} />
                    <button title="Marcar/desmarcar">{l.pago ? "✅" : "⬜"}</button></form>
                </td>
                <td className="p-3">
                  <form action={excluirLancamento}><input type="hidden" name="id" value={l.id} />
                    <button className="text-red-600" title="Excluir">🗑️</button></form>
                </td>
              </tr>
            ))}
            {lanc.length === 0 && <tr><td colSpan={8} className="p-3 text-gray-500">Nenhum lançamento neste mês.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card overflow-x-auto">
        <h2 className="font-semibold p-3 pb-0">💳 Parcelas deste mês</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr><th className="p-3">Compra</th><th className="p-3">Cartão</th><th className="p-3">Parcela</th>
              <th className="p-3 text-right">Valor parcela</th><th className="p-3 text-right">Total</th><th className="p-3"></th></tr>
          </thead>
          <tbody className="divide-y">
            {parc.map((p) => (
              <tr key={p.id}>
                <td className="p-3">{p.descricao}<div className="text-xs text-gray-400">compra em {p.data.split("-").reverse().join("/")}</div></td>
                <td className="p-3">{nomePorCodigo[codigoCartao(p.cartao)]}</td>
                <td className="p-3">{p.atual}/{p.parcelas}</td>
                <td className="p-3 text-right">{brl(p.valor_parcela)}</td>
                <td className="p-3 text-right">{brl(p.valor_total)}</td>
                <td className="p-3">
                  <form action={excluirParcelado}><input type="hidden" name="id" value={p.id} />
                    <button className="text-red-600" title="Excluir a compra inteira (todas as parcelas)">🗑️</button></form>
                </td>
              </tr>
            ))}
            {parc.length === 0 && <tr><td colSpan={6} className="p-3 text-gray-500">Nenhuma parcela neste mês.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
