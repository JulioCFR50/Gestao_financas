import { salvarCartao, salvarRenda } from "../acoes";
import { cartoes, codigoCartao, rendaConfigurada } from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Cartoes() {
  const [cards, renda] = await Promise.all([cartoes(), rendaConfigurada()]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">💳 Cadastro de cartões</h1>
      <p className="text-sm text-gray-600">
        O nome do banco aparece no painel, nas listas e no app. Nos lançamentos o cartão continua
        identificado pelo número (Cartão 01 a 06).
      </p>

      <div className="grid md:grid-cols-2 gap-3">
        {cards.map((c) => (
          <form key={c.numero} action={salvarCartao} className="card p-4 space-y-3 border-l-8" style={{ borderColor: c.cor }}>
            <input type="hidden" name="numero" value={c.numero} />
            <h2 className="font-semibold">{codigoCartao(c.numero)}</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="rotulo">Banco do cartão</label>
                <input name="banco" defaultValue={c.banco} className="campo" placeholder="Ex.: Nubank" />
              </div>
              <div>
                <label className="rotulo">Limite total (R$)</label>
                <input name="limite" defaultValue={c.limite ? c.limite.toFixed(2).replace(".", ",") : ""} inputMode="decimal" className="campo" />
              </div>
              <div>
                <label className="rotulo">Dia de fechamento</label>
                <input name="fechamento" type="number" min={1} max={31} defaultValue={c.fechamento ?? ""} className="campo" />
              </div>
              <div>
                <label className="rotulo">Cor</label>
                <input name="cor" type="color" defaultValue={c.cor} className="h-10 w-full rounded" />
              </div>
            </div>
            <button className="btn">Salvar</button>
          </form>
        ))}
      </div>

      <form action={salvarRenda} className="card p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-48">
          <label className="rotulo">Renda mensal configurada (R$)</label>
          <input name="renda" defaultValue={renda.toFixed(2).replace(".", ",")} inputMode="decimal" className="campo" />
        </div>
        <button className="btn">Salvar renda</button>
      </form>
    </div>
  );
}
