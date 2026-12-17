import ImportarCliente from "./ImportarCliente";
import { cartoes, categorias, nomeCartao } from "@/lib/financas";

export const dynamic = "force-dynamic";

export default async function Importar() {
  const [cards, cats] = await Promise.all([cartoes(), categorias()]);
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
    </div>
  );
}
