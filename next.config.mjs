/** @type {import('next').NextConfig} */
const nextConfig = {
  // permite enviar arquivos de extrato/fatura de até 5 MB na tela Importar
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // cabeçalhos de segurança em todas as páginas
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        // nenhum outro site pode abrir o seu "por dentro" (evita enganar o clique)
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        // o navegador não "adivinha" o tipo do arquivo
        { key: "X-Content-Type-Options", value: "nosniff" },
        // ao clicar num link externo, não envia o endereço completo da página
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // o site não usa câmera, microfone nem localização
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        // só HTTPS (a Vercel já força; isto avisa o navegador para lembrar)
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
      ],
    }];
  },
};
export default nextConfig;
