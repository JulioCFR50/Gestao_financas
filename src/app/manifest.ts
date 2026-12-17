import type { MetadataRoute } from "next";

/** Permite instalar o site no celular/computador como um app (ícone na tela inicial, tela cheia). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gestão Julio Cesar",
    short_name: "Gestão JC",
    description: "Gestão financeira pessoal",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#141a24",
    theme_color: "#147a3d",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
