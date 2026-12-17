"use client";

import { useEffect, useState } from "react";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Registra o service worker e mostra o botão "Instalar app" quando o navegador permite. */
export default function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [ios, setIos] = useState(false);
  const [ajuda, setAjuda] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const instalado = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
    if (instalado) return;
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const h = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalar); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  if (evento) {
    return (
      <button
        onClick={async () => { await evento.prompt(); await evento.userChoice; setEvento(null); }}
        className="text-sm bg-[#147a3d] hover:bg-[#0e5a2c] text-white rounded-lg px-3 py-1.5">
        📲 Instalar app
      </button>
    );
  }
  if (ios) {
    return (
      <div className="relative">
        <button onClick={() => setAjuda(!ajuda)} className="text-sm bg-[#147a3d] text-white rounded-lg px-3 py-1.5">📲 Instalar app</button>
        {ajuda && (
          <div className="absolute right-0 mt-2 w-64 bg-white text-gray-800 text-sm rounded-xl shadow-lg p-3 z-10">
            No iPhone: toque em <b>Compartilhar</b> (quadrado com seta) e depois em <b>Adicionar à Tela de Início</b>.
          </div>
        )}
      </div>
    );
  }
  return null;
}
