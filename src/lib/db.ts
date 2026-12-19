import { neon } from "@neondatabase/serverless";
import { Pool } from "pg";

export type Comando = { text: string; params?: unknown[] };
type Exec = {
  query: (text: string, params?: unknown[]) => Promise<any[]>;
  /** Vários comandos numa transação só: ou grava tudo, ou nada. */
  transacao: (cmds: Comando[]) => Promise<void>;
};

/**
 * Acha o endereço do banco qualquer que seja o nome que a Vercel/Neon criou:
 * DATABASE_URL, POSTGRES_URL ou com prefixo (ex.: STORAGE_DATABASE_URL, NEON_POSTGRES_URL).
 */
function urlDoBanco(): string | undefined {
  const env = process.env;
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (env.POSTGRES_URL) return env.POSTGRES_URL;
  const chaves = Object.keys(env);
  const k = chaves.find((c) => /DATABASE_URL$/.test(c)) ?? chaves.find((c) => /POSTGRES_URL$/.test(c));
  return k ? env[k] : undefined;
}
let _sql: Exec | null = null;

/** Na Vercel usa o driver HTTP da Neon; em banco local (localhost) usa o driver pg comum. */
export function sql(): Exec {
  if (!_sql) {
    const url = urlDoBanco();
    if (!url) throw new Error("Banco não configurado. Conecte a Neon em Vercel > Storage e faça o Redeploy.");
    if (/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
      const pool = new Pool({ connectionString: url });
      _sql = {
        query: async (t, p) => (await pool.query(t, p as any[])).rows,
        transacao: async (cmds) => {
          const c = await pool.connect();
          try {
            await c.query("BEGIN");
            for (const x of cmds) await c.query(x.text, x.params as any[]);
            await c.query("COMMIT");
          } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
        },
      };
    } else {
      const n = neon(url);
      _sql = {
        query: (t, p) => n.query(t, p as any[]) as Promise<any[]>,
        // a Neon manda todos os comandos numa requisição só, dentro de uma transação
        transacao: async (cmds) => { if (cmds.length) await n.transaction(cmds.map((x) => n.query(x.text, (x.params ?? []) as any[]))); },
      };
    }
  }
  return _sql;
}

export type Row = Record<string, any>;

/** Executa vários comandos numa transação (tudo ou nada). */
export async function transacao(cmds: Comando[]) {
  await garantirEsquema();
  await sql().transacao(cmds);
}

/** Executa uma consulta com parâmetros $1, $2... e devolve as linhas. */
export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  await garantirEsquema();
  return (await sql().query(text, params)) as T[];
}

// ---------- Criação automática das tabelas (na primeira vez) ----------

let pronto: Promise<void> | null = null;

export function garantirEsquema() {
  if (!pronto) pronto = criar().catch((e) => { pronto = null; throw e; });
  return pronto;
}

const CATEGORIAS: [string, string][] = [
  ["🛒 Mercado", "Alimentos, bebidas, itens de limpeza da casa comprados no mercado."],
  ["⚠️ Necessidades", "Farmácia, higiene pessoal e itens da casa."],
  ["📱 Eletrônicos", "Computador, celular, notebook, conserto de eletrônicos."],
  ["🐶 Pet", "Ração, brinquedos, veterinário, vacinas, pet shop."],
  ["👚 Roupas", "Roupas, sapatos e vestimentas."],
  ["💅 Beleza", "Maquiagem, manicure, salão, cremes."],
  ["🎁 Presente", "Presentes para amigos, familiares e namorados."],
  ["💊 Saúde", "Suplementos, academia, consultas médicas."],
  ["🤷 Outros", "Gastos eventuais não planejados."],
  ["🧠 Desenvolvimento", "Cursos, livros, planners."],
  ["🚗 Transporte", "Transporte e gasolina."],
  ["🍽️ Comida fora", "Restaurantes e delivery."],
  ["🏖️ Lazer", "Festas, cinema, teatro, viagens."],
  ["🏠 Moradia", "Aluguel, internet, água, luz, condomínio."],
  ["🧾 Contas", "IPVA, IPTU, DARFs."],
  ["📈 Investimento", "Poupança, investimentos, aposentadoria."],
  ["🎓 Educação", "Faculdade, escola."],
  ["🤝 Divida", "Empréstimos, financiamentos, renegociações."],
  ["💼 Negócio", "Projetos pessoais, empresa."],
  ["💸 Receita", "Salário, renda extra e outras receitas."],
  ["🧾 Fatura do Cartão", "Pagamento mensal da fatura do cartão."],
  ["🔁 Transferência", "PIX, TED, DOC enviados."],
  ["🚖 Uber/99", "Transporte por aplicativo."],
  ["🍔 iFood", "Pedidos pelo iFood."],
  ["🎬 Assinaturas", "Netflix, Spotify, Prime e similares."],
  ["🤲 Dízimo/Doações", "Ofertas, dízimos e doações."],
  ["🚖 Veiculo", "Manutenção do carro."],
  ["🛋️ Casa/Mobília", "Móveis, eletrodomésticos e utensílios."],
];

// numero, banco, limite, fechamento, cor (iguais à aba Cartões da planilha)
const CARTOES: [number, string, number, number | null, string][] = [
  [1, "", 0, null, "#9327F0"],
  [2, "Hiper Card", 3300, 25, "#F0262A"],
  [3, "Porto Seguro", 3684.77, 23, "#222222"],
  [4, "", 0, null, "#696969"],
  [5, "Cred Card", 5415, 15, "#2044F7"],
  [6, "Luiza Ouro", 4640, 22, "#0B7831"],
];

/**
 * Versão das tabelas. Sempre que mudar algo em criar() (tabela ou coluna nova), AUMENTE este número:
 * assim o site roda os comandos abaixo uma vez e, nas próximas partidas, pula direto (1 consulta em vez de ~30).
 */
const ESQUEMA = 14;

async function criar() {
  const s = sql();
  try {
    const r = await s.query(`SELECT valor FROM config WHERE chave = 'esquema_versao'`);
    if (r[0]?.valor === String(ESQUEMA)) return; // tabelas já estão em dia
  } catch { /* banco novo: a tabela config ainda não existe */ }
  await s.query(`CREATE TABLE IF NOT EXISTS cartoes (
    numero INT PRIMARY KEY,
    banco TEXT NOT NULL DEFAULT '',
    limite NUMERIC(12,2) NOT NULL DEFAULT 0,
    fechamento INT,
    cor TEXT NOT NULL DEFAULT '#444444'
  )`);
  await s.query(`CREATE TABLE IF NOT EXISTS categorias (
    id SERIAL PRIMARY KEY,
    nome TEXT UNIQUE NOT NULL,
    descricao TEXT NOT NULL DEFAULT ''
  )`);
  await s.query(`CREATE TABLE IF NOT EXISTS lancamentos (
    id SERIAL PRIMARY KEY,
    data DATE NOT NULL,
    descricao TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('Renda','Necessidades','Desejos','Poupança')),
    valor NUMERIC(12,2) NOT NULL CHECK (valor > 0),
    categoria TEXT NOT NULL DEFAULT '',
    forma TEXT NOT NULL DEFAULT '',
    pago BOOLEAN NOT NULL DEFAULT TRUE,
    obs TEXT NOT NULL DEFAULT '',
    origem TEXT NOT NULL DEFAULT 'site',
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  await s.query(`CREATE INDEX IF NOT EXISTS lancamentos_data_idx ON lancamentos (data)`);
  await s.query(`CREATE TABLE IF NOT EXISTS parcelados (
    id SERIAL PRIMARY KEY,
    data DATE NOT NULL,
    descricao TEXT NOT NULL,
    cartao INT NOT NULL REFERENCES cartoes(numero),
    valor_total NUMERIC(12,2) NOT NULL CHECK (valor_total > 0),
    parcelas INT NOT NULL CHECK (parcelas BETWEEN 1 AND 48),
    origem TEXT NOT NULL DEFAULT 'site',
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  await s.query(`CREATE TABLE IF NOT EXISTS config (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  )`);

  // ---- Fase 2 ----
  await s.query(`CREATE TABLE IF NOT EXISTS metas (
    id SERIAL PRIMARY KEY,
    nome TEXT NOT NULL,
    valor_alvo NUMERIC(12,2) NOT NULL DEFAULT 0,
    prazo DATE,
    cor TEXT NOT NULL DEFAULT '#147a3d',
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  await s.query(`ALTER TABLE lancamentos ADD COLUMN IF NOT EXISTS meta_id INT REFERENCES metas(id) ON DELETE SET NULL`);
  // Entradas/despesas fixas: entram sozinhas em todos os meses a partir de "inicio"
  await s.query(`CREATE TABLE IF NOT EXISTS fixos (
    id SERIAL PRIMARY KEY,
    descricao TEXT NOT NULL,
    dia INT NOT NULL CHECK (dia BETWEEN 1 AND 31),
    tipo TEXT NOT NULL CHECK (tipo IN ('Renda','Necessidades','Desejos','Poupança')),
    valor NUMERIC(12,2) NOT NULL CHECK (valor > 0),
    categoria TEXT NOT NULL DEFAULT '',
    forma TEXT NOT NULL DEFAULT '',
    obs TEXT NOT NULL DEFAULT '',
    inicio DATE NOT NULL DEFAULT date_trunc('month', now())::date,
    fim DATE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  // Marca quais fixos já foram pagos em cada mês ("2027-03")
  await s.query(`CREATE TABLE IF NOT EXISTS fixos_pagos (
    fixo_id INT NOT NULL REFERENCES fixos(id) ON DELETE CASCADE,
    mes TEXT NOT NULL,
    PRIMARY KEY (fixo_id, mes)
  )`);
  // Tentativas de login (para bloquear quem tenta adivinhar a senha)
  await s.query(`CREATE TABLE IF NOT EXISTS login_tentativas (
    id SERIAL PRIMARY KEY, ip TEXT NOT NULL, ok BOOLEAN NOT NULL, navegador TEXT, quando TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await s.query(`CREATE INDEX IF NOT EXISTS login_tentativas_ip ON login_tentativas (ip, quando)`);
  // Saldo de cada conta (Bradesco, Flash) informado pelo último extrato importado ou ajustado à mão
  await s.query(`CREATE TABLE IF NOT EXISTS saldos (
    conta TEXT PRIMARY KEY, saldo NUMERIC(12,2) NOT NULL, data DATE NOT NULL,
    origem TEXT NOT NULL DEFAULT 'extrato', atualizado TIMESTAMPTZ NOT NULL DEFAULT now())`);
  // Arquivos guardados (contracheques, informes…). Conteúdo em base64 para funcionar igual no Neon e no Postgres local.
  await s.query(`CREATE TABLE IF NOT EXISTS documentos (
    id SERIAL PRIMARY KEY,
    tipo TEXT NOT NULL DEFAULT 'Contracheque',
    competencia TEXT,                 -- AAAA-MM
    nome TEXT NOT NULL,
    mime TEXT NOT NULL,
    tamanho INT NOT NULL,
    hash TEXT NOT NULL UNIQUE,        -- sha256: o mesmo arquivo não é guardado duas vezes
    resumo JSONB,
    conteudo TEXT NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now())`);
  // compras para outras pessoas (cobrança antes do vencimento do cartão)
  await s.query(`ALTER TABLE cartoes ADD COLUMN IF NOT EXISTS vencimento INT`);
  await s.query(`ALTER TABLE lancamentos ADD COLUMN IF NOT EXISTS terceiro TEXT`);
  await s.query(`ALTER TABLE parcelados ADD COLUMN IF NOT EXISTS terceiro TEXT`);
  await s.query(`CREATE TABLE IF NOT EXISTS terceiros_recebidos (
    origem CHAR(1) NOT NULL,          -- 'l' = lançamento, 'p' = compra parcelada
    ref INT NOT NULL,
    parcela INT NOT NULL DEFAULT 1,
    recebido_em DATE NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY (origem, ref, parcela))`);
  // desmarcar o "pago" de um fixo guarda o valor real (do contracheque/extrato) para quando marcar de novo
  await s.query(`ALTER TABLE fixos_pagos ADD COLUMN IF NOT EXISTS pago BOOLEAN NOT NULL DEFAULT true`);
  // quando o PDF já foi copiado para o backup no Google Drive
  await s.query(`ALTER TABLE documentos ADD COLUMN IF NOT EXISTS enviado_backup TIMESTAMPTZ`);
  // Fixo que cai no "N-ésimo dia útil" (ex.: salário no 5º dia útil)
  await s.query(`ALTER TABLE fixos ADD COLUMN IF NOT EXISTS dia_util INT`);
  // Valor que realmente entrou/saiu naquele mês (vem da importação do extrato)
  await s.query(`ALTER TABLE fixos_pagos ADD COLUMN IF NOT EXISTS valor NUMERIC(12,2)`);
  // Financiamentos (moto, carro…): o fixo sabe quantas parcelas tem e qual é o nº da parcela no mês de início
  await s.query(`ALTER TABLE fixos ADD COLUMN IF NOT EXISTS parcelas INT`);
  await s.query(`ALTER TABLE fixos ADD COLUMN IF NOT EXISTS parcela_inicio INT`);
  await s.query(`ALTER TABLE fixos ADD COLUMN IF NOT EXISTS contrato TEXT`);
  // Tipo "Transferência": pagamento de fatura com Pix, transferência entre contas — não conta como gasto nem como entrada
  await s.query(`ALTER TABLE lancamentos DROP CONSTRAINT IF EXISTS lancamentos_tipo_check`);
  await s.query(`ALTER TABLE lancamentos ADD CONSTRAINT lancamentos_tipo_check
                 CHECK (tipo IN ('Renda','Necessidades','Desejos','Poupança','Transferência'))`);
  // Pagamentos que aparecem dentro da fatura do cartão ("Pagamento PIX -218,35"), para reconhecer o Pix no extrato do banco
  await s.query(`CREATE TABLE IF NOT EXISTS pagamentos_fatura (
    cartao INT NOT NULL, data DATE NOT NULL, valor NUMERIC(12,2) NOT NULL, PRIMARY KEY (cartao, data, valor))`);
  // "Conta no mês" (AAAA-MM): entrada que cai no fim de um mês mas é para o mês seguinte (crédito do Flash entre 25 e 31)
  await s.query(`ALTER TABLE lancamentos ADD COLUMN IF NOT EXISTS competencia TEXT`);
  await s.query(`UPDATE lancamentos SET competencia = to_char(data + interval '1 month', 'YYYY-MM')
                 WHERE competencia IS NULL AND forma = 'Vale-alimentação' AND tipo = 'Renda' AND extract(day FROM data) >= 25`);
  // ---- Melhoria 3 ----
  await s.query(`ALTER TABLE parcelados ADD COLUMN IF NOT EXISTS categoria TEXT NOT NULL DEFAULT ''`);
  // Limite mensal de gastos por categoria (vale para todos os meses)
  await s.query(`CREATE TABLE IF NOT EXISTS orcamentos (
    categoria TEXT PRIMARY KEY,
    limite NUMERIC(12,2) NOT NULL CHECK (limite > 0)
  )`);
  // ---- Importação de extratos ----
  // Fatura exata informada pelo banco (quando importado): manda mais que o cálculo pelo dia de fechamento
  await s.query(`ALTER TABLE parcelados ADD COLUMN IF NOT EXISTS inicio_fatura DATE`);
  await s.query(`ALTER TABLE lancamentos ADD COLUMN IF NOT EXISTS fatura DATE`);
  // Lembra a categoria/tipo escolhidos para cada descrição, para sugerir nas próximas importações
  await s.query(`CREATE TABLE IF NOT EXISTS regras_categoria (
    chave TEXT PRIMARY KEY,
    categoria TEXT NOT NULL,
    tipo TEXT NOT NULL
  )`);
  // Patrimônio: grupos iguais aos da planilha; campos específicos ficam em "dados"
  await s.query(`CREATE TABLE IF NOT EXISTS patrimonio (
    id SERIAL PRIMARY KEY,
    grupo TEXT NOT NULL CHECK (grupo IN ('guardado','investimento','veiculo','imovel')),
    descricao TEXT NOT NULL,
    valor NUMERIC(14,2) NOT NULL DEFAULT 0,
    dados JSONB NOT NULL DEFAULT '{}'::jsonb,
    atualizado_em DATE NOT NULL DEFAULT CURRENT_DATE
  )`);

  const [{ n: nc }] = (await s.query(`SELECT count(*)::int AS n FROM cartoes`)) as { n: number }[];
  if (nc === 0) {
    for (const [numero, banco, limite, fech, cor] of CARTOES) {
      await s.query(`INSERT INTO cartoes (numero, banco, limite, fechamento, cor) VALUES ($1,$2,$3,$4,$5)
                     ON CONFLICT (numero) DO NOTHING`, [numero, banco, limite, fech, cor]);
    }
  }
  const [{ n: ncat }] = (await s.query(`SELECT count(*)::int AS n FROM categorias`)) as { n: number }[];
  if (ncat === 0) {
    for (const [nome, desc] of CATEGORIAS) {
      await s.query(`INSERT INTO categorias (nome, descricao) VALUES ($1,$2) ON CONFLICT (nome) DO NOTHING`, [nome, desc]);
    }
  }
  await s.query(`INSERT INTO config (chave, valor) VALUES ('renda_mensal', '2000') ON CONFLICT (chave) DO NOTHING`);
  await s.query(`INSERT INTO config (chave, valor) VALUES ('esquema_versao', $1)
                 ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [String(ESQUEMA)]);
}
