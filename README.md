# 📈 Gestão Julio Cesar

Site pessoal de gestão financeira: painel do mês, lançamentos, compras parceladas,
cartões e categorias. Recebe também os lançamentos do app Android "Gestão JC".

**Tecnologia:** Next.js (React + TypeScript) · Tailwind CSS · PostgreSQL (Neon) · Vercel

---

## Como publicar (sem instalar nada no computador)

### 1. Subir o código para o GitHub
1. Descompacte o `.zip`.
2. Abra o repositório no GitHub e clique em **Add file > Upload files**.
3. Arraste **o conteúdo** da pasta `gestao-site` (as pastas `src`, os arquivos `package.json`, etc.)
   para a área de upload. Não arraste a pasta `gestao-site` em si.
4. Clique em **Commit changes**.

### 2. Criar o projeto na Vercel
1. Entre em https://vercel.com com **Continue with GitHub**.
2. **Add New… > Project**, escolha o repositório e clique em **Import**.
3. Antes do Deploy, abra **Environment Variables** e crie:

| Nome | Valor |
|---|---|
| `APP_PASSWORD` | a senha que você vai usar para entrar no site |
| `AUTH_SECRET` | uma frase longa e aleatória (32+ caracteres) |
| `APP_TOKEN` | a senha que o app Android vai enviar |

4. Clique em **Deploy**. Na primeira vez ele pode reclamar do banco; isso se resolve no passo 3.

### 3. Criar o banco (Neon)
1. No projeto da Vercel, abra a aba **Storage > Create Database > Neon** (Postgres) e conecte ao projeto.
2. A Vercel cria sozinha a variável **`DATABASE_URL`**.
3. Vá em **Deployments**, clique nos `⋯` do último deploy > **Redeploy**.

As tabelas são criadas automaticamente na primeira vez que o site abre, já com as
28 categorias e os 6 cartões (bancos, limites e dias de fechamento) da planilha.

### 4. Usar
- Abra o endereço do site (ex.: `https://gestao-julio.vercel.app`) e entre com a `APP_PASSWORD`.
- **App Android:** em ⋮ > Configurações, coloque
  - URL: `https://SEU-SITE.vercel.app/api/app`
  - Senha: o valor de `APP_TOKEN`

---

## Telas
- **Painel** — Entradas, Saídas, Investido, Saldo, termômetro, gastos diários, faturas dos 6 cartões, gastos por categoria.
- **Lançamentos** — lançar (comum ou parcelado), lista do mês, fixos do mês (com "pago" mês a mês), marcar pago, ✏️ editar, excluir.
- **Buscar** — procura por texto, tipo, categoria, forma/cartão e período, com totais; editar e excluir direto dos resultados.
- **Importar** — envia a fatura do Itaú/Credicard (.xlsx), extratos do Bradesco e do Flash (.csv), um extrato .ofx ou o contracheque (.pdf — confirma os fixos de salário no 5º dia útil e adiantamento no dia 20 com o valor real); prévia editável com categoria sugerida,
  detecção de duplicados e parcelas colocadas exatamente nas faturas que o banco informou. O site lembra as categorias escolhidas.
- **Cobranças** — compras feitas para outras pessoas (campo “Comprei para”), com vencimento pela fatura do cartão, aviso no painel 1 dia antes, botão de cobrança no WhatsApp e controle de recebido; lembrete por e-mail (cron diário /api/diario às 6h, via o script do Google versão 3, que também faz o backup aos domingos).
- **Documentos** — guarda os PDFs dos contracheques (automático ao importar) e outros arquivos, por mês de competência, no próprio banco de dados.
- **Backup** — download do backup completo (.json), restauração e backup automático semanal no Google Drive (cron da Vercel + Apps Script; variáveis BACKUP_URL, BACKUP_SEGREDO e CRON_SECRET).
- **Segurança** (🔒 no topo) — bloqueio de 15 min após 5 senhas erradas, histórico de tentativas de login e botão para desconectar todos os outros aparelhos.
- **Ajuda** — guia de cada tela (menu ❓ Ajuda), dicas ⓘ em cada bloco do painel e checklist de primeiros passos que some quando tudo estiver configurado.
- **Fixos** — receitas e despesas que se repetem todo mês (salário, aluguel, internet...), com mês de início e fim; podem cair num dia fixo ou no "Nº dia útil" (sem fins de semana e feriados nacionais).
- **Orçamento** — limite mensal por categoria, barra de uso, comparação com o mês anterior; alerta no painel em 90% e 100%.
- **Balanço** — os 12 meses do ano lado a lado, gráfico Entradas × Saídas e total gasto por cartão.
- **Metas** — objetivos com valor, prazo e barra de progresso; "Guardar" cria um lançamento de Poupança ligado à meta.
- **Patrimônio** — dinheiro guardado, investimentos, veículos e imóveis (mesmos campos da planilha).
- **Cartões** — banco, limite, dia de fechamento, cor e renda mensal.
- **Categorias** — adicionar e remover.

## Atualizar o site depois de uma nova versão
Arraste de novo **todo o conteúdo** da pasta `gestao-site` em **Add file > Upload files** no GitHub
e clique em **Commit changes**. Arquivos com o mesmo nome são substituídos; a Vercel publica sozinha.
As tabelas novas do banco são criadas automaticamente — nada é apagado.

## Instalar como app no celular
- **Android (Chrome):** abra o site, toque em **📲 Instalar app** no topo (ou menu ⋮ > *Instalar app*).
- **iPhone (Safari):** toque em **Compartilhar** > **Adicionar à Tela de Início**.
O site ganha ícone próprio e abre em tela cheia. Nenhum dado financeiro fica guardado no aparelho.

## Exportar para Excel
- **Buscar:** o botão **📥 Excel** baixa o resultado da busca (com os filtros aplicados).
- **Balanço:** **📥 Exportar AAAA para Excel** baixa o ano inteiro.
O arquivo tem as abas *Resumo do ano*, *Lançamentos*, *Compras parceladas* e *Fixos*.

## Regras de cálculo (iguais à planilha)
- **Entradas** = lançamentos do tipo Renda.
- **Saídas** = Necessidades + Desejos + parcelas de cartão do mês.
- **Investido** = Poupança. **Saldo** = Entradas − Saídas − Investido.
- **Fatura do cartão** = compras à vista nesse cartão + parcelas do mês nesse cartão, respeitando o
  **dia de fechamento**: compra feita depois do fechamento entra na fatura do mês seguinte.
- **Parcelado:** a parcela 1 cai na fatura da compra (com a mesma regra do fechamento), a 2 no mês
  seguinte, e assim por diante (passa de dezembro para o ano seguinte sem problema).
- **Previsão do mês:** recebido, a receber, pago, a pagar (pelo campo Pago/Recebido), parcelas do cartão e saldo
  previsto no fim do mês; no mês atual, projeção dos gastos variáveis no ritmo atual.
- **Alertas do painel:** cartão com 80%+ do limite, fatura acima do limite, saídas maiores que as entradas,
  contas vencidas não pagas, entradas não recebidas, cartão fechando em até 3 dias, meta vencendo em até 60 dias.

## API do app (`/api/app`)
- `GET /api/app?acao=opcoes&token=APP_TOKEN` → categorias, cartões, formas de pagamento.
- `POST /api/app` com JSON `{ "token", "acao": "lancar", "modo": "variavel" | "parcelado", ... }`.
- `POST /api/app` com `{ "token", "acao": "desfazer" }` → apaga o último envio feito pelo app.

## Rodar no computador (opcional, para quem programa)
```bash
npm install
cp .env.example .env.local   # preencha DATABASE_URL e as senhas
npm run dev                  # http://localhost:3000
```

## Histórico de atualizações

**18/12/2026**
- Extrato do **Bradesco em PDF** (`lerPdfBradesco`): crédito/débito pela variação do saldo, nome de quem recebeu/pagou (DES:/REM:), casamento pelo nº do documento, completa a descrição dos lançamentos sem nome, Pix para o emissor do cartão ou para o próprio titular vira Transferência.
- `lancamentos.competencia` (esquema 14): a entrada conta no mês informado. Crédito do Flash do dia 25 em diante vai automaticamente para o mês seguinte (na importação e na migração dos que já existem).
- Tipo **Transferência** (não conta como gasto/entrada). Pix que paga a fatura é reconhecido pelo “Pagamento PIX” da fatura (tabela `pagamentos_fatura`, esquema 13) ou pelo total da fatura igual. Há uma revisão dos já lançados em `/importar`.
- **Financiamentos** (`/financiamentos`): leitura do boleto em PDF (linha digitável + “Parcela N de M”), progresso, saldo devedor e encerramento. É um fixo com `parcelas`, `parcela_inicio` e `contrato` (esquema 12). Pagamentos já lançados viram parcela paga, e a dívida aparece em Patrimônio.
- Cadastro de **mais cartões** (Adicionar/Remover em Cartões) e app Android **1.5** com a lista de cartões vinda do site.
- Importação da fatura do **Mercado Pago (PDF)**, com fechamento e vencimento lidos do arquivo.
- **Cobranças** (“Comprei para”): vencimento pela fatura do cartão, aviso no painel 1 dia antes e no dia, botão de WhatsApp e “Recebi”.
- **Lembrete por e-mail** diário às 6h (cron `/api/diario`, que também faz o backup aos domingos) via script do Google versão 3.
- **App Android 1.4**: campo “Comprei para”, formas vindas do site (Vale-alimentação/Flash), token no cabeçalho `X-App-Token`.
- Cartões com **dia de vencimento**.
- Backup no Google Drive com **Excel e relatório PDF**, e limpeza das cópias antigas; botão de relatório PDF.
- **Segurança**: bloqueio por tentativas, histórico de login, desconectar aparelhos, importação em transação, cabeçalhos de segurança, versão do esquema do banco (partida mais rápida).
- **Saldo das contas** (Bradesco/Flash) pelo extrato, coluna/filtro **“Onde”** em Lançamentos, barra do topo fixa.
- Correções: valor do contracheque preservado ao desmarcar “pago”; prazo das metas no fuso de Brasília; vencimento de cobranças em cartões sem fechamento.

**17/12/2026**
- Importação: faturas Itaú e Porto Seguro (.xlsx), extratos Bradesco e Flash (.csv), contracheque (.pdf).
- Fixos no Nº dia útil; Documentos (PDF dos contracheques); Ajuda, dicas ⓘ e primeiros passos.
