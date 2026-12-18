// API usada pelo app Android "Gestão JC".
// Mesmo formato do antigo script da planilha:
//   GET  /api/app?acao=opcoes  (token no cabeçalho X-App-Token) -> categorias, cartões, formas, pessoas
//   POST /api/app  {token, acao:"lancar", modo:"variavel"|"parcelado", ...}
//   POST /api/app  {token, acao:"desfazer"}       -> apaga o último envio feito pelo app
import { NextRequest, NextResponse } from "next/server";
import { senhaConfere } from "@/lib/auth";
import { q } from "@/lib/db";
import { cartoes, categorias, codigoCartao, FORMAS_FIXAS, gravarLancamento, lerMes, ORIGEM_FORMA, TIPOS } from "@/lib/financas";
import { pessoasConhecidas } from "@/lib/cobrancas";

export const dynamic = "force-dynamic";

const json = (o: unknown, status = 200) => NextResponse.json(o, { status });
const autorizado = (t: unknown) => senhaConfere(String(t ?? ""), process.env.APP_TOKEN);

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  // app 1.4+: token no cabeçalho (não fica registrado no endereço); versões antigas: ?token=
  if (!autorizado(req.headers.get("x-app-token") ?? p.get("token"))) return json({ ok: false, erro: "Senha inválida" }, 401);
  try {
    const [cards, cats, pessoas] = await Promise.all([cartoes(), categorias(), pessoasConhecidas()]);
    const codigos = cards.map((c) => codigoCartao(c.numero));
    return json({
      ok: true,
      ano: lerMes().ano,
      tipos: TIPOS,
      formas: [...FORMAS_FIXAS, ...codigos],
      cartoes: codigos,
      categorias: cats.map((c) => c.nome),
      nomesCartoes: Object.fromEntries(cards.filter((c) => c.banco).map((c) => [codigoCartao(c.numero), c.banco])),
      // como mostrar cada forma no app: "Pix (conta Bradesco)", "Vale-alimentação (Flash)"…
      rotulosFormas: Object.fromEntries(FORMAS_FIXAS.map((f) => [f, ORIGEM_FORMA[f]?.nome ?? f])),
      pessoas,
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
