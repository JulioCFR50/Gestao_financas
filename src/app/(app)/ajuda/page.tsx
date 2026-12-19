import Link from "next/link";

export const metadata = { title: "Como usar · Gestão Julio Cesar" };

const SECOES: { id: string; titulo: string }[] = [
  { id: "novidades", titulo: "🆕 Novidades" },
  { id: "comeco", titulo: "O que é o site" },
  { id: "rotina", titulo: "Rotina do mês" },
  { id: "painel", titulo: "Painel" },
  { id: "lancamentos", titulo: "Lançamentos" },
  { id: "importar", titulo: "Importar" },
  { id: "fixos", titulo: "Fixos" },
  { id: "financiamentos", titulo: "Financiamentos" },
  { id: "cobrancas", titulo: "Cobranças" },
  { id: "cartoes", titulo: "Cartões e faturas" },
  { id: "orcamento", titulo: "Orçamento" },
  { id: "balanco", titulo: "Balanço" },
  { id: "metas", titulo: "Metas e Patrimônio" },
  { id: "busca", titulo: "Buscar e Excel" },
  { id: "documentos", titulo: "Documentos" },
  { id: "backup", titulo: "Backup" },
  { id: "celular", titulo: "No celular" },
  { id: "seguranca", titulo: "Segurança" },
  { id: "tipos", titulo: "Tipos e palavras" },
  { id: "duvidas", titulo: "Dúvidas comuns" },
];

/** Histórico do que mudou no site (mais recente primeiro). */
const NOVIDADES: { data: string; itens: React.ReactNode[] }[] = [
  {
    data: "18/12/2026",
    itens: [
      <><b>🏷️ Editar categorias:</b> toque numa categoria para mudar o nome, o emoji ou a descrição. Os lançamentos, fixos, parcelas e orçamentos que usam o nome antigo passam a usar o novo. Categoria criada sem emoji ganha um sozinho (“Internet” vira “🌐 Internet”).</>,
      <><b>💵 Saldo do dinheiro:</b> informe uma vez quanto tem na carteira (Lançamentos → “Saldo das contas… ajustar” → 💵 Dinheiro). O site tira o que você gasta em dinheiro e soma os saques do Bradesco, que entram como 🔁 Transferência e não como gasto. O filtro Dinheiro mostra o saldo do início do mês e o de agora, igual ao Flash.</>,
      <><b>🏦 Extrato do Bradesco em PDF:</b> o PDF do app Bradesco Celular diz <b>para quem foi cada Pix</b> (ex.: “Pix para POSTO AVENIDA”). Importado, ele dá nome aos lançamentos que vieram sem nome do .csv, sugere a categoria pelo nome e reconhece sozinho os Pix para as empresas dos seus cartões (LUIZACRED, PORTOSEG, Itaú, Mercado Pago, Shopee) e para contas suas como 🔁 Transferência. O que já existe não duplica.</>,
      <><b>🍽️ Crédito do Flash conta no mês certo:</b> o crédito que cai entre os dias 25 e 31 é o dinheiro do mês seguinte. Ele entra nas <b>entradas do mês seguinte</b> (ex.: os R$ 756 de 27/11 contam em dezembro). O saldo da conta continua pela data real. Em qualquer entrada dá para escolher “Conta no mês”.</>,
      <><b>💰 Saldo no filtro:</b> em Lançamentos, filtrando Bradesco ou Flash aparece “saldo no início do mês → quanto mudou no mês → saldo agora”. Assim fica claro, por exemplo, que o crédito do Flash de 27/11 já estava no saldo de 1º/12.</>,
      <><b>📅 Datas em Lançamentos:</b> a coluna “Data da compra / Pix” mostra a data completa e o dia da semana. A coluna nova “Pagamento” mostra quando o dinheiro sai de verdade: Pix e débito no mesmo dia; compra no cartão no <b>vencimento da fatura</b> em que ela caiu. As parcelas também ganharam “Data da compra” e “Pagamento”.</>,
      <><b>🔁 Pix que paga fatura não conta mais em dobro:</b> o tipo novo “Transferência” serve para o Pix que paga a fatura do cartão. Ao importar a fatura do Itaú ou do Mercado Pago, o site lê o “Pagamento PIX” que vem dentro dela e transforma o Pix do Bradesco com o mesmo valor em Transferência. No extrato do Bradesco, o Pix que bate com uma fatura já entra assim. Em 📥 Importar, a lista “Pix que parecem pagamento de fatura” corrige os que já estavam lançados.</>,
      <><b>🏍️ Financiamentos:</b> tela nova para moto, carro ou empréstimo. Envie o PDF do boleto e o site lê banco, contrato, valor, vencimento e “parcela 6 de 48”. Depois mostra quantas parcelas já foram pagas, quanto falta e quando termina. A parcela entra sozinha nos Lançamentos de cada mês, o extrato do Bradesco confirma o pagamento, e a dívida aparece em Patrimônio.</>,
      <><b>➕ Mais cartões:</b> em Cartões, “Adicionar cartão” cria o próximo (Cartão 07, 08…). Ele aparece no site, nas importações e no app (versão 1.5).</>,
      <><b>Fatura do Mercado Pago em PDF:</b> importe o PDF da fatura (um arquivo só por mês). As parcelas caem nos meses certos e o fechamento e o vencimento são lidos do próprio PDF.</>,
      <><b>🤝 Cobranças:</b> marque compras feitas para outras pessoas (“Comprei para”). O painel avisa um dia antes e no dia do vencimento da fatura, com botão de cobrança no WhatsApp e controle de “Recebi”.</>,
      <><b>📧 Lembrete por e-mail:</b> às 6h, quando alguma cobrança vence amanhã ou hoje (atrasadas a cada 3 dias), chega um e-mail no seu Gmail.</>,
      <><b>📱 App Android 1.4:</b> campo “Comprei para”, forma Vale-alimentação (Flash), as mesmas formas do site e senha do app mais protegida.</>,
      <><b>Cartões:</b> campo novo <b>dia de vencimento</b> (usado nas cobranças).</>,
      <><b>💾 Backup completo no Google Drive:</b> além do .json para restaurar, chegam uma planilha Excel e um relatório PDF para ler. As cópias antigas vão para a lixeira sozinhas. Também há o botão “📄 Relatório PDF”.</>,
      <><b>🔒 Segurança:</b> bloqueio de 15 min após 5 senhas erradas, histórico de logins, botão “desconectar todos os outros aparelhos” e importação “tudo ou nada” (se der erro no meio, nada é gravado).</>,
      <><b>💰 Saldo das contas:</b> o saldo do Bradesco e do Flash vem do último extrato importado e aparece no painel e em Lançamentos, com opção de ajustar à mão.</>,
      <><b>Lançamentos:</b> coluna “Onde” (cartão, Bradesco, Flash, dinheiro), quanto saiu de cada lugar no mês e filtro por onde.</>,
      <><b>Barra do topo fixa</b> ao rolar a tela, com a tela atual destacada no menu. No celular o menu fica numa linha só, que rola para o lado.</>,
      <><b>Correções:</b> desmarcar o “pago” de um fixo não apaga mais o valor do contracheque; o prazo das metas usa o horário de Brasília; o vencimento das cobranças ficou certo em cartões sem dia de fechamento; o site abre mais rápido.</>,
    ],
  },
  {
    data: "17/12/2026",
    itens: [
      <><b>📥 Importar:</b> faturas do Itaú (Credicard, Hiper, Luiza) e do Porto Seguro (.xlsx), extrato do Bradesco e do Flash (.csv) e o contracheque (.pdf).</>,
      <><b>Fixos no “Nº dia útil”:</b> por exemplo, salário no 5º dia útil e adiantamento no dia 20. O contracheque confirma o valor real de cada mês.</>,
      <><b>📎 Documentos:</b> o PDF de cada contracheque fica guardado por mês.</>,
      <><b>❓ Ajuda e dicas ⓘ</b> em cada bloco do painel, mais o checklist de primeiros passos.</>,
    ],
  },
];

function Secao({ id, titulo, link, children }: { id: string; titulo: string; link?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card p-5 space-y-2 text-[15px] leading-relaxed">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{titulo}</h2>
        {link && <Link href={link} className="text-sm text-[#147a3d] underline">abrir esta tela →</Link>}
      </div>
      {children}
    </section>
  );
}

export default function Ajuda() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">❓ Como usar a Gestão</h1>
        <p className="text-gray-600">Guia rápido de cada tela. No painel, toque no <span className="inline-flex w-5 h-5 rounded-full bg-[#e7f4ec] border border-[#b9dfc8] text-[#147a3d] text-xs font-bold items-center justify-center">i</span> ao lado de cada bloco para ver a explicação ali mesmo.</p>
      </div>

      <nav className="card p-4 flex flex-wrap gap-2 text-sm">
        {SECOES.map((s) => <a key={s.id} href={`#${s.id}`} className="px-3 py-1 rounded-full bg-gray-100 hover:bg-gray-200">{s.titulo}</a>)}
      </nav>

      <Secao id="novidades" titulo="🆕 Novidades (o que mudou no site)">
        {NOVIDADES.map((n) => (
          <div key={n.data}>
            <h3 className="font-semibold text-[#147a3d] mt-1">{n.data}</h3>
            <ul className="list-disc pl-5 space-y-1">{n.itens.map((it, i) => <li key={i}>{it}</li>)}</ul>
          </div>
        ))}
      </Secao>

      <Secao id="comeco" titulo="📈 O que é o site">
        <p>É o seu controle financeiro: tudo o que <b>entra</b> (salário, adiantamento, Pix recebido, crédito do Flash) e tudo o que <b>sai</b> (contas, compras, faturas dos cartões), organizado por mês, por cartão e por categoria.</p>
        <p>Os dados ficam guardados num banco de dados na internet, protegido pela sua senha, e têm backup automático no seu Google Drive. Você pode abrir pelo computador, pelo celular (como app instalado) e lançar pelo app Android <b>Gestão JC</b>: tudo cai no mesmo lugar.</p>
      </Secao>

      <Secao id="rotina" titulo="🗓️ Rotina do mês (o jeito mais fácil)">
        <ol className="list-decimal pl-5 space-y-1">
          <li><b>Uma vez só:</b> em <Link className="underline" href="/cartoes">Cartões</Link>, confira o banco, o <b>dia de fechamento</b> e o <b>dia de vencimento</b> de cada cartão. Em <Link className="underline" href="/fixos">Fixos</Link>, cadastre salário, adiantamento, aluguel, internet etc.</li>
          <li><b>No dia a dia:</b> lance pelo app ou pelo site o que não vem em arquivo (dinheiro, Pix avulso, compra parcelada nova). Comprou para alguém? Preencha <b>“🤝 Comprei para”</b>.</li>
          <li><b>Quando o salário cair:</b> importe o <b>contracheque</b> (PDF). Ele confirma salário e adiantamento com o valor real e guarda o PDF.</li>
          <li><b>Quando a fatura fechar:</b> importe a <b>fatura de cada cartão</b> (Itaú e Porto Seguro em .xlsx, Mercado Pago em PDF). As parcelas caem nos meses certos e o total bate com o banco.</li>
          <li><b>De vez em quando:</b> importe o <b>extrato do Bradesco</b> e do <b>Flash</b> (.csv). O que já existe é reconhecido e não duplica, e o saldo das contas fica atualizado.</li>
          <li><b>Antes do vencimento:</b> chegam o aviso no painel e o e-mail para <b>cobrar quem te deve</b>. Use o botão do WhatsApp e marque “✅ Recebi” quando a pessoa pagar.</li>
          <li><b>Marque o “pago”</b> das contas fixas em Lançamentos, para a previsão do mês ficar certa.</li>
          <li><b>No fim do mês:</b> olhe o painel e o <Link className="underline" href="/balanco">balanço</Link>, e ajuste o <Link className="underline" href="/orcamento">orçamento</Link> se precisar.</li>
        </ol>
      </Secao>

      <Secao id="painel" titulo="📊 Painel" link="/">
        <p>O resumo de <b>um mês</b>. As setas ◀ ▶ trocam o mês e tudo muda junto.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Primeiros passos:</b> checklist do que falta configurar. Cada item some quando você conclui, e dá para esconder.</li>
          <li><b>Avisos:</b>
            <ul className="list-[circle] pl-5">
              <li>🔴 <b>problema:</b> limite ou orçamento estourado, saldo negativo, alguém que te deve e já passou do vencimento.</li>
              <li>⚠️ <b>atenção:</b> “🤝 Amanhã vence a fatura do… cobre Fulano”, conta vencida sem “pago”, orçamento em 90%, meta perto do prazo, backup que falhou.</li>
              <li>ℹ️ <b>informação:</b> cartão fechando, salário ainda não marcado como recebido, backup atrasado.</li>
            </ul>
          </li>
          <li><b>Entradas:</b> tudo do tipo Renda no mês. <b>Saídas:</b> Necessidades + Desejos + parcelas do cartão do mês. <b>Investido:</b> tipo Poupança. <b>Saldo:</b> entradas − saídas − investido.</li>
          <li><b>💰 Saldo nas contas agora:</b> quanto há no Bradesco e no Flash hoje. Vem do último extrato importado mais o que foi lançado depois.</li>
          <li><b>Previsão do mês:</b> o que já foi recebido ou pago, o que ainda falta e quanto deve sobrar no fim. Também mostra quanto os amigos te devem naquele mês e o saldo contando com esse dinheiro voltando.</li>
          <li><b>Termômetro:</b> quanto das entradas já saiu. Até 70% 💚, até 100% ⚠️, acima de 100% 🔴.</li>
          <li><b>Gastos diários:</b> uma barra por dia do mês.</li>
          <li><b>Cartões:</b> o valor da fatura que você paga neste mês, o período de compras que entra nela e quanto do limite usa.</li>
          <li><b>Gastos por categoria:</b> onde o dinheiro foi. Com orçamento, a barra muda de cor ao se aproximar do limite.</li>
        </ul>
      </Secao>

      <Secao id="lancamentos" titulo="🧾 Lançamentos" link="/lancamentos">
        <p>Onde você <b>lança, edita, exclui e marca como pago</b>. Preencha data, descrição, tipo, categoria, valor e “Forma / onde”: Pix ou Débito (conta Bradesco), Vale-alimentação (Flash), Dinheiro ou um dos cartões de crédito.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Compra parcelada:</b> informe o número de parcelas e o valor total. O site espalha as parcelas pelas faturas seguintes.</li>
          <li><b>🤝 Comprei para outra pessoa?</b> Preencha com o nome de quem vai te pagar. A compra vai para Cobranças e aparece com a etiqueta 🤝 na lista.</li>
          <li><b>Compra no cartão:</b> entra na fatura conforme o dia de fechamento do cartão.</li>
          <li><b>Fixos do mês</b> aparecem na mesma tela. É ali que você marca “pago/recebido” mês a mês. Os de salário e adiantamento têm o link <b>📎 contracheque</b>.</li>
          <li><b>Coluna “Onde”:</b> 💳 nome do cartão = cartão de crédito (vai para a fatura) · 🏦 Bradesco = conta corrente, por Pix ou débito · 🍽️ Flash = vale-alimentação · 💵 Dinheiro = em espécie.</li>
          <li><b>Quadros do topo:</b> quanto saiu de cada lugar no mês e o 💰 saldo do Bradesco e do Flash. Em “Saldo das contas: como funciona / ajustar” você acerta o saldo com o que o app do banco mostra.</li>
          <li><b>Filtrar por onde:</b> toque em “🏦 Bradesco”, “🍽️ Flash”, “💳 Todos os cartões” ou no nome de um cartão para ver só aqueles lançamentos, com o total. O filtro continua ao trocar de mês. “limpar filtro” volta a mostrar tudo.</li>
          <li>✏️ edita, 🗑️ exclui. Lançamentos importados guardam o texto original do banco nas observações.</li>
        </ul>
      </Secao>

      <Secao id="importar" titulo="📥 Importar (faturas, extratos, contracheque)" link="/importar">
        <p>Em vez de digitar, envie o arquivo do banco. Nada é gravado antes de você conferir a <b>prévia</b>. Em “Esse arquivo é de”, escolha o cartão ou a conta:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Itaú</b> (Credicard, Hiper Card, Luiza): planilha <b>.xlsx</b> da fatura. Escolha o cartão.</li>
          <li><b>Porto Seguro:</b> planilha <b>.xlsx</b>. <b>Não renomeie o arquivo</b>: a data no nome (ex.: Fatura_Porto_Seguro_2027-01-18.xlsx) diz o mês da fatura.</li>
          <li><b>Mercado Pago:</b> o <b>PDF da fatura</b> (app do Mercado Pago → Cartão de crédito → Faturas → baixar PDF). Escolha o cartão do Mercado Pago. O fechamento e o vencimento vêm do PDF.</li>
          <li><b>Bradesco:</b> extrato <b>.csv</b> (ou <b>.ofx</b>). Escolha “Conta corrente”. Pagamentos de fatura de cartão não entram (as compras já vêm pela fatura), e o saldo final atualiza o 💰 saldo do Bradesco.</li>
          <li><b>Flash:</b> extrato <b>.csv</b>. Escolha “Flash / Vale-alimentação”. Os créditos da empresa entram como Renda, e o saldo final atualiza o 💰 saldo do Flash.</li>
          <li><b>Contracheque:</b> o <b>PDF</b>. O “Esse arquivo é de” não importa. Ele confirma os fixos “Salário” (5º dia útil) e “Adiantamento” (dia 20) com o valor real, cria esses fixos na primeira vez e guarda o PDF em Documentos.</li>
        </ul>
        <p><b>Na prévia:</b> desmarque o que não quer e ajuste tipo e categoria. “já existe” = já estava no site (não duplica). “confirma fixo” = o valor real de um fixo daquele mês. O site <b>aprende</b> as categorias que você escolhe e sugere na próxima vez (menos em textos genéricos como “PIX ENVIADO”). Se o banco informar outro dia de fechamento ou vencimento, o site oferece corrigir o cadastro do cartão.</p>
        <p><b>Tudo ou nada:</b> se der algum erro ao gravar, nada fica pela metade. É só tentar de novo.</p>
        <p className="text-sm text-gray-600">Uma fatura “aberta” (antes do fechamento) pode não ter as compras dos últimos dias. Importe de novo depois que fechar: só o que for novo entra.</p>
      </Secao>

      <Secao id="fixos" titulo="🔁 Fixos (entradas e despesas que se repetem)" link="/fixos">
        <p>Cadastre uma vez e o lançamento aparece <b>sozinho todo mês</b>, a partir do mês de início (e até o mês de fim, se tiver).</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Quando cai:</b> num dia do mês (ex.: dia 20) ou no <b>Nº dia útil</b> (ex.: 5º dia útil, sem sábados, domingos e feriados nacionais).</li>
          <li><b>Valor que muda todo mês</b> (salário): cadastre o valor de costume. O contracheque ou o extrato confirmam o valor real de cada mês, e desmarcar e marcar o “pago” não perde esse valor.</li>
          <li>Para parar um fixo sem perder o histórico, preencha “Termina em”. Excluir apaga de todos os meses.</li>
        </ul>
      </Secao>

      <Secao id="financiamentos" titulo="🏍️ Financiamentos (moto, carro, empréstimo)" link="/financiamentos">
        <p>Para dívidas pagas em <b>parcelas fixas todo mês</b>, por boleto ou débito.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Cadastrar pelo boleto:</b> envie o PDF do boleto (o que diz “Parcela 6 de 48”). O site preenche banco, contrato, valor, dia do vencimento e parcelas, e você só dá um nome (ex.: “Moto”). O PDF fica guardado em 📎 Documentos.</li>
          <li><b>Parcela nº / vence no mês:</b> se for cadastrar à mão, informe uma parcela e o mês em que ela vence (ex.: parcela 6 em 12/2026). As anteriores contam como pagas.</li>
          <li><b>Todo mês</b> a parcela aparece em Lançamentos (com “parcela 7 de 48”). Ao importar o extrato do Bradesco, o pagamento confirma a parcela sozinho, sem lançar em dobro. Se pagou de outro jeito, marque ✓ pago.</li>
          <li>A tela mostra a barra de progresso, quanto falta pagar, quando termina e avisa se alguma parcela venceu sem “pago”. Em 💰 Patrimônio, o que falta aparece como dívida.</li>
          <li><b>🏁 Encerrar:</b> quitou antes ou vendeu? As parcelas param de aparecer a partir do mês seguinte, e o histórico fica.</li>
        </ul>
      </Secao>

      <Secao id="cobrancas" titulo="🤝 Cobranças (comprei para outra pessoa)" link="/cobrancas">
        <p>Comprou algo no seu cartão para um amigo? Ao lançar (à vista ou parcelado, pelo site ou pelo app), preencha <b>“🤝 Comprei para outra pessoa?”</b> com o nome dele. Cada parcela aparece em Cobranças com o dia em que a <b>fatura do cartão vence</b>.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Avisos no painel:</b> um dia antes e no dia do vencimento (“Amanhã vence a fatura do Hiper Card: cobre João — R$ 120”). Quem já passou do prazo aparece em vermelho.</li>
          <li><b>📧 E-mail no seu Gmail</b> às 6h do dia anterior e do dia do vencimento. As atrasadas são lembradas a cada 3 dias, e nunca chegam dois e-mails no mesmo dia. Para conferir, use “📧 Enviar um e-mail de teste agora” no topo de Cobranças.</li>
          <li><b>📲 Cobrar no WhatsApp:</b> abre a mensagem pronta com o que vence nos próximos 10 dias e o total. Você só escolhe o contato.</li>
          <li><b>✅ Recebi:</b> marca cada parcela como paga, e o aviso some. “desfazer” volta atrás.</li>
          <li>Para a data ficar exata, o cartão precisa ter o <b>dia de fechamento</b> e o <b>dia de vencimento</b> em Cartões. Sem vencimento, o site estima 7 dias depois do fechamento. Sem nenhum dos dois, considera o dia 10 do mês seguinte.</li>
        </ul>
      </Secao>

      <Secao id="cartoes" titulo="💳 Cartões e faturas" link="/cartoes">
        <p>Cada cartão tem <b>banco, cor, limite, dia de fechamento e dia de vencimento</b>.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Fechamento</b> (o mais importante): compra <b>até</b> esse dia → fatura deste mês. Compra <b>depois</b> → fatura do mês seguinte.</li>
          <li><b>Vencimento:</b> o dia de pagar a fatura (ex.: Hiper fecha dia 18 e vence dia 25; Mercado Pago fecha dia 9 e vence dia 14). É usado nas cobranças dos amigos.</li>
          <li><b>➕ Adicionar cartão:</b> digite o banco e clique em “Adicionar cartão” para criar o próximo número (Cartão 07, 08…). Depois preencha limite, fechamento e vencimento. Antes, veja se há algum cartão <b>sem nome</b> sobrando: é só preencher o banco nele.</li>
          <li><b>Remover:</b> aparece em cartões sem nome e só funciona se não houver lançamentos nele. Cartão antigo que você não usa mais é melhor só renomear, para não perder o histórico.</li>
          <li>No app Android (1.5), toque em <b>⋮ → Atualizar categorias</b> para o cartão novo aparecer.</li>
          <li>Na mesma tela fica a <b>renda configurada</b>, usada como referência no termômetro.</li>
        </ul>
      </Secao>

      <Secao id="orcamento" titulo="🎯 Orçamento" link="/orcamento">
        <p>Defina um <b>limite mensal por categoria</b> (ex.: Mercado R$ 800). A tela mostra quanto já usou e compara com o mês anterior, e o painel avisa em 90% e quando estoura.</p>
      </Secao>

      <Secao id="balanco" titulo="📅 Balanço" link="/balanco">
        <p>Os <b>12 meses do ano lado a lado</b>: entradas, saídas, saldo, gráfico Entradas × Saídas e total por cartão. Tem botão para baixar em Excel.</p>
      </Secao>

      <Secao id="metas" titulo="🐷 Metas e 💰 Patrimônio" link="/metas">
        <p><b>Metas:</b> crie um objetivo com valor e prazo (reserva, viagem…). Lançamentos do tipo Poupança ligados à meta enchem a barra.</p>
        <p><b>Patrimônio:</b> o que você tem guardado, investido, veículos e imóveis. É o retrato do que é seu, além do mês a mês.</p>
      </Secao>

      <Secao id="busca" titulo="🔎 Buscar e exportar para Excel" link="/busca">
        <p>Procure por texto, tipo, categoria, “onde” (cartão, Bradesco, Flash, dinheiro) e período, com o total do que foi encontrado. Dá para editar e excluir direto do resultado e <b>baixar em Excel</b>.</p>
        <p><b>Categorias:</b> em <Link className="underline" href="/categorias">Categorias</Link> você cria e renomeia categorias (o emoji faz parte do nome, ex.: “🛒 Mercado”).</p>
      </Secao>

      <Secao id="documentos" titulo="📎 Documentos (contracheques guardados)" link="/documentos">
        <p>Cada contracheque em PDF que você importa fica <b>guardado sozinho</b>, no mês de competência dele, protegido pela sua senha. Em Documentos você abre (👁️), baixa (⬇️) ou exclui cada arquivo, e pode guardar outros: informe de rendimentos, comprovantes, fotos (PDF, JPG ou PNG, até 5 MB).</p>
        <p>Em Lançamentos, os fixos “Salário” e “Adiantamento” mostram um <b>📎 contracheque</b> que abre o PDF daquele mês. O mesmo arquivo enviado duas vezes não é guardado em dobro.</p>
      </Secao>

      <Secao id="backup" titulo="💾 Backup" link="/backup">
        <p><b>Automático:</b> todo <b>domingo às 6h</b> o site manda para a pasta <b>“Gestão Julio - Backups”</b> do seu Google Drive:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>o <b>backup .json</b>, que serve para restaurar (ficam os 4 mais recentes, cerca de 1 mês);</li>
          <li>uma <b>planilha Excel</b> do ano e um <b>relatório PDF</b> do mês, para ler e imprimir (fica só a versão mais recente);</li>
          <li>os <b>PDFs dos Documentos</b>, na subpasta “Documentos”.</li>
        </ul>
        <p><b>Manual:</b> “⬇️ Baixar backup agora” (.json), “📊 Planilha Excel” e “📄 Relatório PDF”, a qualquer momento.</p>
        <p><b>Restaurar</b> troca todos os dados atuais pelos do arquivo. Pede para digitar RESTAURAR e, se der erro, nada muda. O painel avisa quando faz mais de 2 semanas sem backup ou quando o automático falha.</p>
      </Secao>

      <Secao id="celular" titulo="📱 No celular">
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Instalar app</b> (botão no topo): o site vira um ícone na tela inicial e abre como aplicativo. O menu do topo fica numa linha só, que você arrasta para o lado.</li>
          <li><b>App Android “Gestão JC” (versão 1.5):</b> lançamento rápido que envia direto para o site. Tem lançamento e compra parcelada, todas as formas do site (incluindo Vale-alimentação/Flash), o campo <b>“🤝 Comprei para”</b> e “Desfazer último lançamento”.</li>
          <li><b>Configurar o app</b> (⋮ → Configurações):
            <ul className="list-[circle] pl-5">
              <li>Endereço: <code>https://gestao-financas-julio.vercel.app/api/app</code></li>
              <li>Senha: o mesmo valor do <b>APP_TOKEN</b> da Vercel</li>
            </ul>
            Depois toque em <b>⋮ → Atualizar categorias</b> para carregar categorias, cartões, formas e os nomes de quem te deve.</li>
        </ul>
      </Secao>

      <Secao id="seguranca" titulo="🔒 Segurança" link="/seguranca">
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Senha errada:</b> depois de 5 erros seguidos, aquela rede fica bloqueada por 15 minutos. Ataques de muitos lugares ao mesmo tempo só deixam cada tentativa mais lenta, sem travar o seu acesso.</li>
          <li>Em <b>🔒</b> (no topo, ao lado de “Sair”) você vê as últimas tentativas de login e pode <b>desconectar todos os outros aparelhos</b>. O login vale 30 dias em cada aparelho.</li>
          <li><b>Senhas do site</b> ficam na Vercel, nas variáveis de ambiente: APP_PASSWORD (login), APP_TOKEN (app Android) e AUTH_SECRET. Deixe todas como <b>Secreto</b> e nunca coloque valores reais no GitHub nem aqui no chat.</li>
          <li>O backup e o e-mail usam o seu próprio script do Google (BACKUP_URL + BACKUP_SEGREDO). Ninguém consegue ler o seu Drive por ali.</li>
        </ul>
      </Secao>

      <Secao id="tipos" titulo="📚 Tipos e palavras usadas">
        <dl className="grid sm:grid-cols-[10rem_1fr] gap-x-4 gap-y-2">
          <dt className="font-semibold">Renda</dt><dd>Dinheiro que entra: salário, adiantamento, Pix recebido, crédito do Flash.</dd>
          <dt className="font-semibold">Necessidades</dt><dd>O essencial: mercado, moradia, contas, saúde, transporte, pet.</dd>
          <dt className="font-semibold">Desejos</dt><dd>O que dá para cortar: lazer, iFood, roupas, compras por impulso.</dd>
          <dt className="font-semibold">Poupança</dt><dd>Dinheiro guardado ou investido (sai da conta, mas continua seu).</dd>
          <dt className="font-semibold">Conta no mês</dt><dd>Entrada que cai num mês, mas é para o seguinte (crédito do Flash no fim do mês). Conta nas entradas do mês escolhido.</dd>
          <dt className="font-semibold">🔁 Transferência</dt><dd>Dinheiro que só muda de lugar: o <b>Pix que paga a fatura do cartão</b> (as compras já contaram pela fatura) ou uma transferência entre contas suas. Fica registrado, mas não conta como gasto nem como entrada.</dd>
          <dt className="font-semibold">Fechamento</dt><dd>Dia em que a fatura do cartão “fecha”. Decide em qual fatura cada compra cai.</dd>
          <dt className="font-semibold">Vencimento</dt><dd>Dia de pagar a fatura. Também é o prazo para cobrar quem te deve.</dd>
          <dt className="font-semibold">Fixo</dt><dd>Lançamento que se repete todo mês sozinho.</dd>
          <dt className="font-semibold">Pago / recebido</dt><dd>Marca o que já aconteceu. O resto conta como “a pagar / a receber” na previsão.</dd>
          <dt className="font-semibold">Comprei para</dt><dd>Compra sua feita para outra pessoa, que vai te pagar de volta (vai para 🤝 Cobranças).</dd>
        </dl>
      </Secao>

      <Secao id="duvidas" titulo="🤔 Dúvidas comuns">
        <dl className="space-y-3">
          <div><dt className="font-semibold">A fatura do site não bate com a do banco.</dt>
            <dd>Confira o dia de <b>fechamento</b> em Cartões (não é o vencimento). O jeito mais garantido é importar a fatura do banco: ela coloca cada parcela na fatura exata.</dd></div>
          <div><dt className="font-semibold">Importei o mesmo arquivo duas vezes. Duplicou?</dt>
            <dd>Não. Na segunda vez as linhas aparecem como “já existe” e ficam desmarcadas.</dd></div>
          <div><dt className="font-semibold">Apareceu “Não encontrei lançamentos nesse arquivo”.</dt>
            <dd>Confira se é o arquivo original do banco (não um print) e se o cartão certo está escolhido. Na fatura do Porto Seguro, mantenha a data no nome do arquivo.</dd></div>
          <div><dt className="font-semibold">O salário aparece em dobro.</dt>
            <dd>Use o fixo (ou o contracheque) para o salário. Se uma linha do extrato for o salário, ela aparece como “já existe” ou “confirma fixo”. Se estiver errado, desmarque a linha ou toque em “não é esse fixo”.</dd></div>
          <div><dt className="font-semibold">O saldo do Flash (ou do Bradesco) no app é diferente do site.</dt>
            <dd>“Entradas do mês” mostra só o que entrou <b>neste mês</b>. O dinheiro que está na conta agora aparece em <b>💰 Saldo nas contas</b>, no painel e em Lançamentos. Importe o extrato de novo, ou use “Ajustar saldo” em Lançamentos, para acertar com o app.</dd></div>
          <div><dt className="font-semibold">A data de uma cobrança está estranha.</dt>
            <dd>Cadastre o <b>dia de fechamento</b> e o <b>dia de vencimento</b> do cartão em Cartões. As datas são recalculadas na hora.</dd></div>
          <div><dt className="font-semibold">Não chegou o e-mail de lembrete.</dt>
            <dd>Ele só é enviado quando alguma cobrança vence amanhã ou hoje (ou está atrasada, a cada 3 dias). Para testar, use “📧 Enviar um e-mail de teste agora” em Cobranças. Veja também a caixa de spam.</dd></div>
          <div><dt className="font-semibold">O app diz “401: senha (token) do app não confere”.</dt>
            <dd>A senha do app tem que ser igual ao <b>APP_TOKEN</b> da Vercel. Se você trocou o APP_TOKEN, digite o novo em ⋮ → Configurações no app.</dd></div>
          <div><dt className="font-semibold">Errei a categoria de uma importação.</dt>
            <dd>Edite o lançamento (✏️). Na próxima importação, escolha a categoria certa na prévia: o site passa a lembrar dela.</dd></div>
          <div><dt className="font-semibold">Apareceu “Muitas senhas erradas”.</dt>
            <dd>Depois de 5 senhas erradas seguidas o login fica bloqueado por 15 minutos naquela rede. Espere o tempo indicado e tente de novo.</dd></div>
          <div><dt className="font-semibold">Esqueci a senha.</dt>
            <dd>A senha fica na Vercel (variável APP_PASSWORD, em Settings → Environment Variables). Troque lá e depois faça <b>Deployments → ⋯ → Redeploy</b>.</dd></div>
        </dl>
      </Secao>

      <p className="text-center text-sm"><a href="#" className="underline text-gray-500">voltar ao topo ↑</a></p>
    </div>
  );
}
