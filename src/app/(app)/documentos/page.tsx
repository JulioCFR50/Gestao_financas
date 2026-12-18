import { brl, MESES } from "@/lib/financas";
import { listarDocumentos, TIPOS_DOC } from "@/lib/documentos";
import Dica from "@/components/Dica";
import { enviarDocumento, excluirDocumento } from "./acoes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documentos · Gestão Julio Cesar" };

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);
const nomeMes = (c: string) => `${MESES[Number(c.slice(5, 7)) - 1]} ${c.slice(0, 4)}`;

export default async function Documentos({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const docs = await listarDocumentos();
  const anos = [...new Set(docs.map((d) => d.competencia?.slice(0, 4) ?? "Sem mês"))];
  const espaco = docs.reduce((t, d) => t + d.tamanho, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">📎 Documentos
          <Dica>Os arquivos ficam guardados no banco de dados do site, protegidos pela sua senha. O contracheque em PDF é guardado sozinho quando você importa em Importar, no mês de competência dele. Aqui você também pode guardar outros arquivos (informe de rendimentos, comprovantes…).</Dica></h1>
        <p className="text-gray-600 text-sm">Contracheques e outros arquivos, organizados por mês. {docs.length} arquivo(s) · {kb(espaco)} usados.</p>
      </div>

      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <form action={enviarDocumento} className="card p-4 grid sm:grid-cols-[1fr_12rem_10rem_auto] gap-3 items-end">
        <div>
          <label className="rotulo">Arquivo (PDF, JPG ou PNG, até 5 MB)</label>
          <input name="arquivo" type="file" accept=".pdf,.jpg,.jpeg,.png" className="campo" required />
        </div>
        <div>
          <label className="rotulo">Tipo</label>
          <select name="tipo" className="campo" defaultValue="Contracheque">{TIPOS_DOC.map((t) => <option key={t}>{t}</option>)}</select>
        </div>
        <div>
          <label className="rotulo">Mês (competência)</label>
          <input name="mes" type="month" className="campo" />
        </div>
        <button className="btn">Guardar</button>
        <p className="text-xs text-gray-500 sm:col-span-4">No contracheque em PDF, deixe o mês em branco: ele é lido do próprio arquivo. Para lançar o salário, use <a href="/importar" className="underline">Importar</a> (ele também guarda o PDF aqui).</p>
      </form>

      {docs.length === 0 && <p className="card p-4 text-gray-500">Nenhum documento ainda. Importe um contracheque em PDF ou envie um arquivo acima.</p>}

      {anos.map((ano) => (
        <section key={ano} className="card overflow-x-auto">
          <h2 className="font-semibold p-3 pb-0">{ano}</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr><th className="p-3">Mês</th><th className="p-3">Tipo</th><th className="p-3">Arquivo</th><th className="p-3 text-right">Líquido</th><th className="p-3"></th></tr>
            </thead>
            <tbody className="divide-y">
              {docs.filter((d) => (d.competencia?.slice(0, 4) ?? "Sem mês") === ano).map((d) => (
                <tr key={d.id}>
                  <td className="p-3 whitespace-nowrap font-medium">{d.competencia ? nomeMes(d.competencia) : "—"}</td>
                  <td className="p-3">{d.tipo}</td>
                  <td className="p-3">
                    <a href={`/api/documentos/${d.id}`} target="_blank" className="text-[#147a3d] underline break-all">{d.mime === "application/pdf" ? "📄" : "🖼️"} {d.nome}</a>
                    <div className="text-xs text-gray-400">{kb(d.tamanho)} · guardado em {d.criado_em}</div>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">{d.resumo?.liquido ? brl(Number(d.resumo.liquido)) : ""}
                    {d.resumo?.adiantamento ? <div className="text-xs text-gray-400">adiant. {brl(Number(d.resumo.adiantamento))}</div> : null}</td>
                  <td className="p-3 whitespace-nowrap text-right">
                    <a href={`/api/documentos/${d.id}`} target="_blank" className="mr-3" title="Abrir">👁️</a>
                    <a href={`/api/documentos/${d.id}?baixar=1`} className="mr-3" title="Baixar">⬇️</a>
                    <form action={excluirDocumento} className="inline"><input type="hidden" name="id" value={d.id} />
                      <button className="text-red-600" title="Excluir o arquivo (os lançamentos continuam)">🗑️</button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
