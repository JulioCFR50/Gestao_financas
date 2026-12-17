import { redirect } from "next/navigation";
import { criarSessao, logado, senhaConfere } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function entrar(form: FormData) {
  "use server";
  const senha = String(form.get("senha") ?? "");
  if (!senhaConfere(senha, process.env.APP_PASSWORD)) redirect("/login?erro=1");
  await criarSessao();
  redirect("/");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  if (await logado()) redirect("/");
  const { erro } = await searchParams;
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[#141a24]">
      <form action={entrar} className="card w-full max-w-sm p-6 space-y-4">
        <div>
          <h1 className="text-2xl font-bold">📈 Gestão Julio Cesar</h1>
          <p className="text-sm text-gray-500">Entre para ver suas finanças</p>
        </div>
        <div>
          <label className="rotulo" htmlFor="senha">Senha</label>
          <input id="senha" name="senha" type="password" className="campo" autoFocus required />
        </div>
        {erro && <p className="text-sm text-red-600">Senha incorreta.</p>}
        <button className="btn w-full">Entrar</button>
      </form>
    </main>
  );
}
