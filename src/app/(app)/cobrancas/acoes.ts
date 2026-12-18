"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirLogin } from "@/lib/auth";
import { enviarLembretes } from "@/lib/lembretes";

export async function testarLembrete() {
  await exigirLogin();
  const r = await enviarLembretes(true);
  revalidatePath("/cobrancas");
  redirect(`/cobrancas?${r.ok ? "ok" : "erro"}=${encodeURIComponent(r.msg)}`);
}
