"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirLogin } from "@/lib/auth";
import { q } from "@/lib/db";
import { gravarLancamento } from "@/lib/financas";
import { hojeSP } from "@/lib/datas";

function num(v: FormDataEntryValue | null) {
  let s = String(v ?? "").replace("R$", "").replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}

export async function lancar(form: FormData) {
  await exigirLogin();
  const data = String(form.get("data") ?? "");
  const id = form.get("id");
  const volta = `/lancamentos?m=${data.slice(0, 7)}`;
  try {
    const modo = String(form.get("modo") ?? "variavel");
    const r = await gravarLancamento(
      modo === "parcelado"
        ? { id, modo, data, descricao: form.get("descricao"), cartao: form.get("cartao"), categoria: form.get("categoria"),
            valorTotal: num(form.get("valorTotal")), parcelas: form.get("parcelas"), terceiro: form.get("terceiro") }
        : { id, modo, data, descricao: form.get("descricao"), tipo: form.get("tipo"), valor: num(form.get("valor")),
            categoria: form.get("categoria"), forma: form.get("forma"), pago: form.get("pago") === "on",
            obs: form.get("obs"), meta_id: form.get("meta_id"), terceiro: form.get("terceiro"), competencia: form.get("competencia") },
      "site"
    );
    revalidatePath("/");
    const voltar = String(form.get("voltar") ?? "");
    if (voltar.startsWith("/busca")) redirect(`${voltar}${voltar.includes("?") ? "&" : "?"}ok=${encodeURIComponent(r.msg)}`);
    redirect(`${volta}&ok=${encodeURIComponent(r.msg)}`);
  } catch (e: any) {
    if (e?.digest?.startsWith?.("NEXT_REDIRECT")) throw e;
    redirect(`${volta}&erro=${encodeURIComponent(e.message ?? "Erro ao salvar")}`);
  }
}

export async function excluirLancamento(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM lancamentos WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/lancamentos");
  revalidatePath("/");
}

export async function excluirParcelado(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM parcelados WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/lancamentos");
  revalidatePath("/");
}

export async function alternarPago(form: FormData) {
  await exigirLogin();
  await q(`UPDATE lancamentos SET pago = NOT pago WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/lancamentos");
}

export async function salvarCartao(form: FormData) {
  await exigirLogin();
  const fech = Number(form.get("fechamento"));
  const venc = Number(form.get("vencimento"));
  await q(`UPDATE cartoes SET banco=$2, limite=$3, fechamento=$4, cor=$5, vencimento=$6 WHERE numero=$1`, [
    Number(form.get("numero")),
    String(form.get("banco") ?? "").trim(),
    num(form.get("limite")) || 0,
    fech >= 1 && fech <= 31 ? fech : null,
    /^#[0-9a-fA-F]{6}$/.test(String(form.get("cor"))) ? String(form.get("cor")) : "#444444",
    venc >= 1 && venc <= 31 ? venc : null,
  ]);
  revalidatePath("/cartoes");
  revalidatePath("/");
}

export async function salvarRenda(form: FormData) {
  await exigirLogin();
  await q(`INSERT INTO config (chave, valor) VALUES ('renda_mensal', $1)
           ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [String(num(form.get("renda")) || 0)]);
  revalidatePath("/");
  revalidatePath("/cartoes");
}

/** Emoji sugerido para uma categoria escrita sem emoji (ex.: "Internet" → "🌐 Internet"). */
const EMOJIS: [RegExp, string][] = [
  [/internet|wi-?fi|telefone|celular|claro|vivo|tim\b/, "🌐"], [/luz|energia/, "💡"], [/agua/, "💧"], [/gas\b|botij/, "🔥"],
  [/aluguel|moradia|casa|condom/, "🏠"], [/mercado|supermerc|feira/, "🛒"], [/farm|remedio|saude|medic/, "💊"],
  [/academia|esporte|treino/, "🏋️"], [/moto|carro|veic|oficina|pneu/, "🏍️"], [/combust|gasolina|posto/, "⛽"],
  [/uber|99|onibus|transporte|passagem/, "🚌"], [/escola|curso|faculdade|educa|livro/, "🎓"], [/pet|cachorro|gato|racao/, "🐶"],
  [/roupa|calcad|sapato/, "👚"], [/beleza|salao|barbear|cabelo/, "💅"], [/lazer|cinema|show|viage|passeio/, "🏖️"],
  [/restaurante|lanche|comida|ifood|delivery|padaria/, "🍽️"], [/assinatura|streaming|netflix|spotify/, "🎬"],
  [/presente|aniversario/, "🎁"], [/igreja|dizimo|doac|oferta/, "🤲"], [/invest|poupan|reserva|caixinha/, "📈"],
  [/divida|emprest|financ|parcela/, "🤝"], [/salario|renda|receita|extra/, "💸"], [/filho|crianca|bebe|escola/, "🧸"],
  [/imposto|ipva|iptu|taxa|multa/, "🧾"], [/eletron|computador|notebook|games?|jogo/, "📱"],
];
function comEmoji(nome: string) {
  const t = nome.trim();
  if (/^\p{Extended_Pictographic}/u.test(t)) return t;
  const base = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return `${EMOJIS.find(([re]) => re.test(base))?.[1] ?? "🏷️"} ${t}`;
}

export async function adicionarCategoria(form: FormData) {
  await exigirLogin();
  const nome = String(form.get("nome") ?? "").trim();
  if (nome) await q(`INSERT INTO categorias (nome, descricao) VALUES ($1,$2) ON CONFLICT (nome) DO NOTHING`,
    [comEmoji(nome).slice(0, 60), String(form.get("descricao") ?? "").trim()]);
  revalidatePath("/categorias");
}

/** Renomeia a categoria e leva o nome novo para tudo que já usa a antiga (lançamentos, fixos, parcelas, orçamento). */
export async function editarCategoria(form: FormData) {
  await exigirLogin();
  const id = Number(form.get("id"));
  const nome = comEmoji(String(form.get("nome") ?? "")).slice(0, 60);
  const descricao = String(form.get("descricao") ?? "").trim();
  const [atual] = await q<{ nome: string }>(`SELECT nome FROM categorias WHERE id=$1`, [id]);
  if (!atual || !nome.replace(/^\S+\s*/, "")) redirect("/categorias?erro=" + encodeURIComponent("Preencha o nome"));
  if (nome !== atual.nome) {
    const [ja] = await q<{ n: number }>(`SELECT count(*)::int AS n FROM categorias WHERE nome=$1 AND id<>$2`, [nome, id]);
    if (ja.n) redirect("/categorias?erro=" + encodeURIComponent(`Já existe a categoria “${nome}”`));
  }
  const { transacao } = await import("@/lib/db");
  const velho = atual.nome;
  await transacao([
    { text: `UPDATE categorias SET nome=$2, descricao=$3 WHERE id=$1`, params: [id, nome, descricao] },
    ...(nome !== velho ? [
      { text: `UPDATE lancamentos SET categoria=$2 WHERE categoria=$1`, params: [velho, nome] },
      { text: `UPDATE parcelados SET categoria=$2 WHERE categoria=$1`, params: [velho, nome] },
      { text: `UPDATE fixos SET categoria=$2 WHERE categoria=$1`, params: [velho, nome] },
      { text: `UPDATE orcamentos SET categoria=$2 WHERE categoria=$1`, params: [velho, nome] },
      { text: `UPDATE regras_categoria SET categoria=$2 WHERE categoria=$1`, params: [velho, nome] },
    ] : []),
  ]);
  for (const p of ["/categorias", "/", "/lancamentos", "/fixos", "/orcamento", "/busca"]) revalidatePath(p);
  redirect("/categorias?ok=1");
}

export async function excluirCategoria(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM categorias WHERE id = $1`, [Number(form.get("id"))]);
  revalidatePath("/categorias");
}

// ======================= Fase 2 =======================

const TIPOS_OK = ["Renda", "Necessidades", "Desejos", "Poupança"];

export async function salvarFixo(form: FormData) {
  await exigirLogin();
  const id = Number(form.get("id")) || 0;
  const dia = Math.min(31, Math.max(1, Number(form.get("dia")) || 1));
  const util = form.get("modo") === "util";
  if (util && dia > 22) redirect("/fixos?erro=" + encodeURIComponent("Dia útil vai de 1 a 22"));
  const tipo = String(form.get("tipo"));
  const valor = num(form.get("valor"));
  const descricao = String(form.get("descricao") ?? "").trim();
  const inicio = String(form.get("inicio") || "") || null;
  const fim = String(form.get("fim") || "") || null;
  if (!descricao || !(valor > 0) || !TIPOS_OK.includes(tipo)) redirect("/fixos?erro=" + encodeURIComponent("Preencha descrição, tipo e valor"));
  const campos = [descricao, dia, tipo, valor, String(form.get("categoria") ?? ""), String(form.get("forma") ?? ""),
    String(form.get("obs") ?? "").trim(), inicio ? `${inicio}-01` : null, fim ? `${fim}-01` : null, util ? dia : null];
  if (id) {
    await q(`UPDATE fixos SET descricao=$1, dia=$2, tipo=$3, valor=$4, categoria=$5, forma=$6, obs=$7,
             inicio=COALESCE($8::date, inicio), fim=(date_trunc('month', $9::date) + interval '1 month - 1 day')::date,
             dia_util=$10 WHERE id=$11`, [...campos, id]);
  } else {
    await q(`INSERT INTO fixos (descricao, dia, tipo, valor, categoria, forma, obs, inicio, fim, dia_util)
             VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8::date, date_trunc('month', now())::date),
                     (date_trunc('month', $9::date) + interval '1 month - 1 day')::date, $10)`, campos);
  }
  revalidatePath("/fixos");
  revalidatePath("/");
  redirect("/fixos?ok=1");
}

export async function excluirFixo(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM fixos WHERE id=$1`, [Number(form.get("id"))]);
  revalidatePath("/fixos");
  revalidatePath("/financiamentos");
  revalidatePath("/");
}

/** Marca/desmarca um fixo como pago num mês específico ("2027-03"). */
export async function alternarFixoPago(form: FormData) {
  await exigirLogin();
  const id = Number(form.get("id"));
  const mes = String(form.get("mes"));
  if (!/^\d{4}-\d{2}$/.test(mes)) return;
  // marca/desmarca sem perder o valor real que veio do contracheque ou do extrato
  await q(`INSERT INTO fixos_pagos (fixo_id, mes, pago) VALUES ($1,$2,true)
           ON CONFLICT (fixo_id, mes) DO UPDATE SET pago = NOT fixos_pagos.pago`, [id, mes]);
  await q(`DELETE FROM fixos_pagos WHERE fixo_id=$1 AND mes=$2 AND NOT pago AND valor IS NULL`, [id, mes]);
  revalidatePath("/lancamentos");
  revalidatePath("/financiamentos");
}

export async function salvarMeta(form: FormData) {
  await exigirLogin();
  const id = Number(form.get("id")) || 0;
  const nome = String(form.get("nome") ?? "").trim();
  if (!nome) return;
  const prazo = String(form.get("prazo") || "") || null;
  const cor = /^#[0-9a-fA-F]{6}$/.test(String(form.get("cor"))) ? String(form.get("cor")) : "#147a3d";
  const params = [nome, num(form.get("valor_alvo")) || 0, prazo, cor];
  if (id) await q(`UPDATE metas SET nome=$1, valor_alvo=$2, prazo=$3, cor=$4 WHERE id=$5`, [...params, id]);
  else await q(`INSERT INTO metas (nome, valor_alvo, prazo, cor) VALUES ($1,$2,$3,$4)`, params);
  revalidatePath("/metas");
}

export async function excluirMeta(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM metas WHERE id=$1`, [Number(form.get("id"))]);
  revalidatePath("/metas");
}

/** Guardar dinheiro numa meta = um lançamento de Poupança ligado a ela. */
export async function depositarMeta(form: FormData) {
  await exigirLogin();
  const valor = num(form.get("valor"));
  const id = Number(form.get("id"));
  if (!(valor > 0)) redirect("/metas?erro=" + encodeURIComponent("Valor inválido"));
  const nome = (await q<{ nome: string }>(`SELECT nome FROM metas WHERE id=$1`, [id]))[0]?.nome ?? "Meta";
  const data = String(form.get("data") || "") || hojeSP();
  await q(`INSERT INTO lancamentos (data, descricao, tipo, valor, categoria, forma, pago, origem, meta_id)
           VALUES ($1,$2,'Poupança',$3,'📈 Investimento','Pix',true,'site',$4)`, [data, `Meta: ${nome}`, valor, id]);
  revalidatePath("/metas");
  revalidatePath("/");
  redirect("/metas?ok=1");
}

export async function salvarPatrimonio(form: FormData) {
  await exigirLogin();
  const id = Number(form.get("id")) || 0;
  const grupo = String(form.get("grupo"));
  const descricao = String(form.get("descricao") ?? "").trim();
  if (!descricao || !["guardado", "investimento", "veiculo", "imovel"].includes(grupo)) return;
  const dados: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k.startsWith("d_")) dados[k.slice(2)] = String(v).trim();
  const params = [grupo, descricao, num(form.get("valor")) || 0, JSON.stringify(dados)];
  if (id) await q(`UPDATE patrimonio SET grupo=$1, descricao=$2, valor=$3, dados=$4::jsonb, atualizado_em=CURRENT_DATE WHERE id=$5`, [...params, id]);
  else await q(`INSERT INTO patrimonio (grupo, descricao, valor, dados) VALUES ($1,$2,$3,$4::jsonb)`, params);
  revalidatePath("/patrimonio");
}

export async function excluirPatrimonio(form: FormData) {
  await exigirLogin();
  await q(`DELETE FROM patrimonio WHERE id=$1`, [Number(form.get("id"))]);
  revalidatePath("/patrimonio");
}

// ======================= Melhoria 3 =======================

/** Salva os limites de todas as categorias de uma vez (campo vazio ou zero = sem limite). */
export async function salvarOrcamentos(form: FormData) {
  await exigirLogin();
  for (const [k, v] of form.entries()) {
    if (!k.startsWith("lim::")) continue;
    const categoria = k.slice(5);
    const limite = num(v);
    if (limite > 0) {
      await q(`INSERT INTO orcamentos (categoria, limite) VALUES ($1,$2)
               ON CONFLICT (categoria) DO UPDATE SET limite = EXCLUDED.limite`, [categoria, limite]);
    } else {
      await q(`DELETE FROM orcamentos WHERE categoria = $1`, [categoria]);
    }
  }
  revalidatePath("/orcamento");
  revalidatePath("/");
  redirect(`/orcamento?m=${String(form.get("m") ?? "")}&ok=1`);
}


/** Ajuste manual do saldo de uma conta (Bradesco / Flash), conferido no app do banco. */
export async function ajustarSaldo(form: FormData) {
  await exigirLogin();
  const conta = String(form.get("conta"));
  const valor = Number(String(form.get("saldo") ?? "").replace(/\./g, "").replace(",", "."));
  const data = String(form.get("data") || hojeSP());
  const voltar = String(form.get("voltar") || "/lancamentos");
  if (!["bradesco", "flash", "dinheiro"].includes(conta) || !Number.isFinite(valor) || !/^\d{4}-\d{2}-\d{2}$/.test(data))
    redirect(`${voltar}${voltar.includes("?") ? "&" : "?"}erro=${encodeURIComponent("Saldo inválido")}`);
  await q(`INSERT INTO saldos (conta, saldo, data, origem) VALUES ($1,$2,$3,'manual')
           ON CONFLICT (conta) DO UPDATE SET saldo=EXCLUDED.saldo, data=EXCLUDED.data, origem='manual', atualizado=now()`, [conta, valor, data]);
  revalidatePath("/"); revalidatePath("/lancamentos");
  redirect(`${voltar}${voltar.includes("?") ? "&" : "?"}ok=${encodeURIComponent("Saldo atualizado")}`);
}


/** Marca/desmarca que a pessoa já me pagou aquela compra/parcela. */
export async function alternarRecebido(form: FormData) {
  await exigirLogin();
  const origem = String(form.get("origem")) === "p" ? "p" : "l";
  const ref = Number(form.get("ref")), parcela = Math.max(1, Number(form.get("parcela")) || 1);
  if (!(ref > 0)) return;
  const r = await q(`DELETE FROM terceiros_recebidos WHERE origem=$1 AND ref=$2 AND parcela=$3 RETURNING ref`, [origem, ref, parcela]);
  if (!r.length) await q(`INSERT INTO terceiros_recebidos (origem, ref, parcela, recebido_em) VALUES ($1,$2,$3,$4)`, [origem, ref, parcela, hojeSP()]);
  revalidatePath("/cobrancas");
  revalidatePath("/");
}


/** Cria mais um cartão (próximo número livre, até o Cartão 99). */
export async function adicionarCartao(form: FormData) {
  await exigirLogin();
  const banco = String(form.get("banco") ?? "").trim().slice(0, 40);
  const [r] = await q<{ n: number }>(`SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM cartoes`);
  if (r.n > 99) redirect(`/cartoes?erro=${encodeURIComponent("Limite de 99 cartões")}`);
  const cores = ["#9327F0", "#E5484D", "#111827", "#0EA5E9", "#2563EB", "#F59E0B", "#10B981", "#DB2777", "#64748B"];
  await q(`INSERT INTO cartoes (numero, banco, limite, fechamento, cor) VALUES ($1,$2,0,NULL,$3)`, [r.n, banco, cores[r.n % cores.length]]);
  revalidatePath("/cartoes"); revalidatePath("/");
  redirect(`/cartoes?ok=${encodeURIComponent(`Cartão ${String(r.n).padStart(2, "0")} criado${banco ? ` (${banco})` : ""}. Preencha limite, fechamento e vencimento.`)}#cartao-${r.n}`);
}

/** Remove um cartão — só se não tiver nenhum lançamento, compra parcelada ou fixo nele. */
export async function removerCartao(form: FormData) {
  await exigirLogin();
  const numero = Number(form.get("numero"));
  const codigo = `Cartão ${String(numero).padStart(2, "0")}`;
  const [u] = await q<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM lancamentos WHERE forma=$1) + (SELECT COUNT(*) FROM parcelados WHERE cartao=$2)
          + (SELECT COUNT(*) FROM fixos WHERE forma=$1) AS n`, [codigo, numero]);
  if (Number(u.n) > 0)
    redirect(`/cartoes?erro=${encodeURIComponent(`${codigo} tem ${u.n} lançamento(s). Para liberar, apague ou mude esses lançamentos de cartão — ou só renomeie o cartão.`)}`);
  await q(`DELETE FROM cartoes WHERE numero=$1`, [numero]);
  revalidatePath("/cartoes"); revalidatePath("/");
  redirect(`/cartoes?ok=${encodeURIComponent(`${codigo} removido.`)}`);
}
