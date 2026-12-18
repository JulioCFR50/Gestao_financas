"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Menu do topo: destaca a tela atual.
 * No celular fica numa linha só, que rola para o lado (a barra fixa não ocupa meia tela).
 */
export default function MenuTopo({ itens }: { itens: { href: string; txt: string }[] }) {
  const rota = usePathname();
  const ativo = (href: string) => (href === "/" ? rota === "/" : rota.startsWith(href));
  const nav = useRef<HTMLElement>(null);

  // no celular, deixa o item da tela atual visível na faixa do menu
  useEffect(() => {
    nav.current?.querySelector<HTMLElement>("[data-ativo]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [rota]);

  return (
    <nav ref={nav} className="menu-topo flex gap-1 text-sm overflow-x-auto whitespace-nowrap -mx-4 px-4 pb-1 md:mx-0 md:px-0 md:pb-0 md:flex-wrap md:overflow-visible md:whitespace-normal">
      {itens.map((m) => (
        <Link key={m.href} href={m.href} data-ativo={ativo(m.href) || undefined}
          className={`shrink-0 px-3 py-1.5 rounded-lg ${ativo(m.href) ? "bg-white/15 text-white font-medium" : "text-white/85 hover:bg-white/10"}`}>
          {m.txt}
        </Link>
      ))}
    </nav>
  );
}
