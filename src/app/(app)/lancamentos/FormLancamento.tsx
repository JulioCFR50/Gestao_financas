"use client";

import { useState } from "react";
import { lancar } from "../acoes";

type Props = {
  hoje: string;
  categorias: string[];
  formas: { valor: string; nome: string }[];
  cartoes: { valor: string; nome: string }[];
  metas: { id: number; nome: string }[];
};

export default function FormLancamento({ hoje, categorias, formas, cartoes, metas }: Props) {
  const [modo, setModo] = useState<"variavel" | "parcelado">("variavel");
  const [tipo, setTipo] = useState("Necessidades");
  const [total, setTotal] = useState("");
  const [parcelas, setParcelas] = useState("");
  const t = Number(total.replace(/\./g, "").replace(",", "."));
  const n = Number(parcelas);

  return (
    <form action={lancar} className="card p-4 space-y-3">
      <input type="hidden" name="modo" value={modo} />
      <div className="flex gap-2">
        {(["variavel", "parcelado"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setModo(m)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${modo === m ? "bg-[#147a3d] text-white" : "bg-gray-100"}`}>
            {m === "variavel" ? "Lançamento" : "Compra parcelada"}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="rotulo">Descrição</label>
          <input name="descricao" className="campo" required placeholder="Ex.: Mercado, Salário" />
        </div>
        <div>
          <label className="rotulo">Data</label>
          <input name="data" type="date" defaultValue={hoje} className="campo" required />
        </div>
      </div>

      {modo === "variavel" ? (
        <>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="rotulo">Tipo</label>
              <select name="tipo" className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {["Necessidades", "Desejos", "Renda", "Poupança"].map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label className="rotulo">Valor (R$)</label>
              <input name="valor" inputMode="decimal" className="campo" required placeholder="0,00" />
            </div>
            <div>
              <label className="rotulo">Forma de pagamento</label>
              <select name="forma" className="campo">
                {formas.map((f) => <option key={f.valor} value={f.valor}>{f.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="rotulo">Categoria</label>
              <select name="categoria" className="campo">
                {categorias.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="rotulo">Observações</label>
              <input name="obs" className="campo" />
            </div>
          </div>
          {tipo === "Poupança" && metas.length > 0 && (
            <div>
              <label className="rotulo">Guardar para a meta (opcional)</label>
              <select name="meta_id" className="campo" defaultValue="">
                <option value="">Nenhuma</option>
                {metas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="pago" defaultChecked className="w-4 h-4" /> Pago / Recebido
          </label>
        </>
      ) : (
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="rotulo">Cartão</label>
            <select name="cartao" className="campo">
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
          {t > 0 && n > 0 && (
            <p className="sm:col-span-3 text-sm text-gray-600">
              {n}x de {(t / n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}, uma em cada mês a partir do mês da compra.
            </p>
          )}
        </div>
      )}

      <button className="btn w-full sm:w-auto">Salvar</button>
    </form>
  );
}
