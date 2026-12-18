import { desconectarTodos, exigirLogin, ipDaRequisicao } from "@/lib/auth";
import { q } from "@/lib/db";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Segurança · Gestão Julio Cesar" };

async function sairDosOutros() {
  "use server";
  await exigirLogin();
  await desconectarTodos();
  redirect("/seguranca?ok=1");
}

/** Nome curto do aparelho a partir do navegador. */
function aparelho(ua: string | null) {
  if (!ua) return "—";
  const so = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Outro";
  const nav = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return [so, nav].filter(Boolean).join(" · ");
}

export default async function Seguranca({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  await exigirLogin();
  const sp = await searchParams;
  const [lista, [resumo], meuIp] = await Promise.all([
    q<{ ip: string; ok: boolean; navegador: string | null; quando: string }>(
      `SELECT ip, ok, navegador, to_char(quando AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') AS quando
       FROM login_tentativas ORDER BY id DESC LIMIT 30`),
    q<{ erros: number; bloqueios: number }>(
      `SELECT COUNT(*) FILTER (WHERE NOT ok)::int AS erros, COUNT(DISTINCT ip) FILTER (WHERE NOT ok)::int AS bloqueios
       FROM login_tentativas WHERE quando > now() - interval '7 days'`),
    ipDaRequisicao(),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">🔒 Segurança</h1>
      {sp.ok && <p className="card p-3 text-green-700">✅ Pronto: todos os outros aparelhos foram desconectados. Só este continua com acesso; nos outros será preciso digitar a senha de novo.</p>}

      <section className="card p-4 space-y-2">
        <h2 className="font-semibold">Aparelhos conectados</h2>
        <p className="text-sm text-gray-600">O login vale 30 dias em cada aparelho. Se você entrou num computador que não é seu, perdeu o celular ou acha que alguém viu sua senha, desconecte todos os outros aparelhos (e troque a senha na Vercel, em APP_PASSWORD).</p>
        <form action={sairDosOutros}><button className="btn">Desconectar todos os outros aparelhos</button></form>
        <p className="text-xs text-gray-500">O app Android “Gestão JC” não é afetado: ele usa o token próprio (APP_TOKEN).</p>
      </section>

      <section className="card p-4 space-y-1 text-sm">
        <h2 className="font-semibold">Proteção contra senha adivinhada</h2>
        <p>Depois de <b>5 senhas erradas</b> seguidas, o acesso daquela rede fica bloqueado por <b>15 minutos</b>. Se houver muitas tentativas de redes diferentes ao mesmo tempo, cada senha errada passa a demorar mais (o login não trava para você).</p>
        <p className="text-gray-600">Últimos 7 dias: <b>{resumo.erros}</b> senha(s) errada(s){resumo.erros > 0 && <> vindas de <b>{resumo.bloqueios}</b> rede(s)</>}.</p>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="font-semibold p-3 pb-0">Últimas tentativas de login</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b"><tr><th className="p-3">Quando</th><th className="p-3">Resultado</th><th className="p-3">Aparelho</th><th className="p-3">Rede (IP)</th></tr></thead>
          <tbody className="divide-y">
            {lista.map((t, i) => (
              <tr key={i}>
                <td className="p-3 whitespace-nowrap">{t.quando}</td>
                <td className="p-3">{t.ok ? <span className="text-green-700">✅ entrou</span> : <span className="text-red-700">❌ senha errada</span>}</td>
                <td className="p-3">{aparelho(t.navegador)}</td>
                <td className="p-3 font-mono text-xs">{t.ip}{t.ip === meuIp && <span className="ml-1 text-gray-400">(esta rede)</span>}</td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={4} className="p-3 text-gray-500">Nenhuma tentativa registrada ainda (o registro começou com esta atualização).</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
