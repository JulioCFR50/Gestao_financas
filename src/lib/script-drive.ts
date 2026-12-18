/** Código do Google Apps Script que recebe o backup e guarda no Google Drive do usuário (versão 3). */
export const SCRIPT_DRIVE = `// Gestão Julio — recebe o backup semanal do site e guarda no seu Google Drive e manda os lembretes de cobrança por e-mail. (versão 3)
// 1) Troque o texto abaixo pelo MESMO valor de BACKUP_SEGREDO que você colocou na Vercel.
const SEGREDO = 'COLE_AQUI_O_BACKUP_SEGREDO';
const PASTA = 'Gestão Julio - Backups';

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.segredo !== SEGREDO) return resposta({ ok: false, erro: 'segredo não confere' });
    const raiz = pasta(PASTA, DriveApp.getRootFolder());
    if (d.tipo === 'dados') {
      // backup completo (.json), o que serve para restaurar
      raiz.createFile(Utilities.newBlob(d.conteudo, 'application/json', d.nome));
      limpar(raiz, 'gestao-backup-', d.manter || 4);
    } else if (d.tipo === 'arquivo') {
      // planilha Excel e relatório PDF: fica só a versão mais recente
      raiz.createFile(Utilities.newBlob(Utilities.base64Decode(d.base64), d.mime, d.nome));
      limpar(raiz, d.prefixo, d.manter || 1);
    } else if (d.tipo === 'email') {
      // lembrete de cobrança: vai para o seu próprio Gmail
      MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: d.assunto, htmlBody: d.html, body: d.texto || '' });
    } else if (d.tipo === 'documento') {
      const docs = pasta('Documentos', raiz);
      if (!docs.getFilesByName(d.nome).hasNext())
        docs.createFile(Utilities.newBlob(Utilities.base64Decode(d.base64), d.mime, d.nome));
    }
    return resposta({ ok: true, versao: 3 });
  } catch (err) {
    return resposta({ ok: false, erro: String(err) });
  }
}

// Rode esta função UMA vez no editor (botão Executar) para autorizar o envio de e-mails.
function autorizarEmail() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Gestão Julio: lembretes por e-mail ativados',
    'Pronto! Os lembretes de cobrança vão chegar neste e-mail um dia antes do vencimento do cartão.');
}

function pasta(nome, dentro) {
  const it = dentro.getFoldersByName(nome);
  return it.hasNext() ? it.next() : dentro.createFolder(nome);
}

// manda para a lixeira as cópias mais antigas que começam com "prefixo", deixando as "manter" mais novas
function limpar(raiz, prefixo, manter) {
  const arquivos = [];
  const it = raiz.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().indexOf(prefixo) === 0) arquivos.push(f);
  }
  arquivos.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  arquivos.slice(manter).forEach((f) => f.setTrashed(true));
}

function resposta(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
`;
