import Link from "next/link";
import Dica from "@/components/Dica";
import FormaPag from "@/components/FormaPag";
import { excluirFixo } from "../acoes";
import { encerrarFinanciamento, lerBoletoFinanciamento, salvarFinanciamento } from "./acoes";
import { brl, cartoes, categorias, opcoesForma } from "@/lib/financas";
import { listarFinanciamentos } from "@/lib/financiamentos";
import { hojeSP } from "@/lib/datas";

export const dynamic = "force-dynamic";

const dataBr = (d: string) => d.split("-").reverse().join("/");
const mesBr = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;

type SP = Record<string, string | undefined>;

export default async function Financiamentos({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [lista, cats, cards] = await Promise.all([listarFinanciamentos(), categorias(), cartoes()]);
  const formas = opcoesForma(cards).filter((f) => f.grupo === "conta");
  const ed = lista.find((f) => f.id === Number(sp.editar));
  const hoje = hojeSP();
  // valores do formulário: edição, boleto lido ou em branco
  const v = ed
    ? { descricao: ed.descricao, banco: ed.obs, contrato: ed.contrato ?? "", valor: ed.valor.toFixed(2).replace(".", ","), dia: String(ed.dia),
        parcela: String(ed.parcela_inicio), total: String(ed.parcelas), mes: ed.inicio.slice(0, 7), forma: ed.forma, categoria: ed.categoria }
    : { descricao: "", banco: sp.banco ?? "", contrato: sp.contrato ?? "", valor: sp.valor ?? "", dia: sp.dia ?? "", parcela: sp.parcela ?? "",
        total: sp.total ?? "", mes: sp.mes ?? hoje.slice(0, 7), forma: "Débito", categoria: cats.find((c) => /ve[ií]culo/i.test(c.nome))?.nome ?? "" };
  const doBoleto = !!sp.novo;
  const totalFalta = lista.filter((f) => f.restantes > 0).reduce((s, f) => s + f.falta, 0);
  const totalMes = lista.filter((f) => !f.encerrado && f.atual && f.atual >= 1 && f.atual <= (f.parcelas ?? 0)).reduce((s, f) => s + f.valor, 0);
  const finBoleto = sp.ok === "boleto" ? lista.find((f) => f.id === Number(sp.fin)) : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">🏍️ Financiamentos
          <Dica>Moto, carro, empréstimo: tudo que você paga em parcelas fixas por boleto ou débito. Cada parcela entra sozinha nos Lançamentos do mês (como um fixo), e ao importar o extrato do Bradesco o pagamento confirma a parcela.</Dica>
        </h1>
        <p className="text-sm text-gray-600">Quanto falta pagar, em que parcela você está e quando termina.</p>
      </div>

      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}
      {sp.ok === "novo" && <p className="card p-3 text-green-700">✅ Financiamento cadastrado. As parcelas já aparecem nos Lançamentos de cada mês.{sp.juntou ? ` ${sp.juntou} pagamento(s) que já estavam lançados viraram parcela paga (sem contar em dobro).` : ""}</p>}
      {sp.ok === "alterado" && <p className="card p-3 text-green-700">✅ Alterações salvas.{sp.juntou ? ` ${sp.juntou} pagamento(s) já lançados viraram parcela paga.` : ""}</p>}
      {sp.ok === "encerrado" && <p className="card p-3 text-green-700">✅ Financiamento encerrado: não aparece mais nos próximos meses (o histórico fica).</p>}
      {finBoleto && <p className="card p-3 text-green-700">✅ Boleto da parcela {sp.p} de {finBoleto.parcelas} do “{finBoleto.descricao}”. Esse financiamento já está cadastrado{Number(sp.doc) ? " — o PDF ficou guardado em 📎 Documentos" : ""}.</p>}

      {lista.length > 0 && (
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="card p-3">Parcelas deste mês<div className="text-lg font-bold">{brl(totalMes)}</div></div>
          <div className="card p-3">Falta pagar (total)<div className="text-lg font-bold text-red-700">{brl(totalFalta)}</div></div>
        </div>
      )}

      {lista.map((f) => {
        const pct = Math.round((f.pagas / (f.parcelas || 1)) * 100);
        const encerrado = f.encerrado;
        return (
          <div key={f.id} className={`card p-4 space-y-2 ${encerrado ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="font-semibold text-lg">{f.descricao}</div>
                <div className="text-xs text-gray-500">{[f.obs, f.contrato && `contrato ${f.contrato}`].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="text-right">
                <div className="font-bold">{brl(f.valor)} <span className="text-xs font-normal text-gray-500">/mês · dia {f.dia}</span></div>
                <div className="text-xs text-gray-500"><FormaPag forma={f.forma} cards={cards} /></div>
              </div>
            </div>
            <div className="h-3 rounded-full bg-gray-200 overflow-hidden"><div className="h-full bg-green-600" style={{ width: `${pct}%` }} /></div>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <span><b>{f.pagas}</b> de {f.parcelas} pagas ({pct}%)</span>
              <span>faltam <b>{f.restantes}</b> · <b className="text-red-700">{brl(f.falta)}</b></span>
              <span>termina em <b>{mesBr(f.termina)}</b></span>
            </div>
            {encerrado && <p className="text-sm text-gray-600">Encerrado em {mesBr(f.fim!.slice(0, 7))}.</p>}
            {!encerrado && f.proxima && (
              <p className={`text-sm ${f.proxima.atrasada ? "text-red-700" : "text-gray-700"}`}>
                {f.proxima.atrasada ? "⚠️ Parcela sem pagamento marcado: " : "📅 Próxima: "}
                parcela {f.proxima.parcela} — vence {dataBr(f.proxima.data)}
                {f.atrasadas > 1 && ` (${f.atrasadas} parcelas vencidas sem "pago")`}
                {" · "}<Link href={`/lancamentos?m=${f.proxima.data.slice(0, 7)}`} className="underline">marcar como paga</Link>
              </p>
            )}
            {!encerrado && f.restantes === 0 && <p className="text-sm text-green-700">🎉 Quitado!</p>}
            <div className="flex flex-wrap gap-3 text-sm pt-1">
              <Link href={`/financiamentos?editar=${f.id}`}>✏️ Editar</Link>
              {!encerrado && f.restantes > 0 && (
                <form action={encerrarFinanciamento}><input type="hidden" name="id" value={f.id} />
                  <button title="Quitou antes ou vendeu: para de aparecer a partir do mês que vem">🏁 Encerrar (quitei / vendi)</button></form>
              )}
              <form action={excluirFixo}><input type="hidden" name="id" value={f.id} />
                <button className="text-red-600" title="Apaga o financiamento e as parcelas de todos os meses">🗑️ Excluir</button></form>
            </div>
          </div>
        );
      })}

      {!ed && (
        <form action={lerBoletoFinanciamento} className="card p-4 space-y-2">
          <h2 className="font-semibold">📄 Cadastrar pelo boleto</h2>
          <p className="text-sm text-gray-600">Envie o PDF do boleto (o que tem “Parcela 6 de 48”): o site lê banco, contrato, valor, vencimento e parcelas, preenche o cadastro abaixo e guarda o PDF em 📎 Documentos.</p>
          <div className="flex flex-wrap gap-2 items-center">
            <input name="arquivo" type="file" accept=".pdf" required className="campo py-1.5 max-w-sm" />
            <button className="btn">Ler boleto</button>
          </div>
        </form>
      )}

      <form action={salvarFinanciamento} className="card p-4 space-y-3" key={ed?.id ?? (doBoleto ? "boleto" : "novo")}>
        <input type="hidden" name="id" value={ed?.id ?? ""} />
        <h2 className="font-semibold">{ed ? `Editar: ${ed.descricao}` : doBoleto ? "Confira os dados do boleto e dê um nome" : "Novo financiamento"}</h2>
        {doBoleto && <p className="text-sm text-blue-800 bg-blue-50 rounded p-2">Li o boleto{Number(sp.doc) ? " e guardei o PDF em 📎 Documentos" : ""}. Só falta o nome (ex.: “Moto Honda CG 160”) — confira o resto e clique em Cadastrar.</p>}
        <div className="grid sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="rotulo">Descrição</label>
            <input name="descricao" defaultValue={v.descricao} className="campo" required placeholder="Ex.: Financiamento da moto" autoFocus={doBoleto} />
          </div>
          <div>
            <label className="rotulo">Banco / financeira</label>
            <input name="banco" defaultValue={v.banco} className="campo" placeholder="Ex.: C6 Bank" />
          </div>
          <div>
            <label className="rotulo">Contrato (opcional)</label>
            <input name="contrato" defaultValue={v.contrato} className="campo" />
          </div>
          <div>
            <label className="rotulo">Valor da parcela (R$)</label>
            <input name="valor" inputMode="decimal" defaultValue={v.valor} className="campo" required />
          </div>
          <div>
            <label className="rotulo">Dia do vencimento</label>
            <input name="dia" type="number" min={1} max={31} defaultValue={v.dia} className="campo" required />
          </div>
          <div>
            <label className="rotulo flex items-center gap-1">Parcela nº <Dica>O número da parcela que vence no mês ao lado. Ex.: no boleto “Parcela 6 de 48” que vence em 12/2026, coloque 6 e 12/2026.</Dica></label>
            <input name="parcela" type="number" min={1} defaultValue={v.parcela} className="campo" required />
          </div>
          <div>
            <label className="rotulo">vence no mês</label>
            <input name="mes" type="month" defaultValue={v.mes} className="campo" required />
          </div>
          <div>
            <label className="rotulo">Total de parcelas</label>
            <input name="total" type="number" min={1} max={480} defaultValue={v.total} className="campo" required />
          </div>
          <div>
            <label className="rotulo">Paga com</label>
            <select name="forma" defaultValue={v.forma} className="campo">{formas.map((f) => <option key={f.valor} value={f.valor}>{f.nome}</option>)}</select>
          </div>
          <div>
            <label className="rotulo">Categoria</label>
            <select name="categoria" defaultValue={v.categoria} className="campo">{cats.map((c) => <option key={c.id}>{c.nome}</option>)}</select>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn">{ed ? "Salvar alterações" : "Cadastrar"}</button>
          {(ed || doBoleto) && <Link href="/financiamentos" className="btn-sec">Cancelar</Link>}
        </div>
        <p className="text-xs text-gray-500">As parcelas antes do mês informado contam como já pagas. Daqui para frente, cada mês a parcela aparece nos Lançamentos; o extrato do Bradesco confirma o pagamento sozinho (ou marque ✓ pago).</p>
      </form>
    </div>
  );
}
