import { randomBytes } from "node:crypto";
import Dica from "@/components/Dica";
import { statusBackup } from "@/lib/backup";
import { SCRIPT_DRIVE } from "@/lib/script-drive";
import { enviarAgora, restaurar } from "./acoes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Backup · Gestão Julio Cesar" };

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default async function BackupPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const st = await statusBackup();
  const sugestao = randomBytes(18).toString("base64url"); // sugestão de segredo, gerada na hora

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">💾 Backup
          <Dica>Backup é uma cópia de todos os seus dados (lançamentos, parcelas, fixos, cartões, metas, categorias…) num arquivo. Se algo for apagado sem querer ou o banco der problema, você restaura a partir dele.</Dica></h1>
        <p className="text-sm text-gray-600">Cópia de segurança de todos os dados do site.</p>
      </div>
      {sp.ok && <p className="card p-3 text-green-700">✅ {sp.ok}</p>}
      {sp.erro && <p className="card p-3 text-red-700">⚠️ {sp.erro}</p>}

      <section className="card p-4 space-y-2">
        <h2 className="font-semibold">Situação</h2>
        <ul className="text-sm space-y-1">
          <li>☁️ Backup automático no Google Drive: {st.configurado
            ? st.auto ? <>último em <b>{dataHora(st.auto.quando)}</b> — {st.auto.ok ? <span className="text-green-700">{st.auto.msg}</span> : <span className="text-red-700">{st.auto.msg}</span>}</> : <>configurado, ainda não rodou (roda todo <b>domingo às 6h</b>).</>
            : <span className="text-amber-700">não configurado — siga o passo a passo abaixo (uma vez só).</span>}</li>
          <li>⬇️ Último backup baixado neste site: {st.baixado ? <b>{dataHora(st.baixado)}</b> : "nunca"}</li>
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          <a href="/api/backup" className="btn">⬇️ Baixar backup agora (.json)</a>
          <a href="/api/exportar" className="btn-sec">📊 Planilha Excel (para ler)</a>
          {st.configurado && <form action={enviarAgora}><button className="btn-sec">☁️ Enviar ao Google Drive agora</button></form>}
        </div>
        <p className="text-xs text-gray-500">O .json é o backup completo, que dá para restaurar. A planilha Excel é para você ler e consultar, não para restaurar. Os PDFs dos Documentos vão para o Google Drive um a um (no backup automático).</p>
      </section>

      <details className="card p-4" open={!st.configurado}>
        <summary className="font-semibold cursor-pointer">☁️ Configurar o backup automático no seu Google Drive (uma vez só)</summary>
        <ol className="list-decimal pl-5 mt-3 space-y-3 text-sm">
          <li><b>Invente um segredo</b> (uma senha longa só para o backup). Pode usar esta, gerada agora: <code className="px-1.5 py-0.5 rounded bg-gray-100 select-all break-all">{sugestao}</code></li>
          <li>Abra <a href="https://script.google.com/home/projects/create" target="_blank" className="underline text-[#147a3d]">script.google.com → Novo projeto</a>, apague o que estiver lá e cole o código abaixo. Na 3ª linha, troque <code>COLE_AQUI_O_BACKUP_SEGREDO</code> pelo seu segredo. Dê um nome ao projeto (ex.: “Backup Gestão”) e salve (💾).
            <textarea readOnly rows={8} className="campo mt-2 font-mono text-xs" defaultValue={SCRIPT_DRIVE} />
            <span className="text-xs text-gray-500">Dica: clique no quadro, aperte Ctrl+A (selecionar tudo) e Ctrl+C (copiar).</span></li>
          <li>Clique em <b>Implantar → Nova implantação</b>. Na engrenagem, escolha <b>App da Web</b>. Em “Executar como”, deixe <b>Eu</b>; em “Quem pode acessar”, escolha <b>Qualquer pessoa</b>. Clique em <b>Implantar</b>, autorize com sua conta Google (se aparecer “App não verificado”, clique em Avançado → Acessar) e <b>copie o URL do app da Web</b> (termina em <code>/exec</code>).</li>
          <li>Na <b>Vercel</b> (projeto gestao-financas-julio → Settings → Environment Variables), crie 3 variáveis:
            <ul className="list-disc pl-5 mt-1">
              <li><code>BACKUP_URL</code> = o URL copiado no passo 3</li>
              <li><code>BACKUP_SEGREDO</code> = o mesmo segredo do passo 1</li>
              <li><code>CRON_SECRET</code> = outra senha longa qualquer (a Vercel usa para chamar o backup semanal)</li>
            </ul></li>
          <li>Em <b>Deployments → ⋯ → Redeploy</b>. Volte aqui e clique em <b>“Enviar ao Google Drive agora”</b> para testar: deve aparecer a pasta <b>“Gestão Julio - Backups”</b> no seu Drive.</li>
        </ol>
        <p className="text-xs text-gray-500 mt-3">Depois disso, todo domingo às 6h o site manda sozinho uma cópia; o Drive guarda as 12 mais recentes (cerca de 3 meses). O “Qualquer pessoa” só permite <i>enviar</i> para o script, e ele recusa quem não tiver o segredo — ninguém consegue ler seus arquivos por ali.</p>
      </details>

      <details className="card p-4">
        <summary className="font-semibold cursor-pointer text-red-700">♻️ Restaurar um backup</summary>
        <form action={restaurar} className="mt-3 space-y-3 text-sm">
          <p className="text-red-700"><b>Atenção:</b> restaurar <b>substitui todos os dados atuais</b> (lançamentos, parcelas, fixos, cartões, metas, categorias, orçamento, patrimônio) pelos do arquivo. Os Documentos guardados e a senha não mudam. Se der qualquer erro, nada é alterado. Baixe um backup de agora antes, por garantia.</p>
          <div className="grid sm:grid-cols-[1fr_14rem_auto] gap-3 items-end">
            <div><label className="rotulo">Arquivo de backup (.json)</label><input name="arquivo" type="file" accept=".json,application/json" className="campo" required /></div>
            <div><label className="rotulo">Digite RESTAURAR para confirmar</label><input name="confirmar" className="campo" autoComplete="off" required /></div>
            <button className="btn !bg-red-700 hover:!bg-red-800">Restaurar</button>
          </div>
        </form>
      </details>
    </div>
  );
}
