import Link from "next/link";
import FormLancamento, { type Inicial } from "./FormLancamento";
import FormaPag from "@/components/FormaPag";
import Dica from "@/components/Dica";
import { alternarFixoPago, alternarPago, excluirLancamento, excluirParcelado } from "../acoes";
import {
  brl, categorias, chaveMes, codigoCartao, dadosDoMes, lerMes, MESES, mesVizinho, metas,
  lancamentoPorId, nomeCartao, opcoesForma, parceladoPorId,
} from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Lancamentos({ searchParams }: {
  searchParams: Promise<{ m?: string; ok?: string; erro?: string; editar?: string; editarParc?: string; voltar?: string }>;
}) {
  const sp = await searchParams;
  // Item em edição (pode vir da própria lista ou da busca)
  let inicial: Inicial | undefined;
  if (Number(sp.editar) > 0) {
    const l = await lancamentoPorId(Number(sp.editar));
    if (l) inicial = { modo: "variavel", ...l, meta_id: l.meta_id ?? null };
  } else if (Number(sp.editarParc) > 0) {
    const p = await parceladoPorId(Number(sp.editarParc));
    if (p) inicial = { modo: "parcelado", ...p, cartao: codigoCartao(p.cartao) };
  }
  if (inicial && !sp.m) sp.m = inicial.data.slice(0, 7);
  const { ano, mes } = lerMes(sp.m);
  const [{ cards, lanc, parc, fixosMes }, cats, listaMetas] = await Promise.all([
    dadosDoMes(ano, mes), categorias(), metas(),
  ]);
  const atual = lerMes();
  const hoje = ano === atual.ano && mes === atual.mes
    ? new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })
    : `${ano}-${String(mes).padStart(2, "0")}-01`;
  const formas = opcoesForma(cards);
  // quanto saiu de cada lugar neste mês (cartões pela data da compra + parcelas do mês)
  const saiu = (f: (forma: string) => boolean) => [...lanc, ...fixosMes]
    .filter((l) => l.tipo !== "Renda" && f(l.forma)).reduce((t, l) => t + l.valor, 0);
  const deCartao = saiu((x) => /^Cartão/.test(x)) + parc.reduce((t, p) => t + p.valor_parcela, 0);
  const resumoOnde = [
    { icone: "💳", nome: "Cartões de crédito", valor: deCartao, cor: "#374151" },
    { icone: "🏦", nome: "Conta Bradesco (Pix/Débito)", valor: saiu((x) => x === "Pix" || x === "Débito"), cor: "#cc092f" },
    { icone: "🍽️", nome: "Flash (vale-alimentação)", valor: saiu((x) => x === "Vale-alimentação"), cor: "#ea580c" },
    { icone: "💵", nome: "Dinheiro", valor: saiu((x) => x === "Dinheiro"), cor: "#15803d" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/lancamentos?m=${mesVizinho(ano, mes, -1)}`} className="btn-sec">◀</Link>
        <h1 className="text-2xl font-bold flex-1 text-center">Lançamentos · {MESES[mes - 1]} {ano}</h1>
        <Link href={`/lancamentos?m=${mesVizinho(ano, mes, 1)}`} className="btn-sec">▶</Link>
      </div>

      <section className="card p-3">
        <div className="text-xs text-gray-500 mb-2 flex items-center gap-1.5">De onde saiu o dinheiro neste mês
          <Dica>A coluna <b>Onde</b> de cada lançamento mostra de onde saiu (ou entrou) o dinheiro: <b>💳 nome do cartão</b> = cartão de crédito (entra na fatura); <b>🏦 Bradesco</b> = conta corrente, por Pix ou débito; <b>🍽️ Flash</b> = vale-alimentação da empresa; <b>💵 Dinheiro</b> = em espécie. Você escolhe isso no campo “Forma / onde” ao lançar.</Dica></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {resumoOnde.map((r) => (
            <div key={r.nome} className="rounded-xl border p-2.5" style={{ borderLeft: `4px solid ${r.cor}` }}>
              <div className="text-xs text-gray-500">{r.icone} {r.nome}</div>
              <div className="font-semibold">{brl(r.valor)}</div>
            </div>
          ))}
        </div>
      </section>

      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <FormLancamento key={inicial ? `${inicial.modo}-${inicial.id}` : "novo"} inicial={inicial}
        voltar={sp.voltar} cancelarHref={sp.voltar || `/lancamentos?m=${chaveMes(ano, mes)}`}
        hoje={hoje} categorias={cats.map((c) => c.nome)} formas={formas}
        cartoes={cards.map((c) => ({ valor: codigoCartao(c.numero), nome: nomeCartao(c) }))}
        metas={listaMetas.map((m) => ({ id: m.id, nome: m.nome }))} />

      {fixosMes.length > 0 && (
        <div className="card overflow-x-auto">
          <div className="flex justify-between items-center p-3 pb-0">
            <h2 className="font-semibold">🔁 Fixos deste mês</h2>
            <Link href="/fixos" className="text-sm text-[#147a3d]">editar fixos →</Link>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr><th className="p-3">Dia</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th>
                <th className="p-3">Onde</th><th className="p-3 text-right">Valor</th><th className="p-3">Pago</th></tr>
            </thead>
            <tbody className="divide-y">
              {fixosMes.map((f) => (
                <tr key={f.id}>
                  <td className="p-3">{f.data.slice(8, 10)}</td>
                  <td className="p-3">{f.descricao}</td>
                  <td className="p-3">{f.tipo}</td>
                  <td className="p-3"><FormaPag forma={f.forma} cards={cards} /></td>
                  <td className={`p-3 text-right whitespace-nowrap ${f.tipo === "Renda" ? "text-green-700" : ""}`}>{brl(f.valor)}</td>
                  <td className="p-3">
                    <form action={alternarFixoPago}>
                      <input type="hidden" name="id" value={f.fixoId} />
                      <input type="hidden" name="mes" value={chaveMes(ano, mes)} />
                      <button title="Marcar/desmarcar neste mês">{f.pago ? "✅" : "⬜"}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr>
              <th className="p-3">Dia</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th>
              <th className="p-3">Categoria</th><th className="p-3">Onde</th><th className="p-3 text-right">Valor</th>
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
                <td className="p-3"><FormaPag forma={l.forma} cards={cards} /></td>
                <td className={`p-3 text-right whitespace-nowrap ${l.tipo === "Renda" ? "text-green-700" : ""}`}>{brl(l.valor)}</td>
                <td className="p-3">
                  <form action={alternarPago}><input type="hidden" name="id" value={l.id} />
                    <button title="Marcar/desmarcar">{l.pago ? "✅" : "⬜"}</button></form>
                </td>
                <td className="p-3 whitespace-nowrap">
                  <Link href={`/lancamentos?m=${chaveMes(ano, mes)}&editar=${l.id}`} className="mr-2" title="Editar">✏️</Link>
                  <form action={excluirLancamento} className="inline"><input type="hidden" name="id" value={l.id} />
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
            <tr><th className="p-3">Compra</th><th className="p-3">Onde</th><th className="p-3">Parcela</th>
              <th className="p-3 text-right">Valor parcela</th><th className="p-3 text-right">Total</th><th className="p-3"></th></tr>
          </thead>
          <tbody className="divide-y">
            {parc.map((p) => (
              <tr key={p.id}>
                <td className="p-3">{p.descricao}<div className="text-xs text-gray-400">compra em {p.data.split("-").reverse().join("/")}</div></td>
                <td className="p-3"><FormaPag forma={codigoCartao(p.cartao)} cards={cards} /></td>
                <td className="p-3">{p.atual}/{p.parcelas}</td>
                <td className="p-3 text-right">{brl(p.valor_parcela)}</td>
                <td className="p-3 text-right">{brl(p.valor_total)}</td>
                <td className="p-3 whitespace-nowrap">
                  <Link href={`/lancamentos?m=${chaveMes(ano, mes)}&editarParc=${p.id}`} className="mr-2" title="Editar a compra">✏️</Link>
                  <form action={excluirParcelado} className="inline"><input type="hidden" name="id" value={p.id} />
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
