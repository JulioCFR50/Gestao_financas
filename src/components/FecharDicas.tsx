"use client";

import { useEffect } from "react";

/** Fecha a dica "ⓘ" aberta ao tocar fora dela (e deixa só uma aberta por vez). */
export default function FecharDicas() {
  useEffect(() => {
    const fechar = (e: Event) => {
      document.querySelectorAll<HTMLDetailsElement>("details.dica[open]").forEach((d) => {
        if (!d.contains(e.target as Node)) d.open = false;
      });
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(e); };
    document.addEventListener("click", fechar);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", fechar); document.removeEventListener("keydown", esc); };
  }, []);
  return null;
}
