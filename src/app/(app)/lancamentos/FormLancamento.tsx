"use client";

import { useState } from "react";
import { lancar } from "../acoes";

export type Inicial =
  | { modo: "variavel"; id: number; data: string; descricao: string; tipo: string; valor: number;
      categoria: string; forma: string; pago: boolean; obs: string; meta_id: number | null; terceiro?: string | null; competencia?: string | null }
  | { modo: "parcelado"; id: number; data: string; descricao: string; cartao: string; valor_total: number; parcelas: number; categoria: string; terceiro?: string | null };

type Props = {
  hoje: string;
  categorias: string[];
  formas: { valor: string; nome: string; grupo?: "conta" | "cartao" }[];
  cartoes: { valor: string; nome: string }[];
  metas: { id: number; nome: string }[];
  /** Quando preenchido, o formulário edita esse item em vez de criar um novo. */
  inicial?: Inicial;
  /** Para onde voltar depois de salvar (ex.: a busca). */
  voltar?: string;
  cancelarHref?: string;
  /** Nomes de quem já te deveu algo (sugestões no campo "Comprei para"). */
  pessoas?: string[];
};

const brNum = (v: number) => v.toFixed(2).replace(".", ",");

export default function FormLancamento({ hoje, categorias, formas, cartoes, metas, inicial, voltar, cancelarHref, pessoas = [] }: Props) {
  const ed = inicial;
  const [modo, setModo] = useState<"variavel" | "parcelado">(ed?.modo ?? "variavel");
  const [tipo, setTipo] = useState(ed?.modo === "variavel" ? ed.tipo : "Necessidades");
  const [total, setTotal] = useState(ed?.modo === "parcelado" ? brNum(ed.valor_total) : "");
  const [parcelas, setParcelas] = useState(ed?.modo === "parcelado" ? String(ed.parcelas) : "");
  const t = Number(total.replace(/\./g, "").replace(",", "."));
  const n = Number(parcelas);
  const v = ed?.modo === "variavel" ? ed : undefined;

  return (
    <form action={lancar} className={`card p-4 space-y-3 ${ed ? "ring-2 ring-[#147a3d]" : ""}`}>
      <input type="hidden" name="modo" value={modo} />
      {ed && <input type="hidden" name="id" value={ed.id} />}
      {voltar && <input type="hidden" name="voltar" value={voltar} />}

      {ed ? (
        <h2 className="font-semibold">✏️ Editando {ed.modo === "parcelado" ? "compra parcelada" : "lançamento"}: {ed.descricao}</h2>
      ) : (
        <div className="flex gap-2">
          {(["variavel", "parcelado"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setModo(m)}
              className={`flex-1 rounded-lg py-2 text-sm font-medium ${modo === m ? "bg-[#147a3d] text-white" : "bg-gray-100"}`}>
              {m === "variavel" ? "Lançamento" : "Compra parcelada"}
            </button>
          ))}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="rotulo">Descrição</label>
          <input name="descricao" className="campo" required placeholder="Ex.: Mercado, Salário" defaultValue={ed?.descricao} />
        </div>
        <div>
          <label className="rotulo">{modo === "parcelado" ? "Data da compra" : "Data"}</label>
          <input name="data" type="date" defaultValue={ed?.data ?? hoje} className="campo" required />
        </div>
      </div>

      {(modo === "parcelado" || tipo !== "Renda") && (
        <div>
          <label className="rotulo">🤝 Comprei para outra pessoa? <span className="font-normal text-gray-400">(quem vai te pagar — deixe em branco se a compra é sua)</span></label>
          <input name="terceiro" list="pessoas-terceiro" className="campo" maxLength={60} placeholder="Ex.: João" defaultValue={ed?.terceiro ?? ""} autoComplete="off" />
          <datalist id="pessoas-terceiro">{pessoas.map((p) => <option key={p} value={p} />)}</datalist>
          <p className="text-xs text-gray-500 mt-1">Aparece em 🤝 Cobranças e o painel avisa um dia antes do vencimento do cartão para você cobrar.</p>
        </div>
      )}

      {modo === "variavel" ? (
        <>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="rotulo">Tipo</label>
              <select name="tipo" className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {["Necessidades", "Desejos", "Renda", "Poupança"].map((x) => <option key={x}>{x}</option>)}
                <option value="Transferência">🔁 Transferência (pagou fatura, passou entre contas)</option>
              </select>
            </div>
            <div>
              <label className="rotulo">Valor (R$)</label>
              <input name="valor" inputMode="decimal" className="campo" required placeholder="0,00" defaultValue={v ? brNum(v.valor) : ""} />
            </div>
            <div>
              <label className="rotulo">Forma / onde (de onde sai ou entra o dinheiro)</label>
              <select name="forma" className="campo" defaultValue={v?.forma}>
                <optgroup label="Conta, Flash ou dinheiro">
                  {formas.filter((f) => f.grupo !== "cartao").map((f) => <option key={f.valor} value={f.valor}>{f.nome}</option>)}
                </optgroup>
                <optgroup label="Cartão de crédito (entra na fatura)">
                  {formas.filter((f) => f.grupo === "cartao").map((f) => <option key={f.valor} value={f.valor}>{f.nome}</option>)}
                </optgroup>
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="rotulo">Categoria</label>
              <select name="categoria" className="campo" defaultValue={v?.categoria}>
                {v && v.categoria && !categorias.includes(v.categoria) && <option>{v.categoria}</option>}
                {categorias.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="rotulo">Observações</label>
              <input name="obs" className="campo" defaultValue={v?.obs} />
            </div>
          </div>
          {tipo === "Renda" && (
            <div className="sm:w-1/2">
              <label className="rotulo">Conta no mês (opcional)</label>
              <input name="competencia" type="month" className="campo" defaultValue={v?.competencia ?? ""} />
              <p className="text-xs text-gray-500 mt-1">Para dinheiro que cai no fim do mês, mas é para o mês seguinte (ex.: crédito do Flash do dia 28). Fica nas entradas daquele mês, e o saldo da conta continua pela data real.</p>
            </div>
          )}
          {tipo === "Poupança" && metas.length > 0 && (
            <div>
              <label className="rotulo">Guardar para a meta (opcional)</label>
              <select name="meta_id" className="campo" defaultValue={v?.meta_id ?? ""}>
                <option value="">Nenhuma</option>
                {metas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="pago" defaultChecked={v ? v.pago : true} className="w-4 h-4" /> Pago / Recebido
          </label>
        </>
      ) : (
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="rotulo">Cartão</label>
            <select name="cartao" className="campo" defaultValue={ed?.modo === "parcelado" ? ed.cartao : undefined}>
              {cartoes.map((c) => <option key={c.valor} value={c.valor}>{c.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="rotulo">Valor total (R$)</label>
            <input name="valorTotal" inputMode="decimal" className="campo" required placeholder="0,00"
              value={total} onChange={(e) => setTotal(e.target.value)} />
          </div>
          <div>
            <label className="rotulo">Parcelas</label>
            <input name="parcelas" type="number" min={1} max={48} className="campo" required
              value={parcelas} onChange={(e) => setParcelas(e.target.value)} />
          </div>
          <div className="sm:col-span-3">
            <label className="rotulo">Categoria</label>
            <select name="categoria" className="campo" defaultValue={ed?.modo === "parcelado" ? ed.categoria : undefined}>
              {categorias.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          {t > 0 && n > 0 && (
            <p className="sm:col-span-3 text-sm text-gray-600">
              {n}x de {(t / n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}, uma em cada mês a partir do mês da compra.
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button className="btn">{ed ? "Salvar alterações" : "Salvar"}</button>
        {ed && cancelarHref && <a href={cancelarHref} className="btn-sec">Cancelar</a>}
      </div>
    </form>
  );
}
