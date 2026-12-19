import Link from "next/link";
import { cookies } from "next/headers";
import Dica from "@/components/Dica";
import { alternarGuia } from "./guia-acoes";
import {
  brl, chaveMes, codigoCartao, dadosDoMes, ehGasto, lerMes, MESES, mesVizinho, metas, orcamentos, progressoGuia, projecaoVariaveis, saldosContas,
  rendaConfigurada, resumo,
} from "@/lib/financas";
import { statusBackup } from "@/lib/backup";
import { diasAte, listarCobrancas } from "@/lib/cobrancas";
import { hojeSP } from "@/lib/datas";

type Alerta = { nivel: "perigo" | "atencao" | "info"; texto: string; link?: string };

const CORES_ALERTA = {
  perigo: "bg-red-50 border-red-300 text-red-800",
  atencao: "bg-amber-50 border-amber-300 text-amber-900",
  info: "bg-blue-50 border-blue-200 text-blue-900",
};

/** Período de compras que entra na fatura do mês: do dia seguinte ao fechamento do mês anterior até o fechamento. */
function periodoFatura(ano: number, mes: number, fech: number) {
  const ant = new Date(ano, mes - 2, 1);
  const ultimoAnt = new Date(ano, mes - 1, 0).getDate();
  const ultimo = new Date(ano, mes, 0).getDate();
  const iniDia = Math.min(fech + 1, ultimoAnt + 1);
  const ini = iniDia > ultimoAnt ? `01/${String(mes).padStart(2, "0")}` : `${String(iniDia).padStart(2, "0")}/${String(ant.getMonth() + 1).padStart(2, "0")}`;
  return `${ini} a ${String(Math.min(fech, ultimo)).padStart(2, "0")}/${String(mes).padStart(2, "0")}`;
}

export const dynamic = "force-dynamic";

function Kpi({ titulo, valor, cor, icone, dica }: { titulo: string; valor: number; cor: string; icone: string; dica: React.ReactNode }) {
  return (
    <div className="rounded-2xl p-3 sm:p-4 text-white shadow min-w-0" style={{ background: cor }}>
      <div className="text-sm opacity-90 flex items-center gap-1.5">{icone} {titulo} <span className="text-gray-800"><Dica>{dica}</Dica></span></div>
      <div className="text-lg sm:text-2xl font-bold mt-1 font-mono truncate">{brl(valor)}</div>
    </div>
  );
}

export default async function Painel({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const { ano, mes } = lerMes(m);
  const [{ cards, lanc: soLanc, parc, todos, fixosMes, naFatura }, renda, listaMetas, limites, passos, jar, saldos, bk, cobrancas] = await Promise.all([
    dadosDoMes(ano, mes), rendaConfigurada(), metas(), orcamentos(), progressoGuia(), cookies(), saldosContas(), statusBackup(), listarCobrancas(),
  ]);
  const guiaOculto = jar.get("guia")?.value === "oculto";
  const feitos = passos.filter((p) => p.feito).length;
  const r = resumo(todos, parc, cards, naFatura);

  // ---------- Alertas ----------
  const hojeTxt = hojeSP();
  const hoje = lerMes();
  const ehMesAtual = hoje.ano === ano && hoje.mes === mes;
  const diaHoje = Number(hojeTxt.slice(8, 10));
  const mesTxt = chaveMes(ano, mes);
  const alertas: Alerta[] = [];
  // 🤝 compras para outras pessoas: avisa no dia anterior e no dia do vencimento da fatura, e quando já venceu
  {
    const abertas = cobrancas.filter((c) => !c.recebido);
    const porPessoa = (f: (d: number) => boolean) => {
      const m = new Map<string, { total: number; venc: string; onde: string }>();
      for (const c of abertas) {
        const d = diasAte(c.vencimento, hojeTxt);
        if (!f(d)) continue;
        const x = m.get(c.pessoa) ?? { total: 0, venc: c.vencimento, onde: c.cartao?.banco || "cartão" };
        x.total += c.valor; if (c.vencimento < x.venc) x.venc = c.vencimento;
        m.set(c.pessoa, x);
      }
      return [...m.entries()];
    };
    for (const [p, x] of porPessoa((d) => d < 0))
      alertas.push({ nivel: "perigo", texto: `🤝 ${p} está te devendo ${brl(x.total)} (venceu em ${x.venc.slice(8, 10)}/${x.venc.slice(5, 7)}).`, link: "/cobrancas" });
    for (const [p, x] of porPessoa((d) => d === 0))
      alertas.push({ nivel: "atencao", texto: `🤝 Hoje vence a fatura do ${x.onde}: cobre ${p} — ${brl(x.total)}.`, link: "/cobrancas" });
    for (const [p, x] of porPessoa((d) => d === 1))
      alertas.push({ nivel: "atencao", texto: `🤝 Amanhã vence a fatura do ${x.onde}: cobre ${p} — ${brl(x.total)}.`, link: "/cobrancas" });
  }
  // backup: avisa se não houve nenhum (automático com sucesso ou baixado) nos últimos 14 dias
  const ultBackup = Math.max(bk.auto?.ok ? Date.parse(bk.auto.quando) : 0, bk.baixado ? Date.parse(bk.baixado) : 0);
  if (bk.auto && !bk.auto.ok) alertas.push({ nivel: "atencao", texto: `O backup automático falhou: ${bk.auto.msg}`, link: "/backup" });
  else if (Date.now() - ultBackup > 14 * 86400000)
    alertas.push({ nivel: "info", texto: ultBackup ? "Faz mais de 2 semanas sem backup dos seus dados." : "Você ainda não tem backup dos seus dados.", link: "/backup" });
  for (const c of r.faturas) {
    if (c.limite > 0 && c.fatura >= c.limite) alertas.push({ nivel: "perigo", texto: `${c.banco || codigoCartao(c.numero)}: fatura de ${brl(c.fatura)} passou do limite de ${brl(c.limite)}.` });
    else if (c.limite > 0 && c.usoPct >= 80) alertas.push({ nivel: "atencao", texto: `${c.banco || codigoCartao(c.numero)}: ${c.usoPct.toFixed(0)}% do limite já usado nesta fatura.` });
  }
  if (r.entradas > 0 && r.termometro > 100) alertas.push({ nivel: "perigo", texto: `As saídas (${brl(r.saidas)}) passaram das entradas (${brl(r.entradas)}).` });
  else if (r.saldo < 0) alertas.push({ nivel: "perigo", texto: `Saldo do mês negativo: ${brl(r.saldo)}.` });
  if (mesTxt <= hojeTxt.slice(0, 7)) {
    const vencidos = [...fixosMes, ...soLanc].filter((l) => !l.pago && l.data < hojeTxt);
    const despesas = vencidos.filter((l) => ehGasto(l.tipo));
    const receitas = vencidos.filter((l) => l.tipo === "Renda");
    if (despesas.length) alertas.push({ nivel: "atencao", link: `/lancamentos?m=${mesTxt}`,
      texto: `${despesas.length} conta(s) vencida(s) ainda não marcada(s) como paga(s): ${despesas.slice(0, 3).map((l) => l.descricao).join(", ")}${despesas.length > 3 ? "…" : ""} (${brl(despesas.reduce((s, l) => s + l.valor, 0))}).` });
    if (receitas.length) alertas.push({ nivel: "info", link: `/lancamentos?m=${mesTxt}`,
      texto: `${receitas.length} entrada(s) prevista(s) ainda não marcada(s) como recebida(s): ${receitas.map((l) => l.descricao).slice(0, 3).join(", ")}.` });
  }
  for (const [cat, v] of r.porCategoria) {
    const lim = limites.get(cat);
    if (!lim) continue;
    if (v > lim) alertas.push({ nivel: "perigo", link: `/orcamento?m=${mesTxt}`, texto: `Orçamento de ${cat} estourado: ${brl(v)} de ${brl(lim)} (passou ${brl(v - lim)}).` });
    else if (v >= lim * 0.9) alertas.push({ nivel: "atencao", link: `/orcamento?m=${mesTxt}`, texto: `${cat}: ${((v / lim) * 100).toFixed(0)}% do orçamento usado (resta ${brl(lim - v)}).` });
  }
  const diasNoMesAtual = new Date(ano, mes, 0).getDate();
  const projecao = ehMesAtual ? projecaoVariaveis(todos, diaHoje, diasNoMesAtual) : null;
  const pv = r.previsao;
  if (ehMesAtual) {
    for (const c of cards) {
      if (!c.fechamento) continue;
      const falta = c.fechamento - diaHoje;
      if (falta >= 0 && falta <= 3) alertas.push({ nivel: "info", texto: `${c.banco || codigoCartao(c.numero)} fecha ${falta === 0 ? "hoje" : `em ${falta} dia(s)`} (dia ${c.fechamento}). Compras depois disso vão para a fatura do mês seguinte.` });
    }
    for (const m of listaMetas) {
      if (!m.prazo || m.poupado >= m.valor_alvo) continue;
      const dias = Math.round((new Date(m.prazo).getTime() - new Date(hojeTxt).getTime()) / 86400000);
      if (dias >= 0 && dias <= 60) alertas.push({ nivel: "atencao", link: "/metas", texto: `Meta "${m.nome}" vence em ${dias} dia(s) e faltam ${brl(m.valor_alvo - m.poupado)}.` });
    }
  }
  const maxDia = Math.max(1, ...r.porDia);
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const termo = Math.min(100, r.termometro);
  const corTermo = r.termometro <= 70 ? "#16a34a" : r.termometro <= 100 ? "#f59e0b" : "#dc2626";
  const status = r.entradas === 0 ? "Lance suas entradas do mês" : r.termometro <= 70 ? "No azul 💚" : r.termometro <= 100 ? "Atenção ⚠️" : "No vermelho 🔴";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/?m=${mesVizinho(ano, mes, -1)}`} className="btn-sec" title="Mês anterior">◀</Link>
        <h1 className="text-2xl font-bold flex-1 text-center">
          {MESES[mes - 1]} {ano}{" "}
          <Dica>Este é o resumo de um mês. Use ◀ e ▶ para ver outros meses: tudo aqui embaixo muda junto. O mês dos cartões é o mês da FATURA (o que você paga neste mês). <Link href="/ajuda#painel">Entenda o painel</Link></Dica>
        </h1>
        <Link href={`/?m=${mesVizinho(ano, mes, 1)}`} className="btn-sec" title="Próximo mês">▶</Link>
      </div>

      {!guiaOculto && feitos < passos.length && (
        <section className="card p-4 border border-[#b9dfc8]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">🚀 Primeiros passos <span className="text-sm font-normal text-gray-500">— {feitos} de {passos.length} feitos</span></h2>
              <p className="text-xs text-gray-500">Cada passo some sozinho quando você conclui. Dúvidas? Veja o <Link href="/ajuda" className="underline text-[#147a3d]">guia completo</Link>.</p>
            </div>
            <form action={alternarGuia}><input type="hidden" name="acao" value="ocultar" /><input type="hidden" name="voltar" value={`/?m=${mesTxt}`} />
              <button className="text-xs text-gray-500 underline">esconder</button></form>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className="h-full bg-[#147a3d]" style={{ width: `${(feitos / passos.length) * 100}%` }} /></div>
          <ol className="mt-3 grid sm:grid-cols-2 gap-2">
            {passos.map((p, i) => (
              <li key={p.chave} className={`rounded-xl border p-3 text-sm ${p.feito ? "bg-gray-50 text-gray-400" : "bg-white"}`}>
                <div className="font-medium">{p.feito ? "✅" : `${i + 1}.`} {p.feito ? <s>{p.titulo}</s> : <Link href={p.link} className="text-[#147a3d] underline">{p.titulo}</Link>}</div>
                {!p.feito && <p className="text-xs text-gray-600 mt-0.5">{p.texto}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {alertas.length > 0 && (
        <section className="space-y-2">
          <div className="text-xs text-gray-500 flex items-center gap-1.5">Avisos do mês <Dica>O site avisa sozinho: 🔴 problema (limite do cartão ou orçamento estourado, saldo negativo), ⚠️ atenção (conta vencida sem "pago", 90% do orçamento, meta perto do prazo) e ℹ️ informação (cartão fechando nos próximos dias, salário previsto ainda não marcado como recebido). Clique em "ver" para ir direto ao lugar.</Dica></div>
          {alertas.map((a, i) => (
            <div key={i} className={`border rounded-xl px-4 py-2 text-sm flex items-center gap-2 ${CORES_ALERTA[a.nivel]}`}>
              <span>{a.nivel === "perigo" ? "🔴" : a.nivel === "atencao" ? "⚠️" : "ℹ️"}</span>
              <span className="flex-1">{a.texto}</span>
              {a.link && <Link href={a.link} className="underline whitespace-nowrap">ver</Link>}
            </div>
          ))}
        </section>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi titulo="Entradas do mês" valor={r.entradas} cor="linear-gradient(135deg,#22a06b,#16794c)" icone="⬆️"
          dica={<>Tudo do tipo <b>Renda</b> neste mês: salário, adiantamento, Pix recebido, crédito do Flash… Inclui os fixos de renda, recebidos ou não.</>} />
        <Kpi titulo="Saídas do mês" valor={r.saidas} cor="linear-gradient(135deg,#e5484d,#b4282e)" icone="⬇️"
          dica={<><b>Necessidades + Desejos</b> do mês (Pix, débito, dinheiro, compras à vista no cartão e fixos) <b>+ as parcelas do cartão</b> que caem neste mês. Poupança não entra aqui.</>} />
        <Kpi titulo="Total investido" valor={r.investido} cor="linear-gradient(135deg,#4b86b4,#2f5f8a)" icone="🐷"
          dica={<>Lançamentos do tipo <b>Poupança</b> no mês (guardado, aplicado, depósito em meta). É dinheiro que saiu da conta mas continua seu.</>} />
        <Kpi titulo="Saldo do mês" valor={r.saldo} cor="linear-gradient(135deg,#3a3f4b,#1f232b)" icone="💲"
          dica={<><b>Entradas − Saídas − Investido.</b> Positivo: sobrou dinheiro no mês. Negativo: gastou mais do que entrou.</>} />
      </section>

      {saldos.some((x) => x.atual != null) && (
        <section className="card px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
          <span className="text-gray-500 flex items-center gap-1.5">💰 Saldo nas contas agora
            <Dica>Dinheiro que está em cada conta hoje: o saldo do último extrato importado (ou ajustado à mão em Lançamentos) + o que foi lançado nela depois. É diferente de “Entradas do mês”, que soma só o que entrou neste mês.</Dica></span>
          {saldos.filter((x) => x.atual != null).map((x) => (
            <Link key={x.conta} href={`/lancamentos?onde=${x.conta}#lista`} className="hover:underline">
              {x.icone} {x.nome} <b className={x.atual! < 0 ? "text-red-700" : "text-green-700"}>{brl(x.atual!)}</b>
            </Link>
          ))}
        </section>
      )}

      <section className="card p-4">
        <div className="flex flex-wrap justify-between items-baseline gap-2">
          <h2 className="font-semibold flex items-center gap-1.5">🔮 Previsão do mês <Dica>Mostra como o mês vai terminar. <b>Recebido / Pago</b> = o que está marcado como pago. <b>A receber / A pagar</b> = o que ainda falta (fixos e lançamentos sem "pago"). <b>Saldo previsto</b> = recebido + a receber − pago − a pagar − parcelas do cartão. Marque o "pago" em Lançamentos para a previsão ficar certa.</Dica></h2>
          <span className="text-xs text-gray-500">baseada no que está marcado como pago / recebido</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mt-3 text-sm">
          <div><div className="text-gray-500">Recebido</div><div className="font-semibold text-green-700">{brl(pv.recebido)}</div></div>
          <div><div className="text-gray-500">A receber</div><div className="font-semibold">{brl(pv.aReceber)}</div></div>
          <div><div className="text-gray-500">Pago</div><div className="font-semibold text-red-700">{brl(pv.pago)}</div></div>
          <div><div className="text-gray-500">A pagar</div><div className="font-semibold">{brl(pv.aPagar)}</div></div>
          <div><div className="text-gray-500">Parcelas do cartão</div><div className="font-semibold">{brl(pv.parcelas)}</div></div>
          <div className="rounded-lg bg-gray-50 p-2 -m-2 md:m-0">
            <div className="text-gray-500">Saldo previsto no fim</div>
            <div className={`font-bold text-base ${pv.saldoPrevisto < 0 ? "text-red-600" : "text-green-700"}`}>{brl(pv.saldoPrevisto)}</div>
          </div>
        </div>
        {(() => {
          // o que os amigos te devem com vencimento neste mês: entra como dinheiro que vai voltar
          const amigos = cobrancas.filter((c) => !c.recebido && c.vencimento.slice(0, 7) === mesTxt).reduce((t, c) => t + c.valor, 0);
          return amigos > 0 ? (
            <p className="text-sm mt-3">🤝 Amigos te devem <b>{brl(amigos)}</b> com vencimento neste mês →{" "}
              saldo previsto contando com isso: <b className={pv.saldoPrevisto + amigos < 0 ? "text-red-600" : "text-green-700"}>{brl(pv.saldoPrevisto + amigos)}</b>{" "}
              <Link href="/cobrancas" className="underline text-gray-500 text-xs">ver cobranças</Link></p>
          ) : null;
        })()}
        {projecao !== null && projecao > 0 && (
          <p className="text-xs text-gray-600 mt-3">
            📈 No ritmo atual, seus gastos variáveis (sem os fixos) devem fechar o mês em torno de <b>{brl(projecao)}</b>.
          </p>
        )}
      </section>

      <section className="grid lg:grid-cols-3 gap-3">
        <div className="card p-4">
          <h2 className="font-semibold flex items-center gap-1.5">🌡️ Termômetro financeiro <Dica>Quanto das suas entradas já foi gasto. Até 70% 💚 tranquilo; de 70% a 100% ⚠️ atenção; acima de 100% 🔴 gastou mais do que entrou. "Renda configurada" é o valor de referência que você define em Cartões.</Dica></h2>
          <p className="text-xs text-gray-500">% das entradas que já saiu</p>
          <div className="mt-4 h-4 rounded-full bg-gray-200 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${termo}%`, background: corTermo }} />
          </div>
          <div className="flex justify-between mt-2 text-sm">
            <span className="font-bold" style={{ color: corTermo }}>{r.termometro.toFixed(1)}%</span>
            <span>{status}</span>
          </div>
          <dl className="mt-4 text-sm space-y-1">
            <div className="flex justify-between"><dt>Necessidades</dt><dd>{brl(r.necessidades)}</dd></div>
            <div className="flex justify-between"><dt>Desejos</dt><dd>{brl(r.desejos)}</dd></div>
            <div className="flex justify-between"><dt>Parcelas no cartão</dt><dd>{brl(r.totalParcelas)}</dd></div>
            <div className="flex justify-between text-gray-500"><dt>Renda configurada</dt><dd>{brl(renda)}</dd></div>
          </dl>
        </div>

        <div className="card p-4 lg:col-span-2 min-w-0 overflow-hidden">
          <h2 className="font-semibold flex items-center gap-1.5">📅 Gastos diários <Dica direita>Cada barra é um dia do mês: a altura é quanto você gastou naquele dia (à vista, Pix, débito e compras no cartão pela data da compra). Passe o dedo/mouse na barra para ver o valor.</Dica></h2>
          <div className="mt-4 flex items-end gap-[3px] h-40">
            {r.porDia.slice(0, diasNoMes).map((v, i) => (
              <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={`Dia ${i + 1}: ${brl(v)}`}>
                <div className="w-full rounded-t bg-[#3048b8]" style={{ height: `${(v / maxDia) * 100}%`, minHeight: v > 0 ? 3 : 0 }} />
              </div>
            ))}
          </div>
          <div className="flex gap-[3px] text-[9px] text-gray-500 mt-1">
            {Array.from({ length: diasNoMes }, (_, i) => (
              <span key={i} className="flex-1 text-center min-w-0">
                <span className={(i + 1) % 5 === 0 || i === 0 ? "" : "hidden sm:inline"}>{i + 1}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="font-semibold mb-2 flex items-center gap-1.5">💳 Cartões <Dica>Valor de cada <b>fatura que você paga neste mês</b>: compras do período mostrado no cartão (do dia seguinte ao fechamento anterior até o fechamento) + as parcelas que caem nela. A barra branca é quanto do limite essa fatura usa. Se o valor não bater com o banco, confira o dia de fechamento em Cartões ou importe a fatura.</Dica></h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {r.faturas.map((c) => (
            <div key={c.numero} className="rounded-2xl p-4 text-white shadow-lg relative overflow-hidden" style={{ background: c.cor }}>
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-xl">{c.banco || codigoCartao(c.numero)}</div>
                  <div className="text-xs opacity-80">{codigoCartao(c.numero)}{c.fechamento ? ` · fecha dia ${c.fechamento}` : ""}</div>
                  {c.fechamento && <div className="text-[11px] opacity-75">compras de {periodoFatura(ano, mes, c.fechamento)}</div>}
                </div>
                <div className="flex">
                  <span className="w-7 h-7 rounded-full bg-[#eb001b]" />
                  <span className="w-7 h-7 rounded-full bg-[#f79e1b] -ml-3 opacity-90" />
                </div>
              </div>
              <div className="mt-3 text-xs opacity-85">Fatura de {MESES[mes - 1].toLowerCase()}</div>
              <div className="text-2xl font-bold">{brl(c.fatura)}</div>
              {c.limite > 0 && (
                <>
                  <div className="mt-3 h-2 rounded-full bg-white/25 overflow-hidden">
                    <div className="h-full bg-white" style={{ width: `${c.usoPct}%` }} />
                  </div>
                  <div className="text-xs mt-1 opacity-85">{c.usoPct.toFixed(0)}% de {brl(c.limite)} usado</div>
                </>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="grid lg:grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold flex items-center gap-1.5">🏷️ Gastos por categoria <Dica>Onde o dinheiro foi neste mês, do maior para o menor (inclui as parcelas do cartão). Com limite definido em Orçamento, a barra fica 🟢 até 90%, 🟡 de 90% a 100% e 🔴 quando estoura.</Dica></h2>
            <Link href={`/orcamento?m=${chaveMes(ano, mes)}`} className="text-sm text-[#147a3d]">orçamento →</Link>
          </div>
          {r.porCategoria.length === 0 && <p className="text-sm text-gray-500 mt-2">Nenhum gasto neste mês.</p>}
          <ul className="mt-2 space-y-2">
            {r.porCategoria.map(([cat, v]) => {
              const lim = limites.get(cat);
              const pct = lim ? (v / lim) * 100 : (v / r.porCategoria[0][1]) * 100;
              const cor = !lim ? "#147a3d" : pct >= 100 ? "#dc2626" : pct >= 90 ? "#f59e0b" : "#16a34a";
              return (
                <li key={cat} className="text-sm">
                  <div className="flex justify-between">
                    <span>{cat}</span>
                    <span>{brl(v)}{lim ? <span className="text-gray-400"> / {brl(lim)}</span> : null}</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded"><div className="h-full rounded" style={{ width: `${Math.min(100, pct)}%`, background: cor }} /></div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="card p-4">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold flex items-center gap-1.5">🧾 Últimos lançamentos <Dica direita>Os 8 lançamentos mais recentes do mês (sem os fixos). Para lançar, editar, excluir ou marcar como pago, vá em "ver todos / lançar".</Dica></h2>
            <Link href={`/lancamentos?m=${chaveMes(ano, mes)}`} className="text-sm text-[#147a3d]">ver todos / lançar →</Link>
          </div>
          <ul className="mt-2 divide-y">
            {soLanc.slice(0, 8).map((l) => (
              <li key={l.id} className="py-2 flex justify-between text-sm">
                <span>{l.data.slice(8, 10)}/{l.data.slice(5, 7)} · {l.descricao}<span className="text-gray-400"> · {l.tipo}</span></span>
                <span className={l.tipo === "Renda" ? "text-green-700" : ""}>{l.tipo === "Renda" ? "+" : "-"}{brl(l.valor)}</span>
              </li>
            ))}
            {soLanc.length === 0 && <li className="py-2 text-sm text-gray-500">Nenhum lançamento neste mês.</li>}
          </ul>
        </div>
      </section>

      {guiaOculto && feitos < passos.length && (
        <form action={alternarGuia} className="text-center"><input type="hidden" name="acao" value="mostrar" />
          <button className="text-xs text-gray-500 underline">mostrar os primeiros passos ({feitos} de {passos.length})</button></form>
      )}
    </div>
  );
}
