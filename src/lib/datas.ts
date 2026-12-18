/** Data de hoje em São Paulo, no formato AAAA-MM-DD (o servidor da Vercel roda no horário de Londres). */
export const hojeSP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
