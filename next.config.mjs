/** @type {import('next').NextConfig} */
const nextConfig = {
  // permite enviar arquivos de extrato/fatura de até 5 MB na tela Importar
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
};
export default nextConfig;
