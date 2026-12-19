import { excluirFixo, salvarFixo } from "../acoes";
import { brl, cartoes, categorias, fixos, opcoesForma, textoDiaFixo, TIPOS } from "@/lib/financas";
import { hojeSP } from "@/lib/datas";
import FormaPag from "@/components/FormaPag";

export const dynamic = "force-dynamic";

const mesDe = (d: string | null) => (d ? d.slice(0, 7) : "");
const mesBr = (d: string | null) => (d ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : "");

export default async function Fixos({ searchParams }: { searchParams: Promise<{ editar?: string; ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const [lista, cats, cards] = await Promise.all([fixos(), categorias(), cartoes()]);
  const ed = lista.find((f) => f.id === Number(sp.editar));
  const formas = opcoesForma(cards).map((f) => ({ v: f.valor, n: f.nome }));
  const mesHoje = hojeSP().slice(0, 7);
  const ativo = (f: { fim: string | null }) => !f.fim || f.fim.slice(0, 7) >= mesHoje;
  const soma = (t: string) => lista.filter((f) => f.tipo === t && ativo(f)).reduce((s, f) => s + f.valor, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">🔁 Entradas e despesas fixas</h1>
        <p className="text-sm text-gray-600">Entram sozinhas em todos os meses, a partir do mês de início. Você marca o "pago" de cada mês na tela de Lançamentos.</p>
      </div>
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <form action={salvarFixo} className="card p-4 space-y-3" key={ed?.id ?? "novo"}>
        <input type="hidden" name="id" value={ed?.id ?? ""} />
        <h2 className="font-semibold">{ed ? `Editar: ${ed.descricao}` : "Novo fixo"}</h2>
        <div className="grid sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="rotulo">Descrição</label>
            <input name="descricao" defaultValue={ed?.descricao} className="campo" required placeholder="Ex.: Salário, Adiantamento, Aluguel" />
          </div>
          <div>
            <label className="rotulo">Quando cai</label>
            <div className="flex gap-2">
              <input name="dia" type="number" min={1} max={31} defaultValue={ed?.dia_util ?? ed?.dia ?? 5} className="campo w-20" required />
              <select name="modo" defaultValue={ed?.dia_util ? "util" : "dia"} className="campo">
                <option value="dia">º dia do mês</option>
                <option value="util">º dia útil</option>
              </select>
            </div>
          </div>
          <div>
            <label className="rotulo">Valor (R$)</label>
            <input name="valor" inputMode="decimal" defaultValue={ed ? ed.valor.toFixed(2).replace(".", ",") : ""} className="campo" required />
          </div>
          <div>
            <label className="rotulo">Tipo</label>
            <select name="tipo" defaultValue={ed?.tipo ?? "Necessidades"} className="campo">{TIPOS.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label className="rotulo">Categoria</label>
            <select name="categoria" defaultValue={ed?.categoria} className="campo">{cats.map((c) => <option key={c.id}>{c.nome}</option>)}</select>
          </div>
          <div>
            <label className="rotulo">Pagamento / recebimento</label>
            <select name="forma" defaultValue={ed?.forma ?? "Pix"} className="campo">{formas.map((f) => <option key={f.v} value={f.v}>{f.n}</option>)}</select>
          </div>
          <div>
            <label className="rotulo">Observações</label>
            <input name="obs" defaultValue={ed?.obs} className="campo" />
          </div>
          <div>
            <label className="rotulo">Começa em (mês)</label>
            <input name="inicio" type="month" defaultValue={mesDe(ed?.inicio ?? null)} className="campo" />
          </div>
          <div>
            <label className="rotulo">Termina em (opcional)</label>
            <input name="fim" type="month" defaultValue={mesDe(ed?.fim ?? null)} className="campo" />
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn">{ed ? "Salvar alterações" : "Adicionar"}</button>
          {ed && <a href="/fixos" className="btn-sec">Cancelar</a>}
        </div>
      </form>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        <div className="card p-3">Renda fixa<div className="text-lg font-bold text-green-700">{brl(soma("Renda"))}</div></div>
        <div className="card p-3">Necessidades fixas<div className="text-lg font-bold">{brl(soma("Necessidades"))}</div></div>
        <div className="card p-3">Desejos fixos<div className="text-lg font-bold">{brl(soma("Desejos"))}</div></div>
        <div className="card p-3">Poupança fixa<div className="text-lg font-bold">{brl(soma("Poupança"))}</div></div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr><th className="p-3">Dia</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th><th className="p-3">Categoria</th>
              <th className="p-3">Onde</th><th className="p-3">Período</th><th className="p-3 text-right">Valor</th><th className="p-3"></th></tr>
          </thead>
          <tbody className="divide-y">
            {lista.map((f) => (
              <tr key={f.id} className={ativo(f) ? "" : "text-gray-400"}>
                <td className="p-3 whitespace-nowrap">{textoDiaFixo(f)}</td>
                <td className="p-3">{f.descricao}{f.parcelas ? <a href="/financiamentos" className="ml-1 text-xs underline text-blue-700">🏍️ financiamento</a> : null}{f.obs && <div className="text-xs text-gray-400">{f.obs}</div>}</td>
                <td className="p-3">{f.tipo}</td>
                <td className="p-3">{f.categoria}</td>
                <td className="p-3"><FormaPag forma={f.forma} cards={cards} /></td>
                <td className="p-3 whitespace-nowrap">desde {mesBr(f.inicio)}{f.fim ? ` até ${mesBr(f.fim)}` : ""}</td>
                <td className="p-3 text-right whitespace-nowrap">{brl(f.valor)}</td>
                <td className="p-3 whitespace-nowrap">
                  <a href={f.parcelas ? `/financiamentos?editar=${f.id}` : `/fixos?editar=${f.id}`} className="mr-2" title="Editar">✏️</a>
                  <form action={excluirFixo} className="inline"><input type="hidden" name="id" value={f.id} />
                    <button className="text-red-600" title="Excluir (some de todos os meses)">🗑️</button></form>
                </td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={8} className="p-3 text-gray-500">Nenhum fixo cadastrado.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">Salário que muda todo mês: cadastre com o valor de costume. Ao importar o extrato do banco, o valor que realmente caiu confirma o fixo daquele mês (sem lançar em dobro).</p>
      <p className="text-xs text-gray-500">Dica: para parar um fixo sem apagar o histórico, preencha "Termina em". Excluir remove de todos os meses.</p>
    </div>
  );
}
