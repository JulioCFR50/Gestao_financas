import Link from "next/link";
import Dica from "@/components/Dica";
import FormaPag from "@/components/FormaPag";
import { brl } from "@/lib/financas";
import { hojeSP } from "@/lib/datas";
import { diasAte, listarCobrancas, mensagemCobranca, quandoVence, type Cobranca } from "@/lib/cobrancas";
import { alternarRecebido } from "../acoes";
import { statusLembretes } from "@/lib/lembretes";
import { testarLembrete } from "./acoes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cobranças · Gestão Julio Cesar" };

const dataBr = (d: string) => d.split("-").reverse().join("/");

export default async function Cobrancas({ searchParams }: { searchParams: Promise<{ ver?: string; ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const ver = sp.ver === "recebidos" || sp.ver === "todos" ? sp.ver : "pendentes";
  const hoje = hojeSP();
  const [todas, lembrete] = await Promise.all([listarCobrancas(), statusLembretes()]);
  const emailConfigurado = Boolean(process.env.BACKUP_URL && process.env.BACKUP_SEGREDO);
  const lista = todas.filter((c) => (ver === "pendentes" ? !c.recebido : ver === "recebidos" ? c.recebido : true));
  const pendentes = todas.filter((c) => !c.recebido);
  const pessoas = [...new Set(lista.map((c) => c.pessoa))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const totalPendente = pendentes.reduce((t, c) => t + c.valor, 0);
  const atrasado = pendentes.filter((c) => diasAte(c.vencimento, hoje) < 0).reduce((t, c) => t + c.valor, 0);
  const cards = todas.map((c) => c.cartao).filter(Boolean).filter((c, i, a) => a.findIndex((x) => x!.numero === c!.numero) === i) as NonNullable<Cobranca["cartao"]>[];
  const semVencimento = cards.filter((c) => !c.vencimento);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">🤝 Cobranças
          <Dica>Compras que você fez (no cartão ou não) para outras pessoas. Ao lançar, preencha “Comprei para outra pessoa?”. Cada parcela aparece aqui com o dia em que a fatura do cartão vence, e o painel avisa <b>um dia antes</b> e <b>no dia</b> para você cobrar. Quando a pessoa pagar, toque em “Recebi”.</Dica></h1>
        <p className="text-sm text-gray-600">Quem te deve compras feitas no seu cartão, e até quando.</p>
      </div>

      <section className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="card p-3"><div className="text-xs text-gray-500">A receber (tudo)</div><div className="text-xl font-bold">{brl(totalPendente)}</div></div>
        <div className="card p-3"><div className="text-xs text-gray-500">Vencido, sem pagar</div><div className={`text-xl font-bold ${atrasado > 0 ? "text-red-700" : ""}`}>{brl(atrasado)}</div></div>
        <div className="card p-3 col-span-2 md:col-span-1"><div className="text-xs text-gray-500">Pessoas com valor em aberto</div><div className="text-xl font-bold">{new Set(pendentes.map((c) => c.pessoa)).size}</div></div>
      </section>

      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <details className="card p-3 text-sm">
        <summary className="cursor-pointer select-none">📧 Lembrete por e-mail: {!emailConfigurado ? <span className="text-amber-700">configure o backup no Google Drive primeiro</span>
          : lembrete ? <span className={lembrete.ok ? "text-green-700" : "text-red-700"}>{lembrete.msg}</span> : "ativo (o primeiro sai amanhã às 6h)"}</summary>
        <div className="mt-2 space-y-2 text-gray-700">
          <p>Todo dia às 6h o site confere as cobranças e, se alguma vence <b>amanhã</b> ou <b>hoje</b> (ou já venceu — lembra a cada 3 dias), manda um e-mail para o seu Gmail com as pessoas, os valores e o botão de cobrar no WhatsApp.</p>
          {emailConfigurado && <form action={testarLembrete}><button className="btn-sec">📧 Enviar um e-mail de teste agora</button></form>}
          {lembrete?.msg.includes("versão 3") && <p className="text-amber-800">O script do Google precisa ser atualizado para a versão 3 (que envia e-mails).</p>}
        </div>
      </details>

      {semVencimento.length > 0 && (
        <p className="card p-3 text-sm bg-amber-50 border border-amber-200">⚠️ Cadastre o <b>dia de vencimento</b> de {semVencimento.map((c) => c.banco || `Cartão ${c.numero}`).join(", ")} em{" "}
          <Link href="/cartoes" className="underline">Cartões</Link>. Sem ele, o site estima o vencimento em 7 dias depois do fechamento.</p>
      )}

      <nav className="flex gap-2 text-sm">
        {(["pendentes", "recebidos", "todos"] as const).map((v) => (
          <Link key={v} href={`/cobrancas?ver=${v}`} className={`px-3 py-1.5 rounded-full border ${ver === v ? "bg-[#147a3d] text-white border-transparent" : "bg-white"}`}>
            {v === "pendentes" ? "A receber" : v === "recebidos" ? "Já recebidos" : "Todos"}
          </Link>
        ))}
      </nav>

      {todas.length === 0 && (
        <div className="card p-5 text-sm text-gray-600 space-y-2">
          <p>Nenhuma compra para outra pessoa ainda.</p>
          <p>Em <Link href="/lancamentos" className="underline text-[#147a3d]">Lançamentos</Link>, ao lançar uma compra (à vista ou parcelada), preencha o campo <b>“🤝 Comprei para outra pessoa?”</b> com o nome de quem vai te pagar.</p>
        </div>
      )}
      {todas.length > 0 && lista.length === 0 && <p className="card p-4 text-gray-500">Nada aqui. {ver === "pendentes" && "Ninguém te deve nada no momento. 🎉"}</p>}

      {pessoas.map((pessoa) => {
        const itens = lista.filter((c) => c.pessoa === pessoa);
        const abertos = itens.filter((c) => !c.recebido);
        // para cobrar agora: o que já venceu + o que vence nos próximos 10 dias (as parcelas dos meses seguintes ficam para depois)
        const cobrar = abertos.filter((c) => diasAte(c.vencimento, hoje) <= 10);
        const total = abertos.reduce((t, c) => t + c.valor, 0);
        return (
          <section key={pessoa} className="card overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 pb-1">
              <h2 className="font-semibold text-lg">🤝 {pessoa} {total > 0 && <span className="text-sm font-normal text-gray-500">deve {brl(total)}</span>}</h2>
              {cobrar.length > 0 && (
                <a href={`https://wa.me/?text=${encodeURIComponent(mensagemCobranca(pessoa, cobrar))}`} target="_blank" rel="noopener"
                  className="btn !bg-[#25d366] hover:!bg-[#1ebe5b] text-sm">📲 Cobrar no WhatsApp ({brl(cobrar.reduce((t, c) => t + c.valor, 0))})</a>
              )}
            </div>
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b">
                <tr><th className="p-3">Vencimento</th><th className="p-3">Compra</th><th className="p-3">Onde</th><th className="p-3 text-right">Valor</th><th className="p-3"></th></tr>
              </thead>
              <tbody className="divide-y">
                {itens.map((c) => {
                  const d = diasAte(c.vencimento, hoje);
                  const cor = c.recebido ? "text-gray-400" : d < 0 ? "text-red-700 font-semibold" : d <= 1 ? "text-amber-700 font-semibold" : "";
                  return (
                    <tr key={c.chave} className={c.recebido ? "bg-gray-50" : ""}>
                      <td className={`p-3 whitespace-nowrap ${cor}`}>{dataBr(c.vencimento)}
                        <div className="text-xs font-normal">{c.recebido ? `✅ recebido em ${dataBr(c.recebido)}` : quandoVence(c.vencimento, hoje)}</div></td>
                      <td className="p-3">{c.descricao}{c.parcelas > 1 && <span className="text-gray-500"> · parcela {c.parcela}/{c.parcelas}</span>}
                        <div className="text-xs text-gray-400">compra em {dataBr(c.dataCompra)}</div></td>
                      <td className="p-3"><FormaPag forma={c.forma} cards={cards} /></td>
                      <td className="p-3 text-right whitespace-nowrap font-medium">{brl(c.valor)}</td>
                      <td className="p-3 text-right">
                        <form action={alternarRecebido}>
                          <input type="hidden" name="origem" value={c.origem} /><input type="hidden" name="ref" value={c.ref} /><input type="hidden" name="parcela" value={c.parcela} />
                          <button className={c.recebido ? "text-xs text-gray-500 underline" : "btn-sec !py-1 !px-2 text-xs whitespace-nowrap"}>{c.recebido ? "desfazer" : "✅ Recebi"}</button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
