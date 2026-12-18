import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { q } from "./db";

const COOKIE = "gestao_sessao";

function chave() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET não configurada (mínimo 16 caracteres).");
  return new TextEncoder().encode(s);
}

// ---------- Versão das sessões: aumentar a versão desconecta todos os aparelhos ----------

let cacheVersao: { v: number; ate: number } | null = null;

async function versaoSessao(): Promise<number> {
  if (cacheVersao && cacheVersao.ate > Date.now()) return cacheVersao.v;
  const r = await q<{ valor: string }>(`SELECT valor FROM config WHERE chave='sessao_versao'`);
  const v = Number(r[0]?.valor ?? 0) || 0;
  cacheVersao = { v, ate: Date.now() + 15_000 }; // guarda 15 s para não consultar o banco a cada clique
  return v;
}

/** Desconecta todos os aparelhos (as sessões antigas deixam de valer) e mantém este conectado. */
export async function desconectarTodos() {
  await q(`INSERT INTO config (chave, valor) VALUES ('sessao_versao', '1')
           ON CONFLICT (chave) DO UPDATE SET valor = (COALESCE(NULLIF(config.valor,''),'0')::int + 1)::text`);
  cacheVersao = null;
  await criarSessao();
}

export async function criarSessao() {
  const token = await new SignJWT({ u: "julio", v: await versaoSessao() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(chave());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE);
}

export async function logado(): Promise<boolean> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return false;
  try {
    const { payload } = await jwtVerify(t, chave());
    // sessão criada antes do último "desconectar todos" não vale mais
    return Number(payload.v ?? 0) === (await versaoSessao());
  } catch {
    return false;
  }
}

/** Use no topo de páginas e ações protegidas. */
export async function exigirLogin() {
  if (!(await logado())) redirect("/login");
}

/** Compara a senha sem vazar tempo de comparação. */
export function senhaConfere(digitada: string, esperada: string | undefined) {
  if (!esperada) return false;
  const a = new TextEncoder().encode(digitada);
  const b = new TextEncoder().encode(esperada);
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return dif === 0;
}

// ---------- Proteção contra tentativas de adivinhar a senha ----------

export const MAX_ERROS = 5;          // erros seguidos permitidos por aparelho/rede
const JANELA_MIN = 15;               // ...dentro destes minutos
const MAX_ERROS_GERAL = 30;          // erros somando todos (protege contra quem troca de IP)

export async function ipDaRequisicao() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "desconhecido").trim().slice(0, 64);
}

/**
 * Quantos minutos falta para poder tentar de novo (0 = liberado) e quantas tentativas restam.
 * Só contam os erros depois do último login certo daquele IP.
 */
export async function situacaoLogin(ip: string): Promise<{ bloqueadoMin: number; restantes: number }> {
  const [r] = await q<{ erros: number; primeiro: string | null; geral: number; primeiro_geral: string | null }>(
    `WITH ult_ok AS (SELECT COALESCE(MAX(quando), 'epoch') AS t FROM login_tentativas WHERE ip=$1 AND ok)
     SELECT
       (SELECT COUNT(*) FROM login_tentativas, ult_ok WHERE ip=$1 AND NOT ok AND quando > ult_ok.t AND quando > now() - make_interval(mins => $2))::int AS erros,
       (SELECT MIN(quando) FROM (SELECT quando FROM login_tentativas, ult_ok WHERE ip=$1 AND NOT ok AND quando > ult_ok.t
          AND quando > now() - make_interval(mins => $2) ORDER BY quando DESC LIMIT $3) x)::text AS primeiro,
       (SELECT COUNT(*) FROM login_tentativas WHERE NOT ok AND quando > now() - make_interval(mins => $2))::int AS geral,
       (SELECT MIN(quando) FROM (SELECT quando FROM login_tentativas WHERE NOT ok AND quando > now() - make_interval(mins => $2)
          ORDER BY quando DESC LIMIT $4) y)::text AS primeiro_geral`,
    [ip, JANELA_MIN, MAX_ERROS, MAX_ERROS_GERAL]);
  const falta = (desde: string | null) => desde ? Math.max(1, Math.ceil((Date.parse(desde) + JANELA_MIN * 60_000 - Date.now()) / 60_000)) : 0;
  if (r.erros >= MAX_ERROS) return { bloqueadoMin: falta(r.primeiro), restantes: 0 };
  if (r.geral >= MAX_ERROS_GERAL) return { bloqueadoMin: falta(r.primeiro_geral), restantes: 0 };
  return { bloqueadoMin: 0, restantes: MAX_ERROS - r.erros };
}

export async function registrarTentativa(ip: string, ok: boolean) {
  const nav = ((await headers()).get("user-agent") ?? "").slice(0, 200);
  await q(`INSERT INTO login_tentativas (ip, ok, navegador) VALUES ($1,$2,$3)`, [ip, ok, nav]);
  // limpeza: guarda só os últimos 90 dias
  if (Math.random() < 0.05) await q(`DELETE FROM login_tentativas WHERE quando < now() - interval '90 days'`);
}
