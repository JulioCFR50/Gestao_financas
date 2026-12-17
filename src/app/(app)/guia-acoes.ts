"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { exigirLogin } from "@/lib/auth";

/** Esconde ou mostra o "Primeiros passos" do painel (fica guardado neste navegador). */
export async function alternarGuia(form: FormData) {
  await exigirLogin();
  const jar = await cookies();
  if (form.get("acao") === "mostrar") jar.delete("guia");
  else jar.set("guia", "oculto", { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax", httpOnly: true });
  redirect(form.get("acao") === "mostrar" ? "/" : String(form.get("voltar") || "/"));
}
