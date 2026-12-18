import Link from "next/link";

export const metadata = { title: "Como usar · Gestão Julio Cesar" };

const SECOES: { id: string; titulo: string }[] = [
  { id: "comeco", titulo: "O que é o site" },
  { id: "rotina", titulo: "Rotina do mês" },
  { id: "painel", titulo: "Painel" },
  { id: "lancamentos", titulo: "Lançamentos" },
  { id: "importar", titulo: "Importar" },
  { id: "fixos", titulo: "Fixos" },
  { id: "cartoes", titulo: "Cartões e faturas" },
  { id: "orcamento", titulo: "Orçamento" },
  { id: "balanco", titulo: "Balanço" },
  { id: "metas", titulo: "Metas e Patrimônio" },
  { id: "busca", titulo: "Buscar e Excel" },
  { id: "cobrancas", titulo: "Cobranças" },
  { id: "documentos", titulo: "Documentos" },
  { id: "backup", titulo: "Backup" },
  { id: "celular", titulo: "No celular" },
  { id: "tipos", titulo: "Tipos e palavras" },
  { id: "duvidas", titulo: "Dúvidas comuns" },
];

function Secao({ id, titulo, link, children }: { id: string; titulo: string; link?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card p-5 scroll-mt-4 space-y-2 text-[15px] leading-relaxed">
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

      <Secao id="comeco" titulo="📈 O que é o site">
        <p>É o seu controle financeiro: tudo o que <b>entra</b> (salário, adiantamento, Pix recebido, crédito do Flash) e tudo o que <b>sai</b> (contas, compras, faturas dos cartões), organizado por mês, por cartão e por categoria.</p>
        <p>Os dados ficam guardados num banco de dados na internet, protegido pela sua senha. Você pode abrir pelo computador, pelo celular (como app instalado) e lançar pelo app Android <b>Gestão JC</b>: tudo cai no mesmo lugar.</p>
      </Secao>

      <Secao id="rotina" titulo="🗓️ Rotina do mês (o jeito mais fácil)">
        <ol className="list-decimal pl-5 space-y-1">
          <li><b>Uma vez só:</b> confira os <Link className="underline" href="/cartoes">cartões</Link> (dia de fechamento!) e cadastre os <Link className="underline" href="/fixos">fixos</Link> (salário, adiantamento, aluguel, internet…).</li>
          <li><b>No dia a dia:</b> lance o que não vem em arquivo (dinheiro, Pix avulso, compra parcelada nova), pelo site ou pelo app.</li>
          <li><b>Quando o salário cair:</b> importe o <b>contracheque</b> (PDF) — ele confirma salário e adiantamento com o valor real.</li>
          <li><b>Quando a fatura fechar:</b> importe a <b>fatura do cartão</b> (.xlsx do Itaú). As parcelas caem nos meses certos e o total bate com o banco.</li>
          <li><b>De vez em quando:</b> importe o <b>extrato do Bradesco</b> e do <b>Flash</b> (.csv). O que já existe é reconhecido e não duplica.</li>
          <li><b>Marque o “pago”</b> das contas fixas em Lançamentos, para a previsão do mês ficar certa.</li>
          <li><b>No fim do mês:</b> olhe o painel e o <Link className="underline" href="/balanco">balanço</Link>, e ajuste o <Link className="underline" href="/orcamento">orçamento</Link> se precisar.</li>
        </ol>
      </Secao>

      <Secao id="painel" titulo="📊 Painel" link="/">
        <p>O resumo de <b>um mês</b>. As setas ◀ ▶ trocam o mês e tudo muda junto.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Primeiros passos:</b> checklist do que falta configurar. Cada item some quando você conclui; dá para esconder.</li>
          <li><b>Avisos:</b> 🔴 problema (limite ou orçamento estourado, saldo negativo), ⚠️ atenção (conta vencida sem “pago”, orçamento em 90%, meta perto do prazo), ℹ️ informação (cartão fechando, salário ainda não marcado como recebido).</li>
          <li><b>Entradas:</b> tudo do tipo Renda no mês. <b>Saídas:</b> Necessidades + Desejos + parcelas do cartão do mês. <b>Investido:</b> tipo Poupança. <b>Saldo:</b> entradas − saídas − investido.</li>
          <li><b>Previsão do mês:</b> o que já foi recebido/pago e o que ainda falta, e quanto deve sobrar no fim. Depende do “pago” marcado em Lançamentos.</li>
          <li><b>Termômetro:</b> quanto das entradas já saiu. Até 70% 💚, até 100% ⚠️, acima 🔴.</li>
          <li><b>Gastos diários:</b> uma barra por dia do mês.</li>
          <li><b>Cartões:</b> o valor da fatura que você paga neste mês, o período de compras que entra nela e quanto do limite usa.</li>
          <li><b>Gastos por categoria:</b> onde o dinheiro foi; com orçamento, a barra muda de cor ao se aproximar do limite.</li>
        </ul>
      </Secao>

      <Secao id="lancamentos" titulo="🧾 Lançamentos" link="/lancamentos">
        <p>Onde você <b>lança, edita, exclui e marca como pago</b>. Escolha data, descrição, tipo, categoria, valor e “Forma / onde”: Pix ou Débito (conta Bradesco), Vale-alimentação (Flash), Dinheiro ou um dos cartões de crédito.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Parcelado:</b> informe o número de parcelas e o valor total; o site espalha as parcelas pelas faturas seguintes.</li>
          <li><b>Compra no cartão:</b> entra na fatura conforme o dia de fechamento do cartão.</li>
          <li><b>Fixos do mês</b> aparecem na mesma tela: é ali que você marca “pago/recebido” mês a mês.</li>
          <li><b>Coluna “Onde”:</b> 💳 nome do cartão = cartão de crédito (vai para a fatura) · 🏦 Bradesco = conta corrente, por Pix ou débito · 🍽️ Flash = vale-alimentação da empresa · 💵 Dinheiro = em espécie. No topo da tela aparece quanto saiu de cada lugar no mês.</li>
          <li><b>Filtrar por onde:</b> toque em “🏦 Bradesco”, “🍽️ Flash”, “💳 Todos os cartões” ou no nome de um cartão para ver só aqueles lançamentos, com o total. Os quadros do topo também filtram. O filtro continua ao trocar de mês; “limpar filtro” volta a mostrar tudo.</li>
          <li>✏️ edita, 🗑️ exclui. Lançamentos importados guardam o texto original do banco nas observações.</li>
        </ul>
      </Secao>

      <Secao id="importar" titulo="📥 Importar (fatura, extrato, contracheque)" link="/importar">
        <p>Em vez de digitar, envie o arquivo do banco. Nada é gravado antes de você conferir a <b>prévia</b>.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Fatura do cartão</b> (.xlsx do Itaú: Credicard, Hiper, Luiza; e do Porto Seguro — deixe a data no nome do arquivo, ex.: Fatura_Porto_Seguro_2027-01-18.xlsx; e o PDF da fatura do Mercado Pago, que já traz fechamento e vencimento): escolha o cartão em “Esse arquivo é de”. Pagamentos da fatura ficam de fora sozinhos; se o banco informar outro dia de fechamento, o site oferece corrigir o cadastro.</li>
          <li><b>Extrato da conta</b> (.csv do Bradesco ou .ofx): escolha “Conta corrente”. Pagamento de fatura de cartão não entra (as compras já vêm pela fatura).</li>
          <li><b>Flash</b> (.csv): escolha “Flash / Vale-alimentação”. Os créditos da empresa entram como Renda.</li>
          <li><b>Contracheque</b> (.pdf): confirma os fixos “Salário” (5º dia útil) e “Adiantamento” (dia 20) com o valor real do mês; na primeira vez cria esses fixos.</li>
        </ul>
        <p><b>Na prévia:</b> desmarque o que não quer, ajuste tipo e categoria. “já existe” = já estava no site (não duplica). “confirma fixo” = o valor real de um fixo daquele mês. O site <b>aprende</b> as categorias que você escolhe e sugere na próxima vez (menos em textos genéricos como “PIX ENVIADO”).</p>
        <p className="text-sm text-gray-600">Fatura “aberta” (antes do fechamento) pode não ter as compras dos últimos dias. Importe de novo depois que fechar: só o que for novo entra.</p>
      </Secao>

      <Secao id="fixos" titulo="🔁 Fixos (entradas e despesas que se repetem)" link="/fixos">
        <p>Cadastre uma vez e o lançamento aparece <b>sozinho todo mês</b>, a partir do mês de início (e até o mês de fim, se tiver).</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Quando cai:</b> num dia do mês (ex.: dia 20) ou no <b>Nº dia útil</b> (ex.: 5º dia útil, sem sábados, domingos e feriados nacionais).</li>
          <li>Valor que muda todo mês (salário): cadastre o valor de costume; o contracheque ou o extrato confirmam o valor real de cada mês.</li>
          <li>Para parar um fixo sem perder o histórico, preencha “Termina em”. Excluir apaga de todos os meses.</li>
        </ul>
      </Secao>

      <Secao id="cartoes" titulo="💳 Cartões e faturas" link="/cartoes">
        <p>Cada cartão tem <b>banco, cor, limite e dia de fechamento</b>. O fechamento é o mais importante:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Compra <b>até</b> o dia do fechamento → fatura deste mês. Compra <b>depois</b> → fatura do mês seguinte.</li>
          <li>Não confunda com o <b>vencimento</b> (o dia de pagar). Ex.: Hiper fecha dia 18 e vence dia 25.</li>
          <li>Na mesma tela fica a <b>renda configurada</b>, usada como referência no termômetro.</li>
        </ul>
      </Secao>

      <Secao id="orcamento" titulo="🎯 Orçamento" link="/orcamento">
        <p>Defina um <b>limite mensal por categoria</b> (ex.: Mercado R$ 800). A tela mostra quanto já usou, compara com o mês anterior, e o painel avisa em 90% e quando estoura.</p>
      </Secao>

      <Secao id="balanco" titulo="📅 Balanço" link="/balanco">
        <p>Os <b>12 meses do ano lado a lado</b>: entradas, saídas, saldo, gráfico Entradas × Saídas e total por cartão. Botão para baixar em Excel.</p>
      </Secao>

      <Secao id="metas" titulo="🐷 Metas e 💰 Patrimônio" link="/metas">
        <p><b>Metas:</b> crie um objetivo com valor e prazo (reserva, viagem…). Lançamentos do tipo Poupança ligados à meta enchem a barra.</p>
        <p><b>Patrimônio:</b> o que você tem guardado, investido, veículos e imóveis — o retrato do que é seu, além do mês a mês.</p>
      </Secao>

      <Secao id="busca" titulo="🔎 Buscar e exportar para Excel" link="/busca">
        <p>Procure por texto, tipo, categoria, forma/cartão e período, com o total do que foi encontrado. Dá para editar e excluir direto do resultado e <b>baixar em Excel</b>.</p>
        <p><b>Categorias:</b> em <Link className="underline" href="/categorias">Categorias</Link> você cria e renomeia categorias (o emoji faz parte do nome, ex.: “🛒 Mercado”).</p>
      </Secao>

      <Secao id="cobrancas" titulo="🤝 Cobranças (comprei para outra pessoa)" link="/cobrancas">
        <p>Comprou algo no seu cartão para um amigo? Ao lançar (à vista ou parcelado), preencha <b>“🤝 Comprei para outra pessoa?”</b> com o nome dele. Cada parcela aparece em Cobranças com o dia em que a <b>fatura do cartão vence</b> (cadastre o dia de vencimento em Cartões).</p>
        <p>O painel avisa <b>um dia antes</b> e <b>no dia</b> do vencimento (“Amanhã vence a fatura do Hiper Card: cobre João — R$ 120”) e mostra em vermelho quem já passou do prazo. Também chega um <b>e-mail no seu Gmail</b> às 6h do dia anterior e do dia do vencimento (atrasados: a cada 3 dias). Em Cobranças, o botão <b>📲 Cobrar no WhatsApp</b> abre a mensagem pronta com as parcelas e o total; quando a pessoa pagar, toque em <b>✅ Recebi</b>.</p>
      </Secao>

      <Secao id="documentos" titulo="📎 Documentos (contracheques guardados)" link="/documentos">
        <p>Cada contracheque em PDF que você importa fica <b>guardado sozinho</b>, no mês de competência dele, protegido pela sua senha. Em Documentos você abre (👁️), baixa (⬇️) ou exclui cada arquivo, e pode guardar outros: informe de rendimentos, comprovantes, fotos (PDF, JPG ou PNG, até 5 MB).</p>
        <p>Em Lançamentos, os fixos “Salário” e “Adiantamento” mostram um <b>📎 contracheque</b> que abre o PDF daquele mês. O mesmo arquivo enviado duas vezes não é guardado em dobro.</p>
      </Secao>

      <Secao id="backup" titulo="💾 Backup" link="/backup">
        <p>Cópia de todos os seus dados. <b>Automático:</b> depois de configurado uma vez, todo domingo às 6h o site manda uma cópia para a pasta “Gestão Julio - Backups” do seu Google Drive (o backup .json — guarda os 4 últimos —, uma planilha Excel e um relatório PDF para ler, além dos PDFs dos Documentos). <b>Manual:</b> “Baixar backup agora” gera um arquivo .json no seu aparelho.</p>
        <p><b>Restaurar</b> troca todos os dados atuais pelos do arquivo (pede para digitar RESTAURAR; se der erro, nada muda). O painel avisa quando faz mais de 2 semanas sem backup.</p>
      </Secao>

      <Secao id="celular" titulo="📱 No celular">
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Instalar app</b> (botão no topo): o site vira um ícone na tela inicial e abre como aplicativo.</li>
          <li><b>App Android “Gestão JC”:</b> lançamento rápido que envia direto para o site.</li>
        </ul>
      </Secao>

      <Secao id="tipos" titulo="📚 Tipos e palavras usadas">
        <dl className="grid sm:grid-cols-[10rem_1fr] gap-x-4 gap-y-2">
          <dt className="font-semibold">Renda</dt><dd>Dinheiro que entra: salário, adiantamento, Pix recebido, crédito do Flash.</dd>
          <dt className="font-semibold">Necessidades</dt><dd>O essencial: mercado, moradia, contas, saúde, transporte, pet.</dd>
          <dt className="font-semibold">Desejos</dt><dd>O que dá para cortar: lazer, iFood, roupas, compras por impulso.</dd>
          <dt className="font-semibold">Poupança</dt><dd>Dinheiro guardado ou investido (sai da conta, mas continua seu).</dd>
          <dt className="font-semibold">Fechamento</dt><dd>Dia em que a fatura do cartão “fecha”; decide em qual fatura cada compra cai.</dd>
          <dt className="font-semibold">Fixo</dt><dd>Lançamento que se repete todo mês sozinho.</dd>
          <dt className="font-semibold">Pago / recebido</dt><dd>Marca o que já aconteceu; o resto conta como “a pagar / a receber” na previsão.</dd>
        </dl>
      </Secao>

      <Secao id="duvidas" titulo="🤔 Dúvidas comuns">
        <dl className="space-y-3">
          <div><dt className="font-semibold">A fatura do site não bate com a do banco.</dt>
            <dd>Confira o dia de <b>fechamento</b> em Cartões (não é o vencimento). O jeito mais garantido é importar a fatura do banco: ela coloca cada parcela na fatura exata.</dd></div>
          <div><dt className="font-semibold">Importei o mesmo arquivo duas vezes. Duplicou?</dt>
            <dd>Não. Na segunda vez as linhas aparecem como “já existe” e ficam desmarcadas.</dd></div>
          <div><dt className="font-semibold">O salário aparece em dobro.</dt>
            <dd>Use o fixo (ou o contracheque) para o salário. Se uma linha do extrato for o salário, ela aparece como “já existe” ou “confirma fixo”. Se estiver errado, desmarque a linha ou toque em “não é esse fixo”.</dd></div>
          <div><dt className="font-semibold">O saldo do Flash (ou do Bradesco) no app é diferente do site.</dt>
            <dd>“Entradas do mês” mostra só o que entrou <b>neste mês</b> (ex.: o crédito de R$ 120 de dezembro). O dinheiro que está na conta agora aparece em <b>💰 Saldo nas contas</b>, no painel e em Lançamentos. Ele vem do saldo do último extrato importado mais o que foi lançado depois. Importe o extrato de novo, ou use “Ajustar saldo” em Lançamentos, para acertar com o app.</dd></div>
          <div><dt className="font-semibold">Errei a categoria de uma importação.</dt>
            <dd>Edite o lançamento (✏️). Na próxima importação, escolha a categoria certa na prévia: o site passa a lembrar dela.</dd></div>
          <div><dt className="font-semibold">Apareceu “Muitas senhas erradas”.</dt>
            <dd>Depois de 5 senhas erradas seguidas o login fica bloqueado por 15 minutos naquela rede. Espere o tempo indicado e tente de novo. Em 🔒 (no topo, ao lado de “Sair”) você vê as últimas tentativas de login e pode desconectar todos os outros aparelhos.</dd></div>
          <div><dt className="font-semibold">Esqueci a senha.</dt>
            <dd>A senha fica na Vercel (variável APP_PASSWORD). Troque lá e faça um novo deploy.</dd></div>
        </dl>
      </Secao>

      <p className="text-center text-sm"><a href="#" className="underline text-gray-500">voltar ao topo ↑</a></p>
    </div>
  );
}
