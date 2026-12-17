import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE = "gestao_sessao";

function chave() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET não configurada (mínimo 16 caracteres).");
  return new TextEncoder().encode(s);
}

export async function criarSessao() {
  const token = await new SignJWT({ u: "julio" })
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
    await jwtVerify(t, chave());
    return true;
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
