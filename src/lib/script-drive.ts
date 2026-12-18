/** Código do Google Apps Script que recebe o backup e guarda no Google Drive do usuário. */
export const SCRIPT_DRIVE = `// Gestão Julio — recebe o backup semanal do site e guarda no seu Google Drive.
// 1) Troque o texto abaixo pelo MESMO valor de BACKUP_SEGREDO que você colocou na Vercel.
const SEGREDO = 'COLE_AQUI_O_BACKUP_SEGREDO';
const PASTA = 'Gestão Julio - Backups';
const MANTER = 12; // quantos backups de dados guardar (os mais antigos vão para a lixeira)

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.segredo !== SEGREDO) return resposta({ ok: false, erro: 'segredo não confere' });
    const raiz = pasta(PASTA, DriveApp.getRootFolder());
    if (d.tipo === 'dados') {
      raiz.createFile(Utilities.newBlob(d.conteudo, 'application/json', d.nome));
      limpar(raiz);
    } else if (d.tipo === 'documento') {
      const docs = pasta('Documentos', raiz);
      if (!docs.getFilesByName(d.nome).hasNext())
        docs.createFile(Utilities.newBlob(Utilities.base64Decode(d.base64), d.mime, d.nome));
    }
    return resposta({ ok: true });
  } catch (err) {
    return resposta({ ok: false, erro: String(err) });
  }
}

function pasta(nome, dentro) {
  const it = dentro.getFoldersByName(nome);
  return it.hasNext() ? it.next() : dentro.createFolder(nome);
}

function limpar(raiz) {
  const arquivos = [];
  const it = raiz.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().indexOf('gestao-backup-') === 0) arquivos.push(f);
  }
  arquivos.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  arquivos.slice(MANTER).forEach((f) => f.setTrashed(true));
}

function resposta(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
`;
