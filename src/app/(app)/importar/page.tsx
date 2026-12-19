import ImportarCliente from "./ImportarCliente";
import { brl, cartoes, categorias, nomeCartao } from "@/lib/financas";
import { candidatosPagamentoFatura } from "@/lib/pagfatura";
import { marcarPagamentosFatura } from "./acoes";
import Dica from "@/components/Dica";

export const dynamic = "force-dynamic";

export default async function Importar() {
  const [cards, cats, cand] = await Promise.all([cartoes(), categorias(), candidatosPagamentoFatura().catch(() => [])]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">📥 Importar fatura ou extrato</h1>
        <p className="text-sm text-gray-600">
          Envie o arquivo exportado pelo banco, confira a prévia e confirme. Nada é gravado antes de você clicar em
          <b> Importar</b>. Lançamentos que já existem são detectados e ficam desmarcados.
        </p>
      </div>
      <ImportarCliente
        cartoes={cards.map((c) => ({ numero: c.numero, nome: nomeCartao(c) }))}
        categorias={cats.map((c) => c.nome)}
      />

      {cand.length > 0 && (
        <form action={marcarPagamentosFatura} id="faturas" className="card p-4 space-y-3 border-amber-300">
          <h2 className="font-semibold flex items-center gap-2">🔁 Pix que parecem pagamento de fatura ({cand.length})
            <Dica>Quando você paga a fatura do cartão com Pix, as compras já contam como gasto pela fatura. Se o Pix também contar, o gasto aparece em dobro. Marcado como Transferência, o Pix continua registrado (e no saldo do Bradesco), mas sai dos gastos.</Dica>
          </h2>
          <p className="text-sm text-gray-600">Estes Pix/débitos estão contando como gasto, mas têm o mesmo valor de uma fatura de cartão. Confira e marque os que são pagamento de fatura.</p>
          <table className="w-full text-sm">
            <tbody className="divide-y">
              {cand.map((c) => (
                <tr key={c.id}>
                  <td className="p-2 w-8"><input type="checkbox" name="id" value={c.id} defaultChecked={c.certeza || c.valor >= 100} /></td>
                  <td className="p-2 whitespace-nowrap">{c.data.split("-").reverse().join("/")}</td>
                  <td className="p-2">{c.descricao}<div className={`text-xs ${c.certeza ? "text-green-700" : "text-amber-700"}`}>{c.certeza ? "✔ " : "≈ "}{c.motivo}</div></td>
                  <td className="p-2 text-gray-500">{c.tipo}</td>
                  <td className="p-2 text-right whitespace-nowrap">{brl(c.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="btn">Marcar os escolhidos como 🔁 Transferência</button>
          <p className="text-xs text-gray-500">✔ = o pagamento aparece dentro da fatura importada (certeza). ≈ = só o valor bate com o total da fatura no site. Dica: importe de novo as faturas do Itaú/Mercado Pago — elas trazem os pagamentos e confirmam sozinhas.</p>
        </form>
      )}
    </div>
  );
}
