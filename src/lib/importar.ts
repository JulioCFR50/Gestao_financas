// Leitura de extratos/faturas e preparação da prévia de importação.
import ExcelJS from "exceljs";
import { q, transacao, type Comando } from "./db";
import { cartoes, categorias, diaDoFixo, fixos, pagosDosFixos, type Fixo } from "./financas";
import { acharFatura, categoriaFatura, pagamentosLidos, totaisDeFaturas } from "./pagfatura";
import { hojeSP } from "./datas";

export type LinhaImport = {
  /** Identificador da linha na prévia */
  n: number;
  incluir: boolean;
  data: string;            // AAAA-MM-DD (data da compra)
  descricao: string;
  original: string;        // texto como veio do banco
  valor: number;           // valor da parcela (ou da compra à vista); sempre positivo
  parcelaAtual: number;    // 1 quando à vista
  parcelas: number;        // 1 quando à vista
  entrada: boolean;        // dinheiro entrando (crédito/estorno/salário)
  tipo: string;
  categoria: string;
  situacao: "novo" | "duplicado" | "ignorado";
  motivo?: string;
  /** Nº do documento no extrato (quando o banco informa) */
  doc?: string;
  /** Quando a linha é o valor real de um fixo (ex.: salário): confirma o fixo em vez de criar lançamento */
  fixoId?: number;
  fixoMes?: string;        // AAAA-MM
  fixoNome?: string;
  /** Fixo a criar na gravação (quando ainda não existe um fixo de salário/adiantamento) */
  fixoNovo?: { descricao: string; dia: number; dia_util: number | null };
  /** Fatura do cartão: esta linha é um pagamento da fatura (guardado para reconhecer o Pix no extrato) */
  pagFatura?: boolean;
  /** Lançamento do banco (Pix) que paga esta fatura e vai virar Transferência */
  transfId?: number;
  /** Mês em que a entrada conta (AAAA-MM), quando é o crédito do mês seguinte */
  competencia?: string;
  /** Lançamento já existente que vai receber o nome de quem recebeu/pagou (extrato em PDF) */
  enriquecerId?: number;
  enriquecer?: { descricao: string; categoria: string; transferencia: boolean };
};

export type Destino = { tipo: "cartao"; cartao: number } | { tipo: "conta"; forma: string };

/** Informações da fatura lidas do próprio arquivo (quando o banco informa). */
export type InfoFatura = {
  /** Mês da fatura, AAAA-MM-01 (ex.: "Fatura - Janeiro/2027") */
  mes?: string;
  /** Data de fechamento informada no arquivo, AAAA-MM-DD */
  fechamento?: string;
  /** Dia de fechamento atualmente cadastrado no cartão */
  fechamentoCadastrado?: number | null;
  /** Data de vencimento informada no arquivo, AAAA-MM-DD (Mercado Pago) */
  vencimento?: string;
  vencimentoCadastrado?: number | null;
  /** Resumo do contracheque, quando o arquivo é o recibo de pagamento */
  contracheque?: Contracheque;
  /** Saldo final informado no extrato da conta (Bradesco/Flash) */
  saldo?: { valor: number; data: string; conta?: string; atualizado?: boolean };
  /** PDF do contracheque guardado em Documentos */
  documento?: { id: number; novo: boolean };
};

const MESES_NOME = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// ---------------------------------------------------------------- utilidades

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Chave usada para lembrar categorias: maiúsculas, sem acento, sem números e sem espaços extras. */
export function chaveDescricao(s: string) {
  return semAcento(s).toUpperCase().replace(/[0-9*#@.\-_/]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

/** Tira o "BR" que o banco cola no fim e espaços repetidos. */
export function limparDescricao(s: string) {
  let t = String(s ?? "").replace(/\s+/g, " ").trim();
  if (/ BRA$/.test(t)) t = t.slice(0, -4).trim();            // Flash e outros: "... PAULISTA BRA"
  else if (/\S{5,}BRA$/.test(t)) t = t.slice(0, -3).trim();  // Itaú cola o país na cidade: "SAO PAULOBRA" (não mexe em OBRA, COBRA…)
  else if (/BR$/.test(t) && t.length > 4) t = t.slice(0, -2).trim();
  return t;
}

const dataIso = (d: Date) => {
  // datas do Excel chegam em UTC à meia-noite: usar os campos UTC evita voltar um dia
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dia = d.getUTCDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
};

function lerDataTexto(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) return dataIso(v);
  const s = String(v ?? "").trim();
  let m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

function lerNumero(v: unknown): number | null {
  if (typeof v === "number") return v;
  let s = String(v ?? "").replace(/R\$|\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return isFinite(n) ? n : null;
}

const valorCelula = (c: ExcelJS.CellValue): unknown => {
  if (c && typeof c === "object" && !(c instanceof Date)) {
    const o = c as any;
    if ("result" in o) return o.result;
    if ("text" in o) return o.text;
    if ("richText" in o) return o.richText.map((r: any) => r.text).join("");
  }
  return c;
};

// ---------------------------------------------------------------- leitores

type Bruta = { data: string; texto: string; valor: number; parcelaAtual: number; parcelas: number; doc?: string; original?: string; proprio?: boolean };

/**
 * Planilha da fatura do Porto Seguro (Porto Bank): abas "nacional"/"internacional",
 * colunas Data (dd/mm, sem ano) | descrição com a parcela grudada no fim ("PLAYSTATIO03/04") | Crédito | Débito | Total | Cartão.
 * O ano e o mês da fatura vêm do nome do arquivo ("Fatura_Porto_Seguro_2027-01-18.xlsx" = vencimento 18/01/2027).
 */
async function lerXlsxPorto(buf: ArrayBuffer, nomeArquivo: string): Promise<{ brutas: Bruta[]; info: InfoFatura }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const info: InfoFatura = {};
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(nomeArquivo);       // 2027-01-18
  const br = /(\d{2})[-_.](\d{2})[-_.](\d{4})/.exec(nomeArquivo);  // 18-01-2027
  const hoje = hojeSP();
  const venc = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : br ? `${br[3]}-${br[2]}-${br[1]}` : hoje;
  if (iso || br) info.mes = `${venc.slice(0, 7)}-01`;
  const out: Bruta[] = [];
  for (const ws of wb.worksheets) {
    let cols: { data: number; texto: number; cred: number; deb: number } | null = null;
    ws.eachRow((row) => {
      const vals = Array.from(row.values as ExcelJS.CellValue[], (c) => valorCelula(c ?? null));
      const textos = vals.map((x) => semAcento(String(x ?? "")).trim().toLowerCase());
      if (!cols) {
        const iCred = textos.indexOf("credito"), iDeb = textos.indexOf("debito");
        if (iCred > 0 && iDeb > 0 && textos.includes("cartao")) cols = { data: 1, texto: 2, cred: iCred, deb: iDeb };
        return;
      }
      const dm = /^(\d{2})\/(\d{2})$/.exec(String(vals[cols.data] ?? "").trim());
      if (!dm) return; // nome do titular, linha de TOTAL…
      // ano: o mais recente em que a data não passa do vencimento
      let ano = Number(venc.slice(0, 4));
      if (`${ano}-${dm[2]}-${dm[1]}` > venc) ano--;
      let texto = String(vals[cols.texto] ?? "").replace(/\s+/g, " ").trim();
      let parcelaAtual = 1, parcelas = 1;
      const p = /(\d{2})\/(\d{2})$/.exec(texto);
      if (p && Number(p[2]) > 1 && Number(p[1]) <= Number(p[2])) {
        parcelaAtual = Number(p[1]); parcelas = Number(p[2]); texto = texto.slice(0, -5).trim();
      }
      const deb = lerNumero(vals[cols.deb]), cred = lerNumero(vals[cols.cred]);
      const valor = deb ? Math.abs(deb) : cred ? -Math.abs(cred) : null; // positivo = compra
      if (valor === null || !texto) return;
      out.push({ data: `${ano}-${dm[2]}-${dm[1]}`, texto, valor, parcelaAtual, parcelas });
    });
  }
  return { brutas: out, info };
}

/**
 * Fatura do cartão Mercado Pago em PDF ("Detalhes de consumo"):
 *   "09/10 MERCADOLIVRE*MERCADOLIVRE Parcela 2 de 6 R$ 16,94" (uma linha por compra, por cartão Visa/Master)
 * Fechamento e vencimento vêm do próprio PDF ("Fechamento da fatura 09/12/2026", "Vencimento: 14/12/2026").
 */
export function lerPdfMercadoPago(texto: string): { brutas: Bruta[]; info: InfoFatura } {
  const info: InfoFatura = {};
  const br = (s: string) => `${s.slice(6, 10)}-${s.slice(3, 5)}-${s.slice(0, 2)}`;
  const venc = /Vencimento:?\s*(\d{2}\/\d{2}\/\d{4})/.exec(texto) ?? /Vence em\s*(\d{2}\/\d{2}\/\d{4})/.exec(texto);
  const fech = /Fechamento da fatura\s*(\d{2}\/\d{2}\/\d{4})/.exec(texto);
  if (venc) info.vencimento = br(venc[1]);
  if (fech) info.fechamento = br(fech[1]);
  // a fatura "do mês M" é a que fecha no mês M (igual ao resto do site)
  const ref = info.fechamento ?? info.vencimento;
  if (ref) info.mes = `${ref.slice(0, 7)}-01`;
  const limite = ref ?? new Date().toISOString().slice(0, 10);
  const out: Bruta[] = [];
  let secao: "fora" | "pagamentos" | "cartao" = "fora";
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.replace(/\s+/g, " ").trim();
    if (/^Movimentações na fatura/i.test(linha)) { secao = "pagamentos"; continue; }
    if (/^Cartão (Visa|Master|Mastercard|Elo)/i.test(linha)) { secao = "cartao"; continue; }
    if (/^(Seu cartão de crédito|Datas importantes|Julio|Vencimento:)/i.test(linha) && secao !== "fora" && !/^\d{2}\//.test(linha)) {
      if (/^(Seu cartão de crédito|Datas importantes)/i.test(linha)) secao = "fora";
      continue;
    }
    if (secao === "fora") continue;
    const m = /^(\d{2})\/(\d{2}) (.+?)(?: Parcela (\d+) de (\d+))? (-)?R\$ ?(-)?([\d.]+,\d{2})$/.exec(linha);
    if (!m) continue;
    // ano: o mais recente em que a data não passa do fechamento
    let ano = Number(limite.slice(0, 4));
    if (`${ano}-${m[2]}-${m[1]}` > limite) ano--;
    let valor = lerNumero(m[8]) ?? 0;
    // pagamentos e estornos entram negativos (e ficam de fora da importação do cartão)
    if (secao === "pagamentos" || m[6] || m[7] || /^(PAGAMENTO|ESTORNO|CR[EÉ]DITO)/i.test(m[3])) valor = -Math.abs(valor);
    out.push({ data: `${ano}-${m[2]}-${m[1]}`, texto: m[3].trim(), valor,
      parcelaAtual: m[4] ? Number(m[4]) : 1, parcelas: m[5] ? Number(m[5]) : 1 });
  }
  return { brutas: out, info };
}

const FORMAS_CONTA: Record<string, string[]> = { "Pix": ["Pix", "Débito"], "Débito": ["Pix", "Débito"] };
const formasDaMesmaConta = (forma: string) => FORMAS_CONTA[forma] ?? [forma];

/** Empresas que recebem o pagamento da fatura de cada cartão (pelo nome do banco cadastrado no cartão). */
const EMISSORES: [RegExp, RegExp][] = [
  [/LUIZACRED|LUIZA ?CRED/, /LUIZA|MAGALU/],
  [/PORTOSEG|PORTO SEGURO|PORTO BANK/, /PORTO/],
  [/ITAU ?UNIBANCO|ITAUCARD|ITAU CARD/, /HIPER|CRED ?CARD|CREDICARD|ITAU/],
  [/MERCADO ?PAGO/, /MERCADO ?PAGO/],
  [/MAREE|SHOPEE/, /SHOPEE/],
  [/NU PAGAMENTOS|NUBANK/, /\bNU\b|NUBANK/],
  [/BANCO INTER\b/, /INTER\b/],
  [/CEA PAY/, /C ?& ?A|\bCEA\b/],
  [/MIDWAY/, /RIACHUELO|MIDWAY/],
];
function emissorDeCartao(textoUp: string, cards: { banco: string; numero: number }[]) {
  for (const [emp, nomeCartao] of EMISSORES) {
    if (!emp.test(textoUp)) continue;
    const c = cards.find((x) => nomeCartao.test(semAcento(x.banco || "").toUpperCase()));
    if (c) return c.banco;
  }
  return null;
}

/**
 * Extrato da conta corrente do Bradesco em PDF (app Bradesco Celular).
 * Cada movimento tem o histórico numa linha e, na de baixo, para quem foi / de quem veio:
 *   "PIX QR CODE DINAMICO" / "DES: POSTO AVENIDA 30/11 0641336 56,14 2.562,90"
 * Crédito ou débito sai da variação do saldo (a coluna em branco some no texto do PDF).
 */
export function lerPdfBradesco(texto: string): { brutas: Bruta[]; saldo?: { valor: number; data: string } } {
  const out: Bruta[] = [];
  const num = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
  let data = "", pend: string | null = null, saldoAnt: number | null = null, ultimo: { valor: number; data: string } | undefined;
  const ENTRADA = /RECEBID|TRANSF SALDO|RENTAB|DEVOLUCAO|ESTORNO|CREDITO (?!PESSOAL)|DEPOSITO|RESGATE/;
  // dono da conta ("Nome: JULIO CESAR DE FRANCA RODRIGUES"): Pix para/de si mesmo é transferência entre contas suas
  const titular = semAcento(/Nome:\s*(.+)/.exec(texto)?.[1] ?? "").toUpperCase().split(/\s+/).slice(0, 3).join(" ");
  for (const bruta of texto.split(/\r?\n/)) {
    let linha = bruta.replace(/\s+/g, " ").trim();
    if (!linha || /^(Bradesco Celular|Data:|Nome:|Extrato de:|Data Hist|Total |Saldo Anterior|SALDO ANTERIOR)/i.test(linha)) {
      const ant = /SALDO ANTERIOR\s+(-?[\d.]+,\d{2})$/i.exec(linha);
      if (ant) saldoAnt = num(ant[1]);
      continue;
    }
    const d = /^(\d{2})\/(\d{2})\/(\d{4})\s+(.*)$/.exec(linha);
    if (d) { data = `${d[3]}-${d[2]}-${d[1]}`; linha = d[4]; pend = null; }
    const m = /^(.*?)\s*(?:(\d{2}\/\d{2})\s+)?(\d{6,8})\s+([\d.]+,\d{2})\s+(-?[\d.]+,\d{2})$/.exec(linha);
    if (!m || !data) { pend = linha; continue; }
    const hist = (pend ?? m[1]).trim();
    const det = pend ? m[1].trim() : "";
    pend = null;
    const valor = num(m[4]), saldo = num(m[5]);
    const histUp = semAcento(hist).toUpperCase();
    let entrada: boolean;
    if (saldoAnt != null && Math.abs(Math.abs(saldo - saldoAnt) - valor) <= 0.011) entrada = saldo > saldoAnt;
    else entrada = ENTRADA.test(histUp);
    saldoAnt = saldo;
    ultimo = { valor: saldo, data };
    const pessoa = /^(DES|REM):\s*(.+)$/.exec(det);
    const nome = pessoa ? pessoa[2].trim() : det;
    const ehPix = /^PIX|DEVOLUCAO PIX/.test(histUp);
    const textoDesc = pessoa && ehPix
      ? (pessoa[1] === "REM" ? `Pix de ${nome}` : `Pix para ${nome}`)
      : nome ? `${hist} - ${nome}` : hist;
    out.push({
      data, texto: textoDesc, valor: entrada ? -valor : valor, parcelaAtual: 1, parcelas: 1,
      doc: String(Number(m[3])), original: [hist, det, m[2] ? `(feito em ${m[2]})` : ""].filter(Boolean).join(" "),
      proprio: !!pessoa && titular.split(" ").length === 3 && semAcento(nome).toUpperCase().startsWith(titular),
    });
  }
  return { brutas: out, saldo: ultimo };
}

/** Planilha de fatura do Itaú/Credicard (colunas Data, Lançamento, Parcelamento, Valor). */
async function lerXlsxItau(buf: ArrayBuffer): Promise<{ brutas: Bruta[]; info: InfoFatura }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const out: Bruta[] = [];
  const info: InfoFatura = {};
  let proximaEhVencimento = -1;
  for (const ws of wb.worksheets) {
    let cols: Record<string, number> | null = null;
    ws.eachRow((row) => {
      // Array.from preenche as colunas vazias (o ExcelJS devolve um array com "buracos")
      const vals = Array.from(row.values as ExcelJS.CellValue[], (c) => valorCelula(c ?? null));
      const textos = vals.map((v) => semAcento(String(v ?? "")).trim().toLowerCase());
      // mês da fatura ("Fatura Aberta - Janeiro/2027") e data de fechamento ("fechamento, em 08/01/2027")
      for (const t of textos) {
        if (!info.mes && t.includes("fatura")) {
          const m = new RegExp(`(${MESES_NOME.join("|")})\\s*(?:/|de)?\\s*(\\d{4})`).exec(t);
          if (m) info.mes = `${m[2]}-${String(MESES_NOME.indexOf(m[1]) + 1).padStart(2, "0")}-01`;
        }
        if (!info.fechamento) {
          const f = /fechamento[^0-9]{0,20}(\d{2})\/(\d{2})\/(\d{4})/.exec(t);
          if (f) info.fechamento = `${f[3]}-${f[2]}-${f[1]}`;
        }
      }
      // vencimento: o valor fica na linha de baixo, na mesma coluna do rótulo
      if (proximaEhVencimento > 0 && !info.mes) {
        const d = lerDataTexto(vals[proximaEhVencimento]);
        if (d) info.mes = `${d.slice(0, 7)}-01`;
      }
      proximaEhVencimento = textos.indexOf("vencimento");
      if (!cols) {
        const iData = textos.indexOf("data");
        const iLanc = textos.findIndex((t) => t === "lancamento" || t === "descricao" || t === "estabelecimento");
        const iValor = textos.findIndex((t) => t === "valor" || t.startsWith("valor (r$)") || t === "valor em r$");
        if (iData > 0 && iLanc > 0 && iValor > 0) {
          cols = { data: iData, texto: iLanc, valor: iValor, parc: textos.findIndex((t) => t.startsWith("parcel")) };
        }
        return;
      }
      if (textos.some((t) => t.startsWith("subtotal") || t.startsWith("total"))) { cols = null; return; }
      const data = lerDataTexto(vals[cols.data]);
      const valor = lerNumero(vals[cols.valor]);
      const texto = String(vals[cols.texto] ?? "").trim();
      if (!data || valor === null || !texto) return;
      let parcelaAtual = 1, parcelas = 1;
      const pt = cols.parc > 0 ? String(vals[cols.parc] ?? "") : texto;
      const m = /(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})/i.exec(pt);
      if (m && Number(m[2]) > 1) { parcelaAtual = Number(m[1]); parcelas = Number(m[2]); }
      out.push({ data, texto, valor, parcelaAtual, parcelas });
    });
  }
  return { brutas: out, info };
}

/** OFX (padrão dos bancos). Valores negativos = saída. */
function lerOfx(txt: string): Bruta[] {
  const out: Bruta[] = [];
  const blocos = txt.split(/<STMTTRN>/i).slice(1);
  for (const b of blocos) {
    const tag = (t: string) => new RegExp(`<${t}>([^<\\r\\n]*)`, "i").exec(b)?.[1]?.trim() ?? "";
    const dt = tag("DTPOSTED");
    const valor = lerNumero(tag("TRNAMT"));
    const texto = tag("MEMO") || tag("NAME");
    if (!/^\d{8}/.test(dt) || valor === null || !texto) continue;
    const data = `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`;
    let parcelaAtual = 1, parcelas = 1;
    const m = /(\d{1,2})\s*\/\s*(\d{1,2})\s*$/.exec(texto) ?? /parc(?:ela)?\s*(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})/i.exec(texto);
    if (m && Number(m[2]) > 1 && Number(m[1]) <= Number(m[2])) { parcelaAtual = Number(m[1]); parcelas = Number(m[2]); }
    // no OFX de cartão a compra costuma vir negativa; guardamos o sinal invertido (positivo = saída)
    out.push({ data, texto, valor: -valor, parcelaAtual, parcelas });
  }
  return out;
}

/** Decodifica texto do banco: tenta UTF-8 (tirando o BOM) e, se não for, usa Latin-1 (Windows). */
function decodificar(buf: ArrayBuffer) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, ""); }
  catch { return new TextDecoder("latin1").decode(buf); }
}

/** Divide uma linha CSV respeitando aspas. */
function dividir(linha: string, sep: string) {
  const out: string[] = [];
  let atual = "", aspas = false;
  for (const ch of linha) {
    if (ch === '"') aspas = !aspas;
    else if (ch === sep && !aspas) { out.push(atual); atual = ""; }
    else atual += ch;
  }
  out.push(atual);
  return out.map((c) => c.trim());
}

/** CSV de extrato (Bradesco e parecidos): Data; Histórico/Descrição; [Docto]; Crédito; Débito  — ou uma coluna Valor com sinal. */
function lerCsv(txt: string): { brutas: Bruta[]; saldo?: { valor: number; data: string } } {
  const linhas = txt.split(/\r?\n/);
  const out: Bruta[] = [];
  const saldos: { data: string; valor: number; i: number }[] = [];
  let cols: { data: number; texto: number; doc: number; cred: number; deb: number; valor: number; saldo: number } | null = null;
  let sep = ";";
  for (const bruta of linhas) {
    if (!cols) {
      for (const sp of [";", ",", "\t"]) {
        const t = dividir(bruta, sp).map((c) => semAcento(c).toLowerCase());
        const iData = t.findIndex((c) => c === "data" || c.startsWith("data "));
        const iTexto = t.findIndex((c) => /^(historico|descricao|lancamento|estabelecimento|titulo|movimentacao)/.test(c));
        const iCred = t.findIndex((c) => c.startsWith("credito"));
        const iDeb = t.findIndex((c) => c.startsWith("debito"));
        const iValor = t.findIndex((c) => c === "valor" || c.startsWith("valor (") || c.startsWith("valor r$"));
        if (iData >= 0 && iTexto >= 0 && ((iCred >= 0 && iDeb >= 0) || iValor >= 0)) {
          sep = sp;
          cols = { data: iData, texto: iTexto, doc: t.findIndex((c) => c.startsWith("docto") || c.startsWith("documento")),
                   cred: iCred, deb: iDeb, valor: iValor, saldo: t.findIndex((c) => c.startsWith("saldo")) };
          break;
        }
      }
      continue;
    }
    const c = dividir(bruta, sep);
    const data = lerDataTexto(c[cols.data]);
    if (!data) { if (out.length && !c.some(Boolean)) break; continue; } // linha vazia depois dos lançamentos = fim
    const texto = c[cols.texto] ?? "";
    let valor: number | null;
    if (cols.cred >= 0 && cols.deb >= 0) {
      const cr = lerNumero(c[cols.cred]) ?? 0, db = lerNumero(c[cols.deb]) ?? 0;
      valor = db ? Math.abs(db) : cr ? -Math.abs(cr) : null; // positivo = saída
    } else {
      const v = lerNumero(c[cols.valor]);
      valor = v === null ? null : -v;
    }
    if (valor === null || !texto) continue;
    const doc = cols.doc >= 0 ? c[cols.doc] : "";
    out.push({ data, texto, valor, parcelaAtual: 1, parcelas: 1, doc });
    const sd = cols.saldo >= 0 ? lerNumero(c[cols.saldo]) : null;
    if (sd !== null) saldos.push({ data, valor: sd, i: saldos.length });
  }
  // saldo final = o da movimentação mais recente (o Flash lista do mais novo para o mais antigo; o Bradesco, ao contrário)
  let saldo: { valor: number; data: string } | undefined;
  if (saldos.length) {
    const desc = saldos[0].data > saldos[saldos.length - 1].data;
    const max = saldos.reduce((m, s) => (s.data > m ? s.data : m), "");
    const doDia = saldos.filter((s) => s.data === max);
    const ult = desc ? doDia[0] : doDia[doDia.length - 1];
    saldo = { valor: ult.valor, data: ult.data };
  }
  return { brutas: out, saldo };
}

/** Descrições genéricas do banco (não identificam o estabelecimento): não servem para lembrar categoria. */
export function descricaoGenerica(s: string) {
  return /^(PIX (ENVIADO|RECEBIDO|QR CODE( DINAMICO| ESTATICO)?|TRANSF.*)|TRANSFERENCIA.*|TED.*|DOC .*|SAQUE.*|DEPOSITO.*|PAGAMENTO|PAGTO|COMPRA (CARTAO|DEBITO).*)$/
    .test(semAcento(s).toUpperCase().trim());
}

// ---------------------------------------------------------------- categorias

const REGRAS: [RegExp, string][] = [
  [/\bUBER\b|\b99 ?(APP|POP|TAXI)\b|CABIFY/, "Uber/99"],
  [/IFOOD|IFD\*/, "iFood"],
  [/\bAVISA$|AVISO SMS|ANUIDADE|TARIFA|\bIOF\b|JUROS|ENCARGO|MULTA ATRASO|SEGURO (CARTAO|FATURA)|PROTECAO (CARTAO|PREMIADA)/, "Contas"],
  [/NETFLIX|SPOTIFY|PRIME ?VIDEO|AMAZON ?PRIME|DISNEY|HBO|\bMAX\b|GLOBOPLAY|YOUTUBE|DEEZER|APPLE\.COM|ICLOUD|GOOGLE ?(ONE|STORAGE|PLAY)|PLAYSTATIO|XBOX|PARAMOUNT|CRUNCHYROLL/, "Assinaturas"],
  [/DROGASIL|RAIA|PAGUE ?MENOS|DROGARIA|FARMACIA|FARMA|PANVEL|PACHECO|EXTRAFARMA|ULTRAFARMA/, "Saúde"],
  [/SUPERPET|\bPET\b|PET ?SHOP|\bPETZ\b|COBASI|VETERIN|RACAO/, "Pet"],
  [/CALCADO|TERNO|RENNER|RIACHUELO|\bC ?& ?A\b|\bCEA\b|SHEIN|ZARA|HERING|MARISA|CENTAURO|NETSHOES|DAFITI|CAMISA|MODA|ROUPA/, "Roupas"],
  [/POSTO|SHELL|IPIRANGA|PETROBRAS|\bBR MANIA|COMBUST|AUTO ?POSTO/, "Transporte"],
  [/SEGURO AUTO|AUTO SEGURO|MOTOS|AUTO ?PECAS|AUTOPECAS|MECANIC|OFICINA|PNEU|LAVA ?JATO|ESTACIONAMENTO|SEM ?PARAR|CONECTCAR|VELOE/, "Veiculo"],
  [/^(?!.*MERCADO ?(?:LIVR|LI\*|PAGO)).*(?:SUPERMERC|ATACAD|ASSAI|CARREFOUR|\bEXTRA\b|PAO DE ACUCAR|MERCADO(?!LI| ?LIVRE| ?PAGO)|HORTIFRUTI|SACOLAO|MATEUS|BOMPRECO|ATAKAREJO|ATACAREJO|ATACADAO|NORDESTAO|VAREJO|MERCEARIA|FRUTARIA|ACOUGUE|HIPER)/, "Mercado"],
  [/RESTAURANTE|LANCHONETE|ESPETINHO|PIZZA|PANIFICADORA|\bPAN\b|BURGER|MC ?DONALD|\bBK\b|OUTBACK|SUBWAY|PADARIA|CAFE|BAR |CHURRASC|SORVET|ACAI|DELIVERY/, "Comida fora"],
  [/MADEIRA|LEROY|TELHA ?NORTE|C ?& ?C\b|TOK ?& ?STOK|MOVEIS|ELETRO|CASAS BAHIA|MAGAZINE|MAGALU/, "Casa/Mobília"],
  [/SYMPLA|INGRESSO|CINEMA|CINEMARK|TEATRO|SHOW|EVENTIM|HOTEL|AIRBNB|BOOKING|LATAM|GOL |AZUL /, "Lazer"],
  [/ESCOLA|FACULDADE|UNIVERSIDADE|CURSO|TREINAMENT|UDEMY|ALURA|LIVRARIA|AMAZON ?KINDLE/, "Educação"],
  [/ACADEMIA|SMART ?FIT|BLUEFIT|CLINICA|LABORAT|HOSPITAL|MEDIC|ODONTO|DENTIST|UNIMED|HAPVIDA|AMIL/, "Saúde"],
  [/SALAO|BARBEAR|BELEZA|COSMETIC|BOTICARIO|NATURA|SEPHORA|MANICURE/, "Beleza"],
  [/ENERGIA|NEOENERGIA|CELPE|ENEL|LIGHT|SABESP|COMPESA|AGUA|ALUGUEL|CONDOMINIO|INTERNET|TELECOM|CLARO|VIVO|\bTIM\b|\bOI\b/, "Moradia"],
  [/IPVA|IPTU|DARF|DETRAN|RECEITA FEDERAL/, "Contas"],
  [/IGREJA|DIZIMO|DOACAO|OFERTA/, "Dízimo/Doações"],
  [/SALARIO|PROVENTO|PAGTO SAL|FOLHA|C\/SAL|CONTA SALARIO|RENTAB|RENDIMENTO|PIX RECEBIDO|TED RECEBIDA|DOC RECEBIDO/, "Receita"],
  [/FATURA|CARTAO DE CREDITO|PAGTO CARTAO|PAG CARTAO/, "Fatura do Cartão"],
];

const ESSENCIAIS = new Set(["Mercado", "Saúde", "Moradia", "Contas", "Transporte", "Veiculo", "Educação", "Necessidades", "Pet"]);

/** Acha a categoria cadastrada que corresponde a um nome "limpo" (sem emoji). */
function casarCategoria(nomeLimpo: string, cadastradas: string[]) {
  const alvo = semAcento(nomeLimpo).toLowerCase();
  return cadastradas.find((c) => semAcento(c).toLowerCase().replace(/[^a-z0-9/ ]/g, "").trim() === alvo) ?? "";
}

// ---------------------------------------------------------------- prévia

// ---------------------------------------------------------------- contracheque (PDF)

export type Contracheque = { competencia: string; liquido: number; adiantamento: number; bruto: number; descontos: number; empresa: string };

/** Lê o texto do recibo de pagamento: mês de competência, líquido e adiantamento já pago. */
export function lerContracheque(texto: string): Contracheque {
  const t = semAcento(texto).toUpperCase().replace(/[ \t]+/g, " ");
  const m = new RegExp(`(${MESES_NOME.join("|").toUpperCase()})\\s*\\/\\s*(\\d{4})`).exec(t);
  const liq = /LIQUIDO A RECEBER\s*:?\s*([\d.]+,\d{2})/.exec(t);
  if (!m || !liq) throw new Error("Não reconheci esse PDF como contracheque (procurei o mês de competência e o \"Líquido a receber\").");
  const valorDe = (re: RegExp) => { const r = re.exec(t); return r ? lerNumero(r[1]) ?? 0 : 0; };
  const adt = valorDe(/\bADT\.? SALARIO\s+[\d.]+\s+([\d.]+,\d{2})/) || valorDe(/ADIANTAMENTO[^\n\d]*\s+[\d.]+\s+([\d.]+,\d{2})/);
  const arred = valorDe(/ARRED\.? ADIANT\.?\s+[\d.]+\s+([\d.]+,\d{2})/);
  const tot = /TOTAL DE DESCONTOS\s*:?\s*([\d.]+,\d{2})\s+([\d.]+,\d{2})/.exec(t);
  const emp = /EMPRESA\s*:\s*(.+?)\s+CNPJ/.exec(t);
  return {
    competencia: `${m[2]}-${String(MESES_NOME.indexOf(m[1].toLowerCase()) + 1).padStart(2, "0")}`,
    liquido: lerNumero(liq[1]) ?? 0,
    // o adiantamento pago no dia 20 é o descontado + o arredondamento que volta no mês seguinte
    adiantamento: Math.round((adt + arred) * 100) / 100,
    bruto: tot ? lerNumero(tot[1]) ?? 0 : 0,
    descontos: tot ? lerNumero(tot[2]) ?? 0 : 0,
    empresa: emp ? emp[1].trim() : "",
  };
}

export async function textoDoPdf(buf: ArrayBuffer) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  // cópia: o leitor de PDF "consome" o buffer, e o original ainda é usado para guardar o arquivo
  const pdf = await getDocumentProxy(new Uint8Array(buf.slice(0)));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

/** Monta a prévia do contracheque: adiantamento (dia 20 do mês) e salário (5º dia útil do mês seguinte). */
async function previaContracheque(buf: ArrayBuffer, forma: string) {
  const cc = lerContracheque(await textoDoPdf(buf));
  const [ano, mes] = cc.competencia.split("-").map(Number);
  const prox = mes === 12 ? { ano: ano + 1, mes: 1 } : { ano, mes: mes + 1 };
  const lista = (await fixos()).filter((f) => f.tipo === "Renda");
  const fxAdt = lista.find((f) => /ADIANT|VALE/i.test(semAcento(f.descricao)));
  const fxSal = lista.find((f) => f !== fxAdt && /SALARIO|PAGAMENTO|CONTRA/i.test(semAcento(f.descricao)));
  const cats = (await categorias()).map((c) => c.nome);
  const receita = casarCategoria("Receita", cats);
  const chaveM = (a: number, m: number) => `${a}-${String(m).padStart(2, "0")}`;
  const itens: { descricao: string; valor: number; a: number; m: number; fx?: Fixo; novo: { descricao: string; dia: number; dia_util: number | null } }[] = [];
  if (cc.adiantamento > 0) itens.push({ descricao: "Adiantamento salarial", valor: cc.adiantamento, a: ano, m: mes, fx: fxAdt,
    novo: { descricao: "Adiantamento salarial", dia: 20, dia_util: null } });
  itens.push({ descricao: "Salário", valor: cc.liquido, a: prox.ano, m: prox.mes, fx: fxSal,
    novo: { descricao: "Salário", dia: 5, dia_util: 5 } });

  const pagos = await pagosDosFixos(itens.map((i) => chaveM(i.a, i.m)));
  const linhas: LinhaImport[] = [];
  for (const [n, it] of itens.entries()) {
    const regra = it.fx ?? ({ dia: it.novo.dia, dia_util: it.novo.dia_util } as Fixo);
    const data = `${chaveM(it.a, it.m)}-${String(diaDoFixo(regra, it.a, it.m)).padStart(2, "0")}`;
    const linha: LinhaImport = {
      n, incluir: true, data, descricao: it.fx?.descricao ?? it.descricao, original: `${it.descricao} ${MESES_NOME[mes - 1]}/${ano}${cc.empresa ? " · " + cc.empresa : ""}`,
      valor: it.valor, parcelaAtual: 1, parcelas: 1, entrada: true, tipo: "Renda", categoria: it.fx?.categoria || receita,
      situacao: "novo", fixoMes: chaveM(it.a, it.m),
    };
    const real = it.fx ? pagos.get(`${it.fx.id}|${linha.fixoMes}`) : undefined;
    if (it.fx && real != null && Math.abs(real - it.valor) <= 0.01) {
      linha.incluir = false; linha.situacao = "duplicado"; linha.motivo = `já confirmado no fixo "${it.fx.descricao}"`;
    } else if (it.fx) {
      linha.fixoId = it.fx.id; linha.fixoNome = it.fx.descricao;
      linha.motivo = `confirma o fixo "${it.fx.descricao}" (previsto ${it.fx.valor.toFixed(2).replace(".", ",")})`;
    } else {
      linha.fixoNovo = it.novo; linha.fixoNome = `${it.novo.descricao} (novo fixo, ${it.novo.dia_util ? it.novo.dia_util + "º dia útil" : "dia " + it.novo.dia})`;
      linha.motivo = `cria o fixo "${it.novo.descricao}" e marca este mês como recebido`;
      // já lançado à mão?
      const ja = await q(`SELECT 1 FROM lancamentos WHERE tipo='Renda' AND abs(valor - $1) <= 0.01 AND data BETWEEN $2::date - 5 AND $2::date + 5`, [it.valor, data]);
      if (ja.length) { linha.incluir = false; linha.situacao = "duplicado"; linha.motivo = "já lançado (mesmo valor, data próxima)"; delete linha.fixoNovo; }
    }
    linhas.push(linha);
  }
  return { linhas, info: { contracheque: cc } as InfoFatura };
}

export async function prepararPrevia(nomeArquivo: string, buf: ArrayBuffer, destino: Destino):
  Promise<{ linhas: LinhaImport[]; info: InfoFatura; destino?: Destino }> {
  const nome = nomeArquivo.toLowerCase();
  let textoPdf = "";
  if (nome.endsWith(".pdf")) {
    textoPdf = await textoDoPdf(buf);
    const ehFaturaMP = /Detalhes de consumo/i.test(textoPdf) && /(Mercado ?Pago|Movimentações na fatura)/i.test(textoPdf);
    const ehExtratoBradesco = /Bradesco/i.test(textoPdf) && /Data\s+Hist[oó]rico\s+Docto/i.test(textoPdf);
    if (ehExtratoBradesco) {
      if (destino.tipo !== "conta" || destino.forma === "Vale-alimentação") destino = { tipo: "conta", forma: "Débito" };
      textoPdf = "";
      const r = lerPdfBradesco(await textoDoPdf(buf));
      return montarPrevia(r.brutas, r.saldo ? { saldo: r.saldo } : {}, destino);
    }
    if (!ehFaturaMP && /Parcela\s+\d+\s*(de|\/)\s*\d+/i.test(textoPdf) && /Benefici[aá]rio|Pagador/i.test(textoPdf))
      throw new Error("Esse PDF é o boleto de um financiamento. Cadastre em 🏍️ Financiamentos → “Cadastrar pelo boleto”: lá o site lê o boleto e passa a acompanhar as parcelas.");
    if (!ehFaturaMP) return previaContracheque(buf, destino.tipo === "conta" ? destino.forma : "Débito");
    if (destino.tipo !== "cartao") throw new Error("Essa é a fatura do cartão Mercado Pago: em “Esse arquivo é de”, escolha o cartão do Mercado Pago.");
  }
  let brutas: Bruta[];
  let info: InfoFatura = {};
  if (textoPdf) ({ brutas, info } = lerPdfMercadoPago(textoPdf));
  else if (nome.endsWith(".xlsx")) {
    ({ brutas, info } = await lerXlsxItau(buf));
    if (!brutas.length) ({ brutas, info } = await lerXlsxPorto(buf, nomeArquivo)); // Porto Seguro
  }
  else if (nome.endsWith(".ofx") || nome.endsWith(".qfx")) brutas = lerOfx(decodificar(buf));
  else if (nome.endsWith(".csv") || nome.endsWith(".txt")) {
    const r = lerCsv(decodificar(buf));
    brutas = r.brutas;
    if (r.saldo && destino.tipo === "conta") info = { ...info, saldo: r.saldo };
  }
  else throw new Error("Formato não suportado. Envie a fatura em .xlsx (Itaú, Porto) ou .pdf (Mercado Pago), o extrato em .ofx ou .csv (Bradesco, Flash) ou o contracheque em .pdf.");
  return montarPrevia(brutas, info, destino);
}

/** Da lista de movimentos lidos à prévia: categorias, duplicados, fixos, pagamentos de fatura. */
async function montarPrevia(brutas: Bruta[], info: InfoFatura, destino: Destino):
  Promise<{ linhas: LinhaImport[]; info: InfoFatura; destino: Destino }> {
  if (!brutas.length) throw new Error("Não encontrei lançamentos nesse arquivo. Confira se é a fatura/extrato exportado pelo banco.");

  if (destino.tipo === "cartao") {
    const r = await q<{ fechamento: number | null; vencimento: number | null }>(`SELECT fechamento, vencimento FROM cartoes WHERE numero=$1`, [destino.cartao]);
    info.fechamentoCadastrado = r[0]?.fechamento ?? null;
    info.vencimentoCadastrado = r[0]?.vencimento ?? null;
  } else info = info.saldo ? { saldo: info.saldo } : {};   // extrato de conta: só o saldo interessa
  const cats = (await categorias()).map((c) => c.nome);
  const aprendidas = new Map(
    (await q<{ chave: string; categoria: string; tipo: string }>(`SELECT chave, categoria, tipo FROM regras_categoria`))
      .map((r) => [r.chave, r])
  );

  // o que já existe, para marcar duplicados
  const datas = brutas.map((b) => b.data).sort();
  const ini = datas[0], fim = datas[datas.length - 1];
  const existentesParc = destino.tipo === "cartao"
    ? await q<{ data: string; parcelas: number; valor_total: number }>(
        `SELECT to_char(data,'YYYY-MM-DD') AS data, parcelas, valor_total::float AS valor_total FROM parcelados WHERE cartao=$1`,
        [destino.cartao])
    : [];
  const forma = destino.tipo === "cartao" ? `Cartão ${String(destino.cartao).padStart(2, "0")}` : destino.forma;
  const existentesLanc = await q<{ id: number; data: string; valor: number; descricao: string; categoria: string; tipo: string; obs: string; usado?: boolean }>(
    `SELECT id, to_char(data,'YYYY-MM-DD') AS data, valor::float AS valor, descricao, categoria, tipo, obs FROM lancamentos
      WHERE forma = ANY($1) AND data BETWEEN $2 AND $3`,
    [formasDaMesmaConta(forma), ini, fim]);

  // pagamento de fatura com Pix: na fatura, acha o Pix já lançado do banco; no extrato, acha a fatura que o Pix paga
  const catFatura = await categoriaFatura();
  const cardsAll = await cartoes();
  const pixDoBanco = destino.tipo === "cartao"
    ? await q<{ id: number; data: string; valor: number; usado?: boolean }>(
        `SELECT id, to_char(data,'YYYY-MM-DD') AS data, valor::float AS valor FROM lancamentos
          WHERE tipo IN ('Necessidades','Desejos') AND forma NOT LIKE 'Cartão%' AND data BETWEEN $1::date - 5 AND $2::date + 6`, [ini, fim])
    : [];
  const pagsLidos = destino.tipo === "conta" ? await pagamentosLidos(ini, fim) : [];
  const totaisFat = destino.tipo === "conta" ? await totaisDeFaturas(ini, fim, cardsAll) : [];
  const totalUsado = new Set<string>();
  const dBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const somaDias = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

  const linhas = brutas.map((b, i) => {
    const descricao = limparDescricao(b.texto);
    const textoUp = semAcento(`${b.texto} ${b.original ?? ""}`).toUpperCase();
    const entrada = b.valor < 0;
    const valor = Math.round(Math.abs(b.valor) * 100) / 100;
    const linha: LinhaImport = {
      n: i, incluir: true, data: b.data, descricao, original: b.original ?? b.texto, valor,
      parcelaAtual: b.parcelaAtual, parcelas: b.parcelas, entrada,
      tipo: entrada ? "Renda" : "Desejos", categoria: "", situacao: "novo",
      doc: b.doc || undefined,
    };

    // categoria: primeiro o que você já escolheu antes, depois as palavras-chave
    const lembrada = descricaoGenerica(descricao) ? undefined : aprendidas.get(chaveDescricao(descricao));
    if (lembrada) { linha.categoria = lembrada.categoria; linha.tipo = entrada ? "Renda" : lembrada.tipo; }
    else {
      const regra = REGRAS.find(([re]) => re.test(textoUp));
      if (regra) linha.categoria = casarCategoria(regra[1], cats);
      if (entrada) linha.categoria = linha.categoria || casarCategoria("Receita", cats);
      else if (regra && ESSENCIAIS.has(regra[1])) linha.tipo = "Necessidades";
    }

    // pagamentos da fatura e estornos não entram por padrão
    if (destino.tipo === "cartao" && entrada) {
      linha.incluir = false; linha.situacao = "ignorado";
      linha.motivo = /PAGAMENTO|PAGTO/.test(textoUp) ? "pagamento da fatura" : "crédito/estorno";
      if (/PAGAMENTO|PAGTO/.test(textoUp)) {
        linha.pagFatura = true;
        const pix = pixDoBanco.find((p) => !p.usado && Math.abs(p.valor - valor) <= 0.01 && p.data >= somaDias(b.data, -3) && p.data <= somaDias(b.data, 4));
        if (pix) {
          pix.usado = true; linha.transfId = pix.id;
          linha.motivo = `pagamento da fatura — o Pix de ${valor.toFixed(2).replace(".", ",")} de ${dBr(pix.data)} no banco vira 🔁 Transferência (não conta em dobro)`;
        }
      }
      return linha;
    }

    if (destino.tipo === "conta" && !entrada && /FATURA|CARTAO DE CREDITO|PAGTO CARTAO|PAG CARTAO/.test(textoUp)) {
      linha.incluir = false; linha.situacao = "ignorado";
      linha.motivo = "pagamento de fatura (as compras entram pela fatura do cartão)";
      return linha;
    }

    // crédito do Flash (vale-alimentação) que cai entre os dias 25 e 31: é o dinheiro do mês seguinte
    if (destino.tipo === "conta" && destino.forma === "Vale-alimentação" && entrada && Number(b.data.slice(8, 10)) >= 25) {
      const [a, m] = b.data.split("-").map(Number);
      linha.competencia = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
      linha.motivo = `crédito do mês seguinte: conta nas entradas de ${["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][m % 12]}/${m === 12 ? a + 1 : a}`;
    }

    // saque no caixa: o dinheiro vai para a carteira (💵 Dinheiro), não é gasto ainda
    if (destino.tipo === "conta" && !entrada && /^SAQUE/.test(semAcento(descricao).toUpperCase())) {
      linha.tipo = "Transferência"; linha.categoria = casarCategoria("Transferência", cats) || linha.categoria;
      linha.motivo = "🔁 saque: o dinheiro vai para 💵 Dinheiro (o gasto entra quando você lançar o que comprou)";
    }

    // Pix para uma conta sua (mesmo nome do dono da conta): dinheiro mudando de lugar, não é gasto
    if (destino.tipo === "conta" && b.proprio) {
      if (!entrada) {
        linha.tipo = "Transferência"; linha.categoria = casarCategoria("Transferência", cats) || linha.categoria;
        linha.motivo = "🔁 Pix para uma conta sua — transferência, não conta como gasto";
      } else linha.motivo = "veio de uma conta sua: se não for renda de verdade, desmarque";
    }

    // Pix/débito que paga a fatura de um cartão: entra como Transferência (as compras já contam no cartão)
    if (destino.tipo === "conta" && !entrada && linha.tipo !== "Transferência") {
      const f = acharFatura(valor, b.data, pagsLidos, totaisFat, cardsAll);
      const chave = f ? `${f.cartao}|${valor.toFixed(2)}` : "";
      if (f && (f.certeza || !totalUsado.has(chave))) {
        totalUsado.add(chave);
        linha.tipo = "Transferência"; linha.categoria = catFatura || linha.categoria;
        linha.motivo = `🔁 ${f.texto} — não conta como gasto`;
      } else {
        // o extrato em PDF diz para quem foi o Pix: se foi para a empresa de um dos seus cartões, é pagamento da fatura
        const c = emissorDeCartao(textoUp, cardsAll);
        if (c && valor >= 100) {
          linha.tipo = "Transferência"; linha.categoria = catFatura || linha.categoria;
          linha.motivo = `🔁 Pix para a empresa do cartão ${c} — pagamento da fatura, não conta como gasto`;
        }
      }
    }

    // duplicados
    if (b.parcelas > 1 && destino.tipo === "cartao") {
      const dup = existentesParc.find((e) => e.data === b.data && e.parcelas === b.parcelas
        && Math.abs(e.valor_total / e.parcelas - valor) <= 0.05);
      if (dup) { linha.incluir = false; linha.situacao = "duplicado"; linha.motivo = "compra parcelada já cadastrada"; }
    } else {
      // mesmo nº de documento (extrato do banco) ou mesma data e valor
      let k = b.doc ? existentesLanc.findIndex((e) => !e.usado && Math.abs(e.valor - valor) <= 0.01 && new RegExp(`Docto 0*${b.doc}\\b`).test(e.obs ?? "")) : -1;
      if (k < 0) k = existentesLanc.findIndex((e) => !e.usado && e.data === b.data && Math.abs(e.valor - valor) <= 0.01);
      if (k >= 0) {
        const e = existentesLanc[k];
        e.usado = true;
        linha.incluir = false; linha.situacao = "duplicado"; linha.motivo = "já lançado (mesma data e valor)";
        // o já lançado veio sem nome ("PIX QR CODE DINAMICO"): este arquivo traz para quem foi — completa
        if (descricaoGenerica(e.descricao) && !descricaoGenerica(descricao) && descricao !== e.descricao) {
          linha.enriquecerId = e.id;
          linha.enriquecer = {
            descricao, categoria: !e.categoria || /necessidades$/i.test(semAcento(e.categoria)) ? linha.categoria : "",
            transferencia: linha.tipo === "Transferência" && (e.tipo === "Necessidades" || e.tipo === "Desejos"),
          };
          linha.motivo = `já lançado — vai ganhar o nome “${descricao}”${linha.enriquecer.transferencia ? " e virar 🔁 Transferência (pagamento de fatura)" : ""}`;
        }
      }
    }
    return linha;
  });

  // extrato da conta: entradas/saídas que são o valor real de um fixo (salário, adiantamento, aluguel…)
  if (destino.tipo === "conta") await casarComFixos(linhas, ini, fim);
  return { linhas, info, destino };
}

const diasEntre = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);

/** Liga cada crédito/débito do extrato ao fixo que ele "paga" naquele mês (data próxima e valor compatível). */
async function casarComFixos(linhas: LinhaImport[], ini: string, fim: string) {
  const lista = (await fixos()).filter((f) => !/^Cartão/.test(f.forma));
  if (!lista.length) return;
  const meses: string[] = [];
  for (let d = new Date(`${ini.slice(0, 7)}-01T12:00:00Z`); d.toISOString().slice(0, 7) <= fim.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1))
    meses.push(d.toISOString().slice(0, 7));
  const pagos = await pagosDosFixos(meses);
  // candidatos: cada fixo em cada mês do extrato
  const cands = lista.flatMap((f) => meses
    .filter((m) => `${m}-01` >= f.inicio.slice(0, 7) + "-01" && (!f.fim || f.fim >= `${m}-01`))
    .map((m) => {
      const [a, ms] = m.split("-").map(Number);
      return { f, mes: m, data: `${m}-${String(diaDoFixo(f, a, ms)).padStart(2, "0")}`, chave: `${f.id}|${m}`, usado: false };
    }));
  for (const l of linhas) {
    if (l.situacao !== "novo" || l.parcelas > 1) continue;
    let melhor: (typeof cands)[number] | null = null, nota = Infinity;
    for (const c of cands) {
      if (c.usado || (c.f.tipo === "Renda") !== l.entrada) continue;
      const dd = diasEntre(l.data, c.data);
      const real = pagos.get(c.chave);
      if (real != null) {
        // mês já confirmado (ex.: pelo contracheque): só serve para reconhecer o mesmo valor e não lançar em dobro
        if (Math.abs(real - l.valor) > 0.01 || Math.abs(dd) > 7) continue;
      } else {
        // ainda não confirmado: data até 3 dias (entrada) / 5 dias (despesa) do previsto e valor até 15% diferente
        if (Math.abs(dd) > (c.f.tipo === "Renda" ? 3 : 5) || Math.abs(l.valor / c.f.valor - 1) > 0.15) continue;
      }
      const razao = l.valor / c.f.valor;
      const n = Math.abs(dd) + Math.abs(razao - 1) * 10;
      if (n < nota) { nota = n; melhor = c; }
    }
    if (!melhor) continue;
    melhor.usado = true;
    const real = pagos.get(melhor.chave);
    if (real != null) {
      l.incluir = false; l.situacao = "duplicado"; l.motivo = `já confirmado no fixo "${melhor.f.descricao}"`;
    } else {
      l.fixoId = melhor.f.id; l.fixoMes = melhor.mes; l.fixoNome = melhor.f.descricao;
      l.tipo = melhor.f.tipo; l.categoria = melhor.f.categoria || l.categoria;
      l.motivo = `confirma o fixo "${melhor.f.descricao}" (previsto ${melhor.f.valor.toFixed(2).replace(".", ",")})`;
    }
  }
}

/** Mês (AAAA-MM-01) que fica `atras` meses antes de `mes`. */
function mesAntes(mes: string, atras: number) {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 - atras, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** Grava as linhas escolhidas e lembra as categorias para as próximas importações. */
export async function gravarImportacao(linhas: LinhaImport[], destino: Destino, info: InfoFatura = {}, atualizarFechamento = false) {
  // contracheque: o salário cai na conta, nunca no cartão
  if (destino.tipo === "cartao" && linhas.some((l) => l.fixoId || l.fixoNovo)) destino = { tipo: "conta", forma: "Débito" };
  const mesFatura = destino.tipo === "cartao" && info.mes ? info.mes : null;
  // Tudo é montado antes e gravado numa transação só: se algo der errado, nada fica pela metade.
  const cmds: Comando[] = [];
  if (destino.tipo === "cartao" && atualizarFechamento && info.fechamento) {
    cmds.push({ text: `UPDATE cartoes SET fechamento=$1, vencimento=COALESCE($3, vencimento) WHERE numero=$2`,
      params: [Number(info.fechamento.slice(8, 10)), destino.cartao, info.vencimento ? Number(info.vencimento.slice(8, 10)) : null] });
  }
  const forma = destino.tipo === "cartao" ? `Cartão ${String(destino.cartao).padStart(2, "0")}` : destino.forma;
  let nLanc = 0, nParc = 0, nFixos = 0, nTransf = 0, nNomes = 0;
  for (const l of linhas) {
    if (!l.enriquecerId || !l.enriquecer) continue;
    const e = l.enriquecer;
    cmds.push({ text: `UPDATE lancamentos SET descricao=$2,
                         obs = CASE WHEN obs ILIKE '%' || $3 || '%' THEN obs ELSE left(concat_ws(' · ', NULLIF(obs,''), $3), 200) END,
                         categoria = CASE WHEN $4 <> '' THEN $4 ELSE categoria END,
                         tipo = CASE WHEN $5 AND tipo IN ('Necessidades','Desejos') THEN 'Transferência' ELSE tipo END
                       WHERE id=$1`,
      params: [Number(l.enriquecerId), String(e.descricao).slice(0, 200), String(l.original).slice(0, 120), String(e.categoria ?? ""), !!e.transferencia] });
    nNomes++;
    if (e.transferencia) nTransf++;
  }
  if (destino.tipo === "cartao") {
    const catFat = await categoriaFatura();
    for (const l of linhas) {
      if (!l.pagFatura || !/^\d{4}-\d{2}-\d{2}$/.test(l.data) || !(l.valor > 0)) continue;
      // guarda o pagamento da fatura para reconhecer o Pix quando o extrato do banco for importado
      cmds.push({ text: `INSERT INTO pagamentos_fatura (cartao, data, valor) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
        params: [destino.cartao, l.data, l.valor] });
      if (l.transfId) {
        cmds.push({ text: `UPDATE lancamentos SET tipo='Transferência', categoria=CASE WHEN $2 = '' THEN categoria ELSE $2 END
                           WHERE id=$1 AND tipo IN ('Necessidades','Desejos')`, params: [Number(l.transfId), catFat] });
        nTransf++;
      }
    }
  }
  for (const l of linhas) {
    if (!l.incluir) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.data) || !(l.valor > 0)) continue;
    const mesFixo = /^\d{4}-\d{2}$/.test(l.fixoMes ?? "") ? l.fixoMes! : null;
    if (destino.tipo === "conta" && l.fixoNovo && !l.fixoId && mesFixo) {
      // primeiro contracheque: cria o fixo (salário no 5º dia útil / adiantamento no dia 20) e já marca o mês como recebido
      const nf = l.fixoNovo;
      cmds.push({
        text: `WITH f AS (INSERT INTO fixos (descricao, dia, dia_util, tipo, valor, categoria, forma, obs, inicio)
                 VALUES ($1,$2,$3,'Renda',$4,$5,$6,'criado pelo contracheque',$7) RETURNING id)
               INSERT INTO fixos_pagos (fixo_id, mes, valor, pago) SELECT id, $8, $4, true FROM f`,
        params: [String(nf.descricao).slice(0, 100), Math.min(31, Math.max(1, Number(nf.dia) || 1)), nf.dia_util ? Math.min(22, Number(nf.dia_util)) : null,
          l.valor, l.categoria, forma, `${mesFixo}-01`, mesFixo],
      });
      nFixos++;
      continue;
    }
    if (destino.tipo === "conta" && l.fixoId && mesFixo) {
      // marca o fixo como recebido/pago naquele mês, com o valor que realmente caiu
      cmds.push({ text: `INSERT INTO fixos_pagos (fixo_id, mes, valor, pago) VALUES ($1,$2,$3,true)
               ON CONFLICT (fixo_id, mes) DO UPDATE SET valor=EXCLUDED.valor, pago=true`, params: [Number(l.fixoId), mesFixo, l.valor] });
      nFixos++;
      continue;
    }
    const desc = String(l.descricao || l.original).trim().slice(0, 200);
    const tipo = ["Renda", "Necessidades", "Desejos", "Poupança", "Transferência"].includes(l.tipo) ? l.tipo : "Desejos";
    if (destino.tipo === "cartao" && l.parcelas > 1) {
      // a parcela k está nesta fatura, então a 1ª caiu k-1 meses antes
      cmds.push({ text: `INSERT INTO parcelados (data, descricao, cartao, valor_total, parcelas, categoria, origem, inicio_fatura)
               VALUES ($1,$2,$3,$4,$5,$6,'importacao',$7)`,
        params: [l.data, desc, destino.cartao, Math.round(l.valor * l.parcelas * 100) / 100, l.parcelas, l.categoria,
          mesFatura ? mesAntes(mesFatura, l.parcelaAtual - 1) : null] });
      nParc++;
    } else {
      cmds.push({ text: `INSERT INTO lancamentos (data, descricao, tipo, valor, categoria, forma, pago, obs, origem, fatura, competencia)
               VALUES ($1,$2,$3,$4,$5,$6,true,$7,'importacao',$8,$9)`,
        params: [l.data, desc, tipo, l.valor, l.categoria, forma,
          [desc !== l.original ? l.original : "", l.doc ? `Docto ${l.doc}` : ""].filter(Boolean).join(" · ").slice(0, 200), mesFatura,
          tipo === "Renda" && /^\d{4}-\d{2}$/.test(l.competencia ?? "") ? l.competencia : null] });
      nLanc++;
    }
    if (l.categoria && !descricaoGenerica(desc)) {
      cmds.push({ text: `INSERT INTO regras_categoria (chave, categoria, tipo) VALUES ($1,$2,$3)
               ON CONFLICT (chave) DO UPDATE SET categoria=EXCLUDED.categoria, tipo=EXCLUDED.tipo`,
        params: [chaveDescricao(desc), l.categoria, tipo] });
    }
  }
  await transacao(cmds);
  return { nLanc, nParc, nFixos, nTransf, nNomes };
}
