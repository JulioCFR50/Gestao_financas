"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { analisarArquivo, confirmarImportacao, type EstadoImport } from "./acoes";
import type { LinhaImport } from "@/lib/importar";

type Props = {
  cartoes: { numero: number; nome: string }[];
  categorias: string[];
};

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (d: string) => d.split("-").reverse().join("/");
const TIPOS = ["Necessidades", "Desejos", "Renda", "Poupança", "Transferência"];

export default function ImportarCliente({ cartoes, categorias }: Props) {
  const [previa, analisar, lendo] = useActionState<EstadoImport, FormData>(analisarArquivo, {});
  const [resultado, confirmar, gravando] = useActionState<EstadoImport, FormData>(confirmarImportacao, {});
  const [linhas, setLinhas] = useState<LinhaImport[]>([]);

  useEffect(() => { setLinhas(previa.linhas ?? []); }, [previa]);

  const alterar = (n: number, campo: keyof LinhaImport, valor: unknown) =>
    setLinhas((ls) => ls.map((l) => (l.n === n ? { ...l, [campo]: valor } : l)));

  /** Ao escolher a categoria de uma linha, aplica também às linhas sem categoria com a mesma descrição
   *  (menos nas descrições genéricas do banco, como "PIX ENVIADO", que podem ser qualquer coisa). */
  const generica = (d: string) =>
    /^(PIX (ENVIADO|RECEBIDO|QR CODE( DINAMICO| ESTATICO)?|TRANSF.*)|TRANSFERENCIA.*|TED.*|DOC .*|SAQUE.*|DEPOSITO.*|PAGAMENTO|PAGTO|COMPRA (CARTAO|DEBITO).*)$/
      .test(d.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim());
  // Pagar a fatura do cartão não é um gasto novo (as compras já entram pela fatura): desmarca sozinho
  const ehPagamentoFatura = (cat: string) => /fatura do cart/i.test(cat);
  const escolherCategoria = (l: LinhaImport, cat: string) =>
    setLinhas((ls) => ls.map((x) =>
      x.n === l.n || (!generica(l.descricao) && !x.categoria && x.descricao === l.descricao)
        ? { ...x, categoria: cat, ...(ehPagamentoFatura(cat) && !x.entrada ? { incluir: false, situacao: "ignorado" as const, motivo: "pagamento de fatura" } : {}) }
        : x));

  const marcadas = linhas.filter((l) => l.incluir);
  const totalSaidas = useMemo(() => marcadas.filter((l) => !l.entrada && l.tipo !== "Transferência").reduce((s, l) => s + l.valor, 0), [marcadas]);
  const totalEntradas = useMemo(() => marcadas.filter((l) => l.entrada).reduce((s, l) => s + l.valor, 0), [marcadas]);
  const destino = previa.destino;
  const nomeDestino = destino?.tipo === "cartao"
    ? cartoes.find((c) => c.numero === destino.cartao)?.nome
    : destino ? `Conta (${destino.forma})` : "";

  if (resultado.gravado) {
    const { nLanc, nParc, nFixos = 0, nTransf = 0, nNomes = 0 } = resultado.gravado;
    return (
      <div className="card p-6 space-y-3">
        <h2 className="text-xl font-semibold text-green-700">✅ Importação concluída</h2>
        <p>{nParc} compra(s) parcelada(s) e {nLanc} lançamento(s) gravados{nFixos > 0 ? `, e ${nFixos} fixo(s) confirmados com o valor real` : ""}{nNomes > 0 ? `. ${nNomes} lançamento(s) que já existiam ganharam o nome de quem recebeu/pagou` : ""}{nTransf > 0 ? `. ${nTransf} Pix de pagamento de fatura viraram 🔁 Transferência (não contam mais em dobro)` : ""}. As categorias que você escolheu serão sugeridas automaticamente nas próximas importações.</p>
        <div className="flex gap-2">
          <Link href="/" className="btn">Ver painel</Link>
          <a href="/importar" className="btn-sec">Importar outro arquivo</a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form action={analisar} className="card p-4 grid sm:grid-cols-[2fr_1.5fr_auto] gap-3 items-end">
        <div>
          <label className="rotulo">Arquivo da fatura, extrato ou contracheque</label>
          <input name="arquivo" type="file" accept=".xlsx,.ofx,.qfx,.csv,.txt,.pdf" required className="campo py-1.5" />
          <p className="text-xs text-gray-500 mt-1">Aceita: faturas do Itaú/Credicard e Porto Seguro (.xlsx) e do Mercado Pago (.pdf), extrato do Bradesco em PDF (o melhor: traz para quem foi cada Pix) ou .csv, extrato do Flash (.csv), extratos .ofx (quase todos os bancos) e o contracheque (.pdf — nele o "Esse arquivo é de" não importa; na fatura do Mercado Pago escolha o cartão).</p>
        </div>
        <div>
          <label className="rotulo">Esse arquivo é de</label>
          <select name="destino" className="campo" defaultValue="">
            <optgroup label="Fatura de cartão">
              {cartoes.map((c) => <option key={c.numero} value={`cartao:${c.numero}`}>{c.nome}</option>)}
            </optgroup>
            <optgroup label="Extrato da conta">
              <option value="conta:Débito">Conta corrente (Débito)</option>
              <option value="conta:Pix">Conta corrente (Pix)</option>
            </optgroup>
            <optgroup label="Benefício">
              <option value="conta:Vale-alimentação">Flash / Vale-alimentação</option>
            </optgroup>
          </select>
        </div>
        <button className="btn" disabled={lendo}>{lendo ? "Lendo…" : "Ler arquivo"}</button>
      </form>

      {(previa.erro || resultado.erro) && <p className="card p-3 text-red-700">⚠️ {previa.erro || resultado.erro}</p>}

      {linhas.length > 0 && destino && (
        <form action={confirmar} className="space-y-3">
          <input type="hidden" name="destino" value={JSON.stringify(destino)} />
          <input type="hidden" name="linhas" value={JSON.stringify(linhas)} />
          <input type="hidden" name="info" value={JSON.stringify(previa.info ?? {})} />

          <div className="card p-4 flex flex-wrap gap-x-6 gap-y-1 text-sm items-center">
            <span>📄 <b>{previa.arquivo}</b> → {nomeDestino}</span>
            <span>{linhas.length} linha(s) lidas</span>
            <span className="text-green-700">{marcadas.length} para importar</span>
            {totalEntradas > 0 && <span className="text-green-700">entradas {brl(totalEntradas)}</span>}
            <span className="text-red-700">saídas {brl(totalSaidas)}</span>
            {previa.info?.mes && (
              <span>🧾 Fatura de {new Date(previa.info.mes + "T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</span>
            )}
            {linhas.some((l) => l.situacao === "duplicado") && (
              <span className="text-amber-700">{linhas.filter((l) => l.situacao === "duplicado").length} já existiam (desmarcadas)</span>
            )}
          </div>

          {previa.info?.saldo?.conta && (
            <div className="card p-3 text-sm bg-orange-50 border border-orange-200">
              💰 Saldo no extrato: <b>{brl(previa.info.saldo.valor)}</b> em {previa.info.saldo.data.split("-").reverse().join("/")}
              {previa.info.saldo.atualizado
                ? <> — guardado como saldo atual do {previa.info.saldo.conta === "flash" ? "Flash" : "Bradesco"} no site.</>
                : <> — o site já tem um saldo mais recente, então manteve o que estava.</>}
            </div>
          )}

          {previa.info?.contracheque && (
            <div className="card p-3 text-sm bg-blue-50 border border-blue-200 space-y-1">
              <p>💼 Contracheque de <b>{new Date(previa.info.contracheque.competencia + "-15T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</b>
                {previa.info.contracheque.empresa && <> · {previa.info.contracheque.empresa}</>}</p>
              <p className="text-gray-700">Bruto {brl(previa.info.contracheque.bruto)} − descontos {brl(previa.info.contracheque.descontos)}{" "}
                (o adiantamento de {brl(previa.info.contracheque.adiantamento)} já está nos descontos) = líquido <b>{brl(previa.info.contracheque.liquido)}</b>.</p>
              {previa.info.documento && (
                <p className="text-green-800">📎 PDF {previa.info.documento.novo ? "guardado" : "já estava guardado"} em{" "}
                  <a href="/documentos" className="underline">Documentos</a> (mês de competência {previa.info.contracheque.competencia.split("-").reverse().join("/")}).{" "}
                  <a href={`/api/documentos/${previa.info.documento.id}`} target="_blank" className="underline">abrir</a></p>
              )}
              <p className="text-xs text-gray-600">O adiantamento entra no dia 20 deste mês e o líquido no 5º dia útil do mês seguinte, como entradas fixas.
                Se o extrato do banco trouxer o mesmo valor, ele aparece como "já existe" e não conta em dobro.</p>
            </div>
          )}

          {previa.info?.fechamento && (Number(previa.info.fechamento.slice(8, 10)) !== previa.info.fechamentoCadastrado
            || (previa.info.vencimento && Number(previa.info.vencimento.slice(8, 10)) !== previa.info.vencimentoCadastrado)) && (
            <label className="card p-3 flex items-start gap-2 text-sm bg-amber-50 border border-amber-200">
              <input type="checkbox" name="atualizarFechamento" defaultChecked className="w-4 h-4 mt-0.5" />
              <span>
                A fatura informa fechamento em <b>{dataBr(previa.info.fechamento)}</b>, mas o cartão está cadastrado com fechamento no dia{" "}
                <b>{previa.info.fechamentoCadastrado ?? "—"}</b>. Atualizar o cadastro para o dia <b>{Number(previa.info.fechamento.slice(8, 10))}</b>
                {previa.info.vencimento && <> e o vencimento para o dia <b>{Number(previa.info.vencimento.slice(8, 10))}</b> (vence em {dataBr(previa.info.vencimento)})</>}?
              </span>
            </label>
          )}
          {previa.info?.mes && (
            <p className="text-xs text-gray-600 px-1">
              As parcelas serão colocadas exatamente nas faturas que o banco informou (ex.: "Parcela 5 de 5" desta fatura = última parcela neste mês),
              então os totais do site batem com os do banco.
            </p>
          )}

          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b">
                <tr>
                  <th className="p-2 w-8"></th><th className="p-2">Data</th><th className="p-2 min-w-48">Descrição</th>
                  <th className="p-2">Parcela</th><th className="p-2 text-right">Valor</th>
                  <th className="p-2">Tipo</th><th className="p-2 min-w-44">Categoria</th><th className="p-2">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {linhas.map((l) => (
                  <tr key={l.n} className={l.incluir ? "" : "opacity-50"}>
                    <td className="p-2"><input type="checkbox" checked={l.incluir} onChange={(e) => alterar(l.n, "incluir", e.target.checked)} className="w-4 h-4" /></td>
                    <td className="p-2 whitespace-nowrap">{dataBr(l.data)}{l.doc && <span className="block text-[11px] text-gray-400">doc {l.doc}</span>}</td>
                    <td className="p-2">
                      <input value={l.descricao} onChange={(e) => alterar(l.n, "descricao", e.target.value)} className="campo py-1 text-sm" title={l.original} />
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {l.parcelas > 1 ? (
                        <span title={`Será criada uma compra parcelada de ${l.parcelas}x (total ${brl(l.valor * l.parcelas)})`}>
                          {l.parcelaAtual}/{l.parcelas}
                          <span className="block text-[11px] text-gray-500">total {brl(l.valor * l.parcelas)}</span>
                        </span>
                      ) : "à vista"}
                    </td>
                    <td className={`p-2 text-right whitespace-nowrap ${l.entrada ? "text-green-700" : ""}`}>{l.entrada ? "+" : ""}{brl(l.valor)}</td>
                    <td className="p-2">
                      {l.parcelas > 1 ? <span className="text-xs text-gray-500">cartão</span> : (
                        <select value={l.tipo} onChange={(e) => alterar(l.n, "tipo", e.target.value)} className="campo py-1 text-sm">
                          {TIPOS.map((t) => <option key={t}>{t}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="p-2">
                      <select value={l.categoria} onChange={(e) => escolherCategoria(l, e.target.value)}
                        className={`campo py-1 text-sm ${l.categoria ? "" : "border-amber-400"}`}>
                        <option value="">— escolher —</option>
                        {categorias.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="p-2 text-xs whitespace-nowrap">
                      {l.situacao === "novo" && (l.fixoId
                        ? <span className="text-blue-700" title={l.motivo}>🔁 confirma fixo<br /><span className="text-gray-500">{l.fixoNome}</span>
                            <button type="button" onClick={() => setLinhas((ls) => ls.map((x) => x.n === l.n ? { ...x, fixoId: undefined, fixoNome: undefined, fixoMes: undefined, motivo: undefined } : x))}
                              className="block text-[11px] text-gray-500 underline">não é esse fixo</button></span>
                        : l.fixoNovo
                        ? <span className="text-blue-700" title={l.motivo}>➕ novo fixo<br /><span className="text-gray-500">{l.fixoNome}</span></span>
                        : <span className="text-green-700">novo</span>)}
                      {l.situacao === "duplicado" && (l.enriquecerId
                        ? <span className="text-blue-700" title={l.motivo}>já existe · ✏️ ganha o nome{l.enriquecer?.transferencia ? " · 🔁 vira Transferência" : ""}</span>
                        : <span className="text-amber-700" title={l.motivo}>já existe</span>)}
                      {l.situacao === "ignorado" && <span className="text-gray-500" title={l.motivo}>{l.motivo}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {(() => {
              // pagamentos da fatura: mesmo sem nada novo para importar, vale gravar para transformar o Pix do banco em Transferência
              const nPag = linhas.filter((l) => l.transfId || l.enriquecer?.transferencia).length;
              const nNomes = linhas.filter((l) => l.enriquecerId).length;
              const nGuardar = linhas.filter((l) => l.pagFatura).length + nNomes;
              return (
                <button className="btn" disabled={gravando || (marcadas.length === 0 && nGuardar === 0)}>
                  {gravando ? "Gravando…"
                    : marcadas.length > 0 ? `Importar ${marcadas.length} lançamento(s)${nNomes ? `, dar nome a ${nNomes}` : ""}${nPag ? ` e acertar ${nPag} Pix` : ""}`
                    : nNomes ? `Dar nome a ${nNomes} lançamento(s) já existentes${nPag ? ` e acertar ${nPag} Pix de fatura` : ""}`
                    : nPag ? `Acertar ${nPag} Pix de pagamento (virar 🔁 Transferência)` : "Guardar os pagamentos desta fatura"}
                </button>
              );
            })()}
            <span className="text-xs text-gray-500">
              Compras parceladas viram uma compra parcelada completa (o site distribui as parcelas nos meses). No extrato da conta,
              desmarque pagamentos de fatura de cartão e transferências entre suas próprias contas, para não contar duas vezes.
            </span>
          </div>
        </form>
      )}
    </div>
  );
}
