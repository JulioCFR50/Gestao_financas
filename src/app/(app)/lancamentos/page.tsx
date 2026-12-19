import Link from "next/link";
import FormLancamento, { type Inicial } from "./FormLancamento";
import FormaPag from "@/components/FormaPag";
import Dica from "@/components/Dica";
import { contrachequesDe } from "@/lib/documentos";
import { pessoasConhecidas, vencimentoDaFatura } from "@/lib/cobrancas";
import { ajustarSaldo, alternarFixoPago, alternarPago, excluirLancamento, excluirParcelado } from "../acoes";
import {
  brl, categorias, chaveMes, codigoCartao, dadosDoMes, ehGasto, lerMes, MESES, mesVizinho, metas,
  lancamentoPorId, nomeCartao, opcoesForma, parceladoPorId, saldosContas, saldoContaEm, idxFatura, type Lancamento,
} from "@/lib/financas";

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/** 16/12/2026 + dia da semana */
function DataBr({ d }: { d: string }) {
  const sem = SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()];
  return <span className="whitespace-nowrap">{d.slice(8, 10)}/{d.slice(5, 7)}/{d.slice(0, 4)}<span className="block text-xs text-gray-400">{sem}</span></span>;
}
import { hojeSP } from "@/lib/datas";

export const dynamic = "force-dynamic";

export default async function Lancamentos({ searchParams }: {
  searchParams: Promise<{ m?: string; ok?: string; erro?: string; editar?: string; editarParc?: string; voltar?: string; onde?: string }>;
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
  const mesAnt = mesVizinho(ano, mes, -1);
  const [{ cards, lanc, parc, fixosMes }, cats, listaMetas, ccs, saldos, pessoas] = await Promise.all([
    dadosDoMes(ano, mes), categorias(), metas(), contrachequesDe([mesAnt, chaveMes(ano, mes)]), saldosContas(), pessoasConhecidas(),
  ]);
  const saldoDe = (chave: string) => saldos.find((s) => s.conta === chave);
  // 📎 contracheque ligado ao fixo: adiantamento = competência deste mês; salário = competência do mês anterior
  const docDoFixo = (desc: string, tipo: string) => {
    if (tipo !== "Renda") return null;
    const d = desc.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    const comp = /ADIANT|VALE/.test(d) ? chaveMes(ano, mes) : /SALARIO|PAGAMENTO/.test(d) ? mesAnt : null;
    return comp ? ccs.find((c) => c.competencia === comp) ?? null : null;
  };
  const atual = lerMes();
  const hoje = ano === atual.ano && mes === atual.mes
    ? hojeSP()
    : `${ano}-${String(mes).padStart(2, "0")}-01`;
  const formas = opcoesForma(cards);
  // quando o dinheiro sai de verdade: Pix/débito na hora; cartão no vencimento da fatura em que a compra caiu
  const pagoEm = (l: Pick<Lancamento, "data" | "forma" | "fatura">) => {
    const c = /^Cartão \d{2}$/.test(l.forma) ? cards.find((x) => x.numero === Number(l.forma.slice(7))) : undefined;
    if (!c) return null;
    const idx = l.fatura ? Number(l.fatura.slice(0, 4)) * 12 + Number(l.fatura.slice(5, 7)) - 1 : idxFatura(l.data, c.fechamento);
    return vencimentoDaFatura(c, idx);
  };
  const vencParcela = (cartao: number) => { const c = cards.find((x) => x.numero === cartao); return c ? vencimentoDaFatura(c, ano * 12 + mes - 1) : null; };
  // quanto saiu de cada lugar neste mês (cartões pela data da compra + parcelas do mês)
  const saiu = (f: (forma: string) => boolean) => [...lanc, ...fixosMes]
    .filter((l) => l.tipo !== "Renda" && f(l.forma)).reduce((t, l) => t + l.valor, 0);
  const deCartao = saiu((x) => /^Cartão/.test(x)) + parc.reduce((t, p) => t + p.valor_parcela, 0);
  const resumoOnde = [
    { chave: "cartoes", icone: "💳", nome: "Cartões de crédito", valor: deCartao, cor: "#374151" },
    { chave: "bradesco", icone: "🏦", nome: "Conta Bradesco (Pix/Débito)", valor: saiu((x) => x === "Pix" || x === "Débito"), cor: "#cc092f" },
    { chave: "flash", icone: "🍽️", nome: "Flash (vale-alimentação)", valor: saiu((x) => x === "Vale-alimentação"), cor: "#ea580c" },
    { chave: "dinheiro", icone: "💵", nome: "Dinheiro", valor: saiu((x) => x === "Dinheiro"), cor: "#15803d" },
  ];

  // ---- filtro "Onde": todos, um grupo (cartões, Bradesco, Flash, dinheiro) ou um cartão específico
  const codigos = cards.map((c) => codigoCartao(c.numero));
  const onde = sp.onde && (["cartoes", "bradesco", "flash", "dinheiro"].includes(sp.onde) || codigos.includes(sp.onde)) ? sp.onde : "";
  const bate = (forma: string) => !onde
    || (onde === "cartoes" && /^Cartão/.test(forma))
    || (onde === "bradesco" && (forma === "Pix" || forma === "Débito"))
    || (onde === "flash" && forma === "Vale-alimentação")
    || (onde === "dinheiro" && forma === "Dinheiro")
    || forma === onde;
  const lancF = lanc.filter((l) => bate(l.forma));
  const fixosF = fixosMes.filter((f) => bate(f.forma));
  const parcF = parc.filter((p) => bate(codigoCartao(p.cartao)));
  const mostraParcelas = !onde || onde === "cartoes" || codigos.includes(onde);
  const link = (o: string, extra = "") => `/lancamentos?m=${chaveMes(ano, mes)}${o ? `&onde=${encodeURIComponent(o)}` : ""}${extra}`;
  const filtros = [
    { v: "", n: "Todos", cor: "#6b7280" },
    ...resumoOnde.map((x) => ({ v: x.chave, n: `${x.icone} ${x.chave === "cartoes" ? "Todos os cartões" : x.chave === "bradesco" ? "Bradesco" : x.chave === "flash" ? "Flash" : "Dinheiro"}`, cor: x.cor })),
    ...cards.filter((c) => c.banco).map((c) => ({ v: codigoCartao(c.numero), n: `💳 ${c.banco}`, cor: c.cor || "#374151" })),
  ];
  const nomeFiltro = filtros.find((x) => x.v === onde)?.n ?? "";
  // conta com saldo (Bradesco/Flash): saldo no começo do mês e no fim (ou hoje, no mês atual)
  let saldoFiltro: { ini: number; fim: number; dataIni: string; dataFim: string; agora: boolean } | null = null;
  if (onde === "bradesco" || onde === "flash" || onde === "dinheiro") {
    const primeiro = `${chaveMes(ano, mes)}-01`;
    const vespera = new Date(Date.parse(primeiro + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
    const ultimo = `${chaveMes(ano, mes)}-${String(new Date(ano, mes, 0).getDate()).padStart(2, "0")}`;
    const hj = hojeSP();
    if (primeiro <= hj) {
      const dataFim = ultimo < hj ? ultimo : hj;
      const [ini, fim] = await Promise.all([saldoContaEm(onde, vespera), saldoContaEm(onde, dataFim)]);
      if (ini != null && fim != null) saldoFiltro = { ini, fim, dataIni: primeiro, dataFim, agora: dataFim === hj };
    }
  }
  const totalSaidas = [...lancF, ...fixosF].filter((l) => ehGasto(l.tipo)).reduce((t, l) => t + l.valor, 0)
    + (mostraParcelas ? parcF.reduce((t, p) => t + p.valor_parcela, 0) : 0);
  const totalEntradas = [...lancF, ...fixosF].filter((l) => l.tipo === "Renda").reduce((t, l) => t + l.valor, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/lancamentos?m=${mesVizinho(ano, mes, -1)}${onde ? `&onde=${encodeURIComponent(onde)}` : ""}`} className="btn-sec">◀</Link>
        <h1 className="text-2xl font-bold flex-1 text-center">Lançamentos · {MESES[mes - 1]} {ano}</h1>
        <Link href={`/lancamentos?m=${mesVizinho(ano, mes, 1)}${onde ? `&onde=${encodeURIComponent(onde)}` : ""}`} className="btn-sec">▶</Link>
      </div>

      <section className="card p-3">
        <div className="text-xs text-gray-500 mb-2 flex items-center gap-1.5">De onde saiu o dinheiro neste mês
          <Dica>A coluna <b>Onde</b> de cada lançamento mostra de onde saiu (ou entrou) o dinheiro: <b>💳 nome do cartão</b> = cartão de crédito (entra na fatura); <b>🏦 Bradesco</b> = conta corrente, por Pix ou débito; <b>🍽️ Flash</b> = vale-alimentação da empresa; <b>💵 Dinheiro</b> = em espécie. Você escolhe isso no campo “Forma / onde” ao lançar.</Dica></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {resumoOnde.map((r) => (
            <Link key={r.nome} href={link(onde === r.chave ? "" : r.chave) + "#lista"} title="Mostrar só estes lançamentos"
              className={`rounded-xl border p-2.5 hover:bg-gray-50 ${onde === r.chave ? "ring-2 ring-offset-1" : ""}`}
              style={{ borderLeft: `4px solid ${r.cor}`, ...(onde === r.chave ? { ["--tw-ring-color" as string]: r.cor } : {}) }}>
              <div className="text-xs text-gray-500">{r.icone} {r.nome}</div>
              <div className="font-semibold">{brl(r.valor)} <span className="text-xs font-normal text-gray-400">saiu no mês</span></div>
              {(() => { const s = saldoDe(r.chave); return s?.atual != null
                ? <div className="text-xs mt-0.5" title={`Saldo do extrato em ${s.base!.data.split("-").reverse().join("/")}: ${brl(s.base!.saldo)}${s.depois ? ` · lançado depois: ${brl(s.depois)}` : ""}`}>
                    💰 saldo <b className={s.atual < 0 ? "text-red-700" : "text-green-700"}>{brl(s.atual)}</b></div>
                : s && !s.base ? <div className="text-xs mt-0.5 text-gray-400">💰 informe o saldo em “ajustar” ↓</div>
                : null; })()}
            </Link>
          ))}
        </div>
        <details className="mt-2 text-xs text-gray-600">
          <summary className="cursor-pointer select-none">💰 Saldo das contas: como funciona / ajustar</summary>
          <div className="mt-2 space-y-2">
            <p>“Saiu no mês” é só o que foi gasto neste mês. O <b>saldo</b> é o dinheiro que está na conta agora: o saldo do último extrato importado (Bradesco ou Flash) + o que você lançou nessa conta depois daquela data. Importe o extrato de vez em quando para ele ficar exato.</p>
            <p><b>💵 Dinheiro:</b> conte quanto tem na carteira e informe abaixo uma vez. Daí em diante o site soma o que entra em dinheiro, tira o que você gasta (forma “Dinheiro”) e soma os <b>saques</b> do Bradesco. Se o valor se perder, é só contar de novo e ajustar.</p>
            <ul className="list-disc pl-5">
              {saldos.map((s) => <li key={s.conta}>{s.icone} {s.nome}: {s.base
                ? <>extrato/ajuste de {s.base.data.split("-").reverse().join("/")} = {brl(s.base.saldo)}{s.depois ? <> · depois disso: {brl(s.depois)}</> : null} → <b>{brl(s.atual ?? 0)}</b></>
                : <>sem saldo ainda (importe um extrato ou ajuste abaixo)</>}</li>)}
            </ul>
            <form action={ajustarSaldo} className="flex flex-wrap gap-2 items-end">
              <input type="hidden" name="voltar" value={link(onde)} />
              <select name="conta" className="campo !w-auto" defaultValue={onde === "dinheiro" || onde === "bradesco" ? onde : "flash"}><option value="flash">🍽️ Flash</option><option value="bradesco">🏦 Bradesco</option><option value="dinheiro">💵 Dinheiro (na carteira)</option></select>
              <input name="saldo" inputMode="decimal" placeholder="Saldo agora, ex.: 156,07" className="campo !w-48" required />
              <input name="data" type="date" defaultValue={hojeSP()} className="campo !w-auto" />
              <button className="btn-sec">Ajustar saldo</button>
            </form>
          </div>
        </details>
      </section>

      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <FormLancamento key={inicial ? `${inicial.modo}-${inicial.id}` : "novo"} inicial={inicial}
        voltar={sp.voltar} cancelarHref={sp.voltar || link(onde)}
        hoje={hoje} categorias={cats.map((c) => c.nome)} formas={formas} pessoas={pessoas}
        cartoes={cards.map((c) => ({ valor: codigoCartao(c.numero), nome: nomeCartao(c) }))}
        metas={listaMetas.map((m) => ({ id: m.id, nome: m.nome }))} />

      <section id="lista" className="card p-3 scroll-mt-4">
        <div className="text-xs text-gray-500 mb-2">🔎 Filtrar por onde</div>
        <div className="flex flex-wrap gap-2">
          {filtros.map((x) => (
            <Link key={x.v || "todos"} href={link(x.v) + "#lista"}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border ${onde === x.v ? "text-white border-transparent" : "bg-white hover:bg-gray-50"}`}
              style={onde === x.v ? { background: x.cor } : undefined}>
              {x.v && onde !== x.v && <span className="w-2.5 h-2.5 rounded-full" style={{ background: x.cor }} />}{x.n}
            </Link>
          ))}
        </div>
        {onde && (
          <p className="mt-2 text-sm">
            Mostrando só <b>{nomeFiltro}</b>: {lancF.length + fixosF.length + (mostraParcelas ? parcF.length : 0)} item(ns) ·
            saídas <b className="text-red-700">{brl(totalSaidas)}</b>{totalEntradas > 0 && <> · entradas <b className="text-green-700">{brl(totalEntradas)}</b></>}
            {" "}<Link href={link("") + "#lista"} className="underline text-gray-500">limpar filtro</Link>
          </p>
        )}
        {onde === "dinheiro" && !saldoFiltro && (
          <p className="mt-2 text-sm text-gray-600">💵 Para ver o saldo em dinheiro, conte quanto tem na carteira e informe em “💰 Saldo das contas: como funciona / ajustar” (acima), escolhendo 💵 Dinheiro.</p>
        )}
        {saldoFiltro && (
          <div className="mt-2 rounded-lg bg-gray-50 border p-3 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>💰 Saldo no início do mês ({saldoFiltro.dataIni.split("-").reverse().join("/").slice(0, 5)}): <b>{brl(saldoFiltro.ini)}</b></span>
            <span className="text-gray-400">→</span>
            {(() => { const v = Math.round((saldoFiltro.fim - saldoFiltro.ini) * 100) / 100; return (
              <span className={v >= 0 ? "text-green-700" : "text-red-700"} title="Entradas menos saídas já feitas no mês (o que está marcado como pago/recebido)">{v >= 0 ? "+" : "−"} {brl(Math.abs(v))} no mês</span>); })()}
            <span className="text-gray-400">→</span>
            <span>{saldoFiltro.agora ? "Saldo agora" : `Saldo no fim do mês (${saldoFiltro.dataFim.split("-").reverse().join("/").slice(0, 5)})`}: <b>{brl(saldoFiltro.fim)}</b></span>
            {lancF.some((l) => l.competencia === chaveMes(ano, mes) && l.data < `${chaveMes(ano, mes)}-01`) && (
              <span className="basis-full text-xs text-blue-800">O saldo do dia 1º já inclui {lancF.filter((l) => l.competencia === chaveMes(ano, mes) && l.data < `${chaveMes(ano, mes)}-01`).map((l) => `${brl(l.valor)} que caiu em ${l.data.slice(8, 10)}/${l.data.slice(5, 7)}`).join(" e ")} — é o crédito deste mês, por isso conta nas entradas de agora.</span>
            )}
            <Dica>O saldo vem do último extrato importado. O começo do mês é esse saldo menos o que entrou e saiu depois. Dinheiro que entrou no fim do mês passado (ex.: crédito do Flash em 27/11) já está no saldo do início do mês, por isso não aparece nas entradas deste mês.</Dica>
          </div>
        )}
      </section>

      {fixosF.length > 0 && (
        <div className="card overflow-x-auto">
          <div className="flex justify-between items-center p-3 pb-0">
            <h2 className="font-semibold">🔁 Fixos deste mês</h2>
            <Link href="/fixos" className="text-sm text-[#147a3d]">editar fixos →</Link>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th>
                <th className="p-3">Onde</th><th className="p-3 text-right">Valor</th><th className="p-3">Pago</th></tr>
            </thead>
            <tbody className="divide-y">
              {fixosF.map((f) => (
                <tr key={f.id}>
                  <td className="p-3"><DataBr d={f.data} /></td>
                  <td className="p-3">{f.descricao}{(() => { const d = docDoFixo(f.descricao, f.tipo); return d
                    ? <a href={`/api/documentos/${d.id}`} target="_blank" title={`Contracheque ${d.competencia.split("-").reverse().join("/")}`} className="ml-2 text-xs text-[#147a3d] underline whitespace-nowrap">📎 contracheque</a> : null; })()}
                    {f.obs && <div className="text-xs text-gray-400">{f.obs}</div>}</td>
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
              <th className="p-3" title="Data da compra (cartão) ou do Pix/débito">Data da compra / Pix</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th>
              <th className="p-3">Categoria</th><th className="p-3">Onde</th>
              <th className="p-3" title="Quando o dinheiro sai: Pix e débito na hora; cartão no vencimento da fatura">Pagamento</th><th className="p-3 text-right">Valor</th>
              <th className="p-3">Pago</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {lancF.map((l) => (
              <tr key={l.id} className={ehGasto(l.tipo) || l.tipo === "Renda" ? "" : "text-gray-400"}
                title={l.tipo === "Transferência" ? "Transferência: não conta como gasto (ex.: pagamento da fatura do cartão — as compras já contam no cartão)" : undefined}>
                <td className="p-3"><DataBr d={l.data} /></td>
                <td className="p-3">{l.descricao}{l.terceiro && <a href="/cobrancas" className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 whitespace-nowrap" title="Compra para outra pessoa">🤝 {l.terceiro}</a>}{l.competencia && !l.data.startsWith(l.competencia) && <div className="text-xs text-blue-700">📅 caiu em {l.data.slice(8, 10)}/{l.data.slice(5, 7)}, conta nas entradas de {MESES[Number(l.competencia.slice(5, 7)) - 1].toLowerCase()}</div>}{l.obs && <div className="text-xs text-gray-400">{l.obs}</div>}</td>
                <td className="p-3">{l.tipo === "Transferência" ? "🔁 Transferência" : l.tipo}</td>
                <td className="p-3">{l.categoria}</td>
                <td className="p-3"><FormaPag forma={l.forma} cards={cards} /></td>
                <td className="p-3 whitespace-nowrap">{(() => { const v = pagoEm(l); return v
                  ? <span title="Vencimento da fatura em que essa compra caiu">{v.split("-").reverse().join("/")}<span className="block text-xs text-gray-400">vence a fatura</span></span>
                  : <span>{l.data.split("-").reverse().join("/")}<span className="block text-xs text-gray-400">{l.tipo === "Renda" ? "entrou" : l.forma === "Dinheiro" ? "em dinheiro" : "saiu da conta"}</span></span>; })()}</td>
                <td className={`p-3 text-right whitespace-nowrap ${l.tipo === "Renda" ? "text-green-700" : ""}`}>{brl(l.valor)}</td>
                <td className="p-3">
                  <form action={alternarPago}><input type="hidden" name="id" value={l.id} />
                    <button title="Marcar/desmarcar">{l.pago ? "✅" : "⬜"}</button></form>
                </td>
                <td className="p-3 whitespace-nowrap">
                  <Link href={link(onde, `&editar=${l.id}`)} className="mr-2" title="Editar">✏️</Link>
                  <form action={excluirLancamento} className="inline"><input type="hidden" name="id" value={l.id} />
                    <button className="text-red-600" title="Excluir">🗑️</button></form>
                </td>
              </tr>
            ))}
            {lancF.length === 0 && <tr><td colSpan={9} className="p-3 text-gray-500">{onde ? `Nenhum lançamento em ${nomeFiltro} neste mês.` : "Nenhum lançamento neste mês."}</td></tr>}
          </tbody>
        </table>
      </div>

      {mostraParcelas && <div className="card overflow-x-auto">
        <h2 className="font-semibold p-3 pb-0">💳 Parcelas deste mês</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr><th className="p-3">Data da compra</th><th className="p-3">Compra</th><th className="p-3">Onde</th><th className="p-3">Parcela</th>
              <th className="p-3">Pagamento</th>
              <th className="p-3 text-right">Valor parcela</th><th className="p-3 text-right">Total</th><th className="p-3"></th></tr>
          </thead>
          <tbody className="divide-y">
            {parcF.map((p) => (
              <tr key={p.id}>
                <td className="p-3"><DataBr d={p.data} /></td>
                <td className="p-3">{p.descricao}{p.terceiro && <a href="/cobrancas" className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 whitespace-nowrap" title="Compra para outra pessoa">🤝 {p.terceiro}</a>}</td>
                <td className="p-3"><FormaPag forma={codigoCartao(p.cartao)} cards={cards} /></td>
                <td className="p-3">{p.atual}/{p.parcelas}</td>
                <td className="p-3 whitespace-nowrap">{(() => { const v = vencParcela(p.cartao); return v ? <span>{v.split("-").reverse().join("/")}<span className="block text-xs text-gray-400">vence a fatura</span></span> : null; })()}</td>
                <td className="p-3 text-right">{brl(p.valor_parcela)}</td>
                <td className="p-3 text-right">{brl(p.valor_total)}</td>
                <td className="p-3 whitespace-nowrap">
                  <Link href={link(onde, `&editarParc=${p.id}`)} className="mr-2" title="Editar a compra">✏️</Link>
                  <form action={excluirParcelado} className="inline"><input type="hidden" name="id" value={p.id} />
                    <button className="text-red-600" title="Excluir a compra inteira (todas as parcelas)">🗑️</button></form>
                </td>
              </tr>
            ))}
            {parcF.length === 0 && <tr><td colSpan={8} className="p-3 text-gray-500">Nenhuma parcela neste mês.</td></tr>}
          </tbody>
        </table>
      </div>}
    </div>
  );
}
