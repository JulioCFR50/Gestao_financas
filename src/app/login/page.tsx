import { redirect } from "next/navigation";
import { criarSessao, ipDaRequisicao, logado, MAX_ERROS, registrarTentativa, senhaConfere, situacaoLogin } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function entrar(form: FormData) {
  "use server";
  const ip = await ipDaRequisicao();
  // muitas senhas erradas: nem confere a senha até passar o tempo de bloqueio
  const antes = await situacaoLogin(ip);
  if (antes.bloqueadoMin > 0) redirect(`/login?bloq=${antes.bloqueadoMin}`);
  const senha = String(form.get("senha") ?? "");
  const ok = senhaConfere(senha, process.env.APP_PASSWORD);
  await registrarTentativa(ip, ok);
  if (!ok) {
    // atrasa quem tenta várias senhas seguidas (bem mais quando há tentativas de muitos lugares ao mesmo tempo)
    await new Promise((r) => setTimeout(r, antes.ataque ? 4000 : 800));
    const depois = await situacaoLogin(ip);
    redirect(depois.bloqueadoMin > 0 ? `/login?bloq=${depois.bloqueadoMin}` : `/login?erro=${depois.restantes}`);
  }
  await criarSessao();
  redirect("/");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string; bloq?: string }> }) {
  if (await logado()) redirect("/");
  const { erro, bloq } = await searchParams;
  return (
    <main
      className="min-h-screen flex items-center justify-center p-4 bg-[#0b1220] bg-cover bg-center"
      style={{
        // camada escura por cima da imagem para o formulário ficar legível
        backgroundImage: "linear-gradient(135deg, rgba(5,10,25,.55), rgba(5,10,25,.75)), url('/login-bg.jpg')",
      }}
    >
      <form action={entrar} className="w-full max-w-sm p-6 space-y-4 rounded-2xl bg-white/90 backdrop-blur-md shadow-2xl ring-1 ring-white/40">
        <div>
          <h1 className="text-2xl font-bold">📈 Gestão Julio Cesar</h1>
          <p className="text-sm text-gray-500">Entre para ver suas finanças</p>
        </div>
        <div>
          <label className="rotulo" htmlFor="senha">Senha</label>
          <input id="senha" name="senha" type="password" autoFocus required
            className="w-full rounded-[10px] border border-[#c7d4ea] bg-white px-3 py-2.5 text-[15px] outline-none transition focus:border-[#1e88ff] focus:ring-4 focus:ring-[#1e88ff]/25" />
        </div>
        {erro && !bloq && <p className="text-sm text-red-600">Senha incorreta.{Number(erro) > 0 && Number(erro) < MAX_ERROS
          ? ` Restam ${erro} tentativa(s) antes de bloquear por 15 minutos.` : ""}</p>}
        {bloq && <p className="text-sm text-red-700 font-medium">🔒 Muitas senhas erradas. Por segurança, tente de novo em {bloq} minuto(s).</p>}
        <button
          className="w-full rounded-[10px] py-2.5 font-semibold text-white transition
                     bg-gradient-to-r from-[#0b5ed7] via-[#1e88ff] to-[#22c1ff]
                     shadow-[0_0_18px_rgba(34,160,255,.55)] hover:shadow-[0_0_28px_rgba(34,193,255,.85)]
                     hover:brightness-110 active:scale-[.98]">
          Entrar
        </button>
      </form>
    </main>
  );
}
