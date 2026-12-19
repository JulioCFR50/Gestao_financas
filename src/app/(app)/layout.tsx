import Link from "next/link";
import { exigirLogin, encerrarSessao } from "@/lib/auth";
import { redirect } from "next/navigation";
import InstalarApp from "@/components/InstalarApp";
import FecharDicas from "@/components/FecharDicas";
import MenuTopo from "@/components/MenuTopo";

export const dynamic = "force-dynamic";

async function sair() {
  "use server";
  await encerrarSessao();
  redirect("/login");
}

const MENU = [
  { href: "/", txt: "📊 Painel" },
  { href: "/lancamentos", txt: "🧾 Lançamentos" },
  { href: "/busca", txt: "🔎 Buscar" },
  { href: "/importar", txt: "📥 Importar" },
  { href: "/fixos", txt: "🔁 Fixos" },
  { href: "/financiamentos", txt: "🏍️ Financiamentos" },
  { href: "/cobrancas", txt: "🤝 Cobranças" },
  { href: "/orcamento", txt: "📊 Orçamento" },
  { href: "/balanco", txt: "📅 Balanço" },
  { href: "/metas", txt: "🎯 Metas" },
  { href: "/patrimonio", txt: "💰 Patrimônio" },
  { href: "/cartoes", txt: "💳 Cartões" },
  { href: "/categorias", txt: "🏷️ Categorias" },
  { href: "/documentos", txt: "📎 Documentos" },
  { href: "/backup", txt: "💾 Backup" },
  { href: "/ajuda", txt: "❓ Ajuda" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await exigirLogin();
  return (
    <div className="min-h-screen">
      {/* barra preta fixa no topo: continua visível ao rolar a tela */}
      <header className="sticky top-0 z-40 bg-[#141a24] text-white shadow-[0_2px_10px_rgba(0,0,0,.25)]">
        <div className="max-w-6xl mx-auto px-4 pt-2.5 pb-2 space-y-2">
          <div className="flex items-center gap-3">
            <Link href="/" className="font-bold text-lg whitespace-nowrap">📈 Gestão Julio Cesar</Link>
            <div className="ml-auto"><InstalarApp /></div>
            <Link href="/seguranca" className="text-sm text-white/70 hover:text-white" title="Segurança: aparelhos conectados e tentativas de login">🔒</Link>
            <form action={sair}>
              <button className="text-sm text-white/70 hover:text-white">Sair</button>
            </form>
          </div>
          <MenuTopo itens={MENU} />
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4">{children}</main>
      <FecharDicas />
    </div>
  );
}
