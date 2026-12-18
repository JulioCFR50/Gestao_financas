import { adicionarCartao, removerCartao, salvarCartao, salvarRenda } from "../acoes";
import { cartoes, codigoCartao, rendaConfigurada } from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Cartoes({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const [cards, renda] = await Promise.all([cartoes(), rendaConfigurada()]);
  const livres = cards.filter((c) => !c.banco);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">💳 Cadastro de cartões</h1>
      <p className="text-sm text-gray-600">
        O nome do banco aparece no painel, nas listas e no app. Nos lançamentos o cartão continua
        identificado pelo número (Cartão 01, 02…).
      </p>
      <p className="text-sm text-gray-600">
        <b>Dia de fechamento:</b> compras feitas até esse dia entram na fatura do mês; compras depois dele vão para a
        fatura do mês seguinte (vale também para a 1ª parcela das compras parceladas). Sem dia de fechamento, a compra
        entra na fatura do próprio mês. <b>Dia de vencimento:</b> o dia de pagar a fatura — usado para lembrar de
        cobrar quem te deve compras feitas no seu cartão (🤝 Cobranças).
      </p>

      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <form action={adicionarCartao} className="card p-4 flex flex-wrap items-end gap-3 border border-dashed border-[#b9dfc8]">
        <div className="flex-1 min-w-48">
          <label className="rotulo">➕ Novo cartão: nome do banco</label>
          <input name="banco" className="campo" placeholder="Ex.: Nubank, Inter, Mercado Pago" maxLength={40} />
        </div>
        <button className="btn">Adicionar cartão</button>
        {livres.length > 0 && (
          <p className="w-full text-xs text-gray-500">Dica: {livres.map((c) => codigoCartao(c.numero)).join(", ")} {livres.length > 1 ? "estão sem nome e podem ser usados" : "está sem nome e pode ser usado"} — é só preencher o banco abaixo, sem criar outro.</p>
        )}
      </form>

      <div className="grid md:grid-cols-2 gap-3">
        {cards.map((c) => (
          <form key={c.numero} id={`cartao-${c.numero}`} action={salvarCartao} className="card p-4 space-y-3 border-l-8" style={{ borderColor: c.cor }}>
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
                <label className="rotulo">Dia de vencimento</label>
                <input name="vencimento" type="number" min={1} max={31} defaultValue={c.vencimento ?? ""} className="campo" />
              </div>
              <div>
                <label className="rotulo">Cor</label>
                <input name="cor" type="color" defaultValue={c.cor} className="h-10 w-full rounded" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button className="btn">Salvar</button>
              {!c.banco && <button formAction={removerCartao} className="text-xs text-red-600 underline" title="Só remove se não houver lançamentos neste cartão">remover este cartão</button>}
            </div>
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
