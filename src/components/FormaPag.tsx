import { codigoCartao, nomeCartao, ORIGEM_FORMA, type Cartao } from "@/lib/financas";

/** Etiqueta que mostra de onde saiu/entrou o dinheiro: cartão, conta Bradesco, Flash ou dinheiro. */
export default function FormaPag({ forma, cards }: { forma: string; cards: Cartao[] }) {
  const cartao = cards.find((c) => codigoCartao(c.numero) === forma);
  const o = ORIGEM_FORMA[forma];
  const [icone, titulo, detalhe, cor] = cartao
    ? ["💳", nomeCartao(cartao), "cartão de crédito", cartao.cor || "#374151"]
    : o ? [o.icone, o.onde, o.onde === forma ? "" : forma, o.cor] : ["•", forma || "—", "", "#6b7280"];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={detalhe ? `${titulo} · ${detalhe}` : titulo}>
      <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: cor }} />
      <span>{icone} {titulo}</span>
      {detalhe && <span className="text-xs text-gray-400">{detalhe === "cartão de crédito" ? "crédito" : detalhe}</span>}
    </span>
  );
}
