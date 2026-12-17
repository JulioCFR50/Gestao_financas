// API usada pelo app Android "Gestão JC".
// Mesmo formato do antigo script da planilha:
//   GET  /api/app?acao=opcoes&token=...           -> categorias, cartões etc.
//   POST /api/app  {token, acao:"lancar", modo:"variavel"|"parcelado", ...}
//   POST /api/app  {token, acao:"desfazer"}       -> apaga o último envio feito pelo app
import { NextRequest, NextResponse } from "next/server";
import { senhaConfere } from "@/lib/auth";
import { q } from "@/lib/db";
import { cartoes, categorias, codigoCartao, FORMAS_FIXAS, gravarLancamento, lerMes, TIPOS } from "@/lib/financas";

export const dynamic = "force-dynamic";

const json = (o: unknown, status = 200) => NextResponse.json(o, { status });
const autorizado = (t: unknown) => senhaConfere(String(t ?? ""), process.env.APP_TOKEN);

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (!autorizado(p.get("token"))) return json({ ok: false, erro: "Senha inválida" }, 401);
  try {
    const [cards, cats] = await Promise.all([cartoes(), categorias()]);
    const codigos = cards.map((c) => codigoCartao(c.numero));
    return json({
      ok: true,
      ano: lerMes().ano,
      tipos: TIPOS,
      formas: [...FORMAS_FIXAS, ...codigos],
      cartoes: codigos,
      categorias: cats.map((c) => c.nome),
      nomesCartoes: Object.fromEntries(cards.filter((c) => c.banco).map((c) => [codigoCartao(c.numero), c.banco])),
    });
  } catch (e: any) {
    return json({ ok: false, erro: e.message }, 500);
  }
}

export async function POST(req: NextRequest) {
  let d: Record<string, any>;
  try {
    d = JSON.parse(await req.text());
  } catch {
    return json({ ok: false, erro: "Dados inválidos" }, 400);
  }
  if (!autorizado(d.token)) return json({ ok: false, erro: "Senha inválida" }, 401);

  try {
    if (d.acao === "lancar") {
      delete d.id; // o app só cria lançamentos; editar é só pelo site
      const r = await gravarLancamento(d, "app");
      return json({ ok: true, msg: r.msg });
    }
    if (d.acao === "desfazer") {
      const ult = await q<{ tabela: string; id: number; descricao: string }>(
        `SELECT * FROM (
           SELECT 'lancamentos' AS tabela, id, descricao, criado_em FROM lancamentos WHERE origem = 'app'
           UNION ALL
           SELECT 'parcelados' AS tabela, id, descricao, criado_em FROM parcelados WHERE origem = 'app'
         ) t ORDER BY criado_em DESC LIMIT 1`
      );
      if (!ult.length) return json({ ok: false, erro: "Nada para desfazer" });
      const u = ult[0];
      await q(u.tabela === "parcelados" ? `DELETE FROM parcelados WHERE id=$1` : `DELETE FROM lancamentos WHERE id=$1`, [u.id]);
      return json({ ok: true, msg: `Desfeito: ${u.descricao}` });
    }
    return json({ ok: false, erro: "Ação desconhecida" }, 400);
  } catch (e: any) {
    return json({ ok: false, erro: e.message ?? "Erro" }, 400);
  }
}
