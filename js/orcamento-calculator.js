/**
 * JoyFix - Calculadora de orçamento
 *
 * PRECOS é a única fonte de preços do site: as etiquetas, o total e a
 * mensagem do WhatsApp saem todos daqui.
 */
(function () {
  'use strict';

  const PRECOS = {
    // Preço final ao cliente, com a mão de obra já inclusa, por quantidade.
    // O que está no modelo vale por cima do padrão.
    finais: {
      analogicoOriginal: {
        padrao: { 1: 80 },
        XboxSeries: { 1: 90 },
        PS5Edge: { 2: 160 },
      },
      analogicoMagnetico: {
        padrao: { 2: 180 },
        PS5Edge: { 2: 200 },
      },
      conectorCarga: {
        PS4: { 1: 70 },
      },
    },
    // O que não tem preço final é cobrado como peça + mão de obra.
    maoDeObra: { padrao: 60, PS5: 70, PS5Edge: 70 },
    pecas: {
      analogicoOriginal: 20,
      analogicoMagnetico: 35,
      membranaBotoes: 25,
      bateria: 40,
    },
  };

  const MAX_ANALOGICOS = 2; // por controle
  const SEM_BATERIA = ['XboxOne', 'XboxSeries']; // usam pilhas AA

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const formatBRL = (value) => `R$ ${value.toFixed(2).replace('.', ',')}`;
  const lados = (n) => (n === 1 ? '1 lado' : `${n} lados`);

  // ---------- Preços ----------

  function precoFinal(servico, modelo, quantidade) {
    const tabela = PRECOS.finais[servico];
    return { ...tabela.padrao, ...tabela[modelo] }[quantidade];
  }

  function maoDeObra(modelo) {
    return PRECOS.maoDeObra[modelo] ?? PRECOS.maoDeObra.padrao;
  }

  // Preço dos analógicos de um controle, sempre com a mão de obra inclusa.
  function precoAnalogicos(modelo, originais, magneticos) {
    const final =
      (!magneticos && precoFinal('analogicoOriginal', modelo, originais)) ||
      (!originais && precoFinal('analogicoMagnetico', modelo, magneticos));
    return (
      final ||
      maoDeObra(modelo) +
        originais * PRECOS.pecas.analogicoOriginal +
        magneticos * PRECOS.pecas.analogicoMagnetico
    );
  }

  // ---------- Leitura de um controle na tela ----------

  const linha = (card, peca) => $(`[data-peca="${peca}"]`, card);

  function quantidade(card, peca) {
    const row = linha(card, peca);
    const input = $('input[type="number"]', row);
    if (input) return parseInt(input.value, 10) || 0;
    return $('input[type="checkbox"]', row).checked ? 1 : 0;
  }

  function orcamentoDoControle(card) {
    const select = $('select', card);
    const modelo = select.value;
    const originais = quantidade(card, 'analogicoOriginal');
    const magneticos = quantidade(card, 'analogicoMagnetico');
    const itens = [];

    if (originais || magneticos) {
      const nomes = [];
      if (originais) nomes.push(`Analógico Original (${lados(originais)})`);
      if (magneticos) nomes.push(`Analógico Magnético (${lados(magneticos)})`);
      itens.push({ nome: nomes.join(' + '), valor: precoAnalogicos(modelo, originais, magneticos) });
    }
    if (quantidade(card, 'conectorCarga')) {
      itens.push({ nome: 'Conector de Carga', valor: precoFinal('conectorCarga', modelo, 1) });
    }

    // Só cobra mão de obra se nenhum item acima já a inclui.
    const valorMaoDeObra = itens.length ? 0 : maoDeObra(modelo);
    if (valorMaoDeObra) itens.push({ nome: 'Mão de Obra', valor: valorMaoDeObra });

    if (quantidade(card, 'membranaBotoes')) {
      itens.push({ nome: 'Demais Botões', valor: PRECOS.pecas.membranaBotoes });
    }
    if (quantidade(card, 'bateria')) {
      itens.push({ nome: 'Bateria', valor: PRECOS.pecas.bateria });
    }

    return {
      nome: modelo ? select.options[select.selectedIndex].text : 'Modelo não informado',
      vazio: !modelo && itens.length === 1 && valorMaoDeObra > 0,
      itens,
      maoDeObra: valorMaoDeObra,
      total: itens.reduce((soma, item) => soma + item.valor, 0),
    };
  }

  // Controles ainda em branco não contam, mas sempre sobra pelo menos um.
  function calcularOrcamento() {
    const todos = $$('.controller-item').map(orcamentoDoControle);
    const preenchidos = todos.filter((controle) => !controle.vazio);
    const controles = preenchidos.length ? preenchidos : todos.slice(0, 1);
    const somar = (campo) => controles.reduce((soma, controle) => soma + controle[campo], 0);
    return { controles, maoDeObra: somar('maoDeObra'), total: somar('total') };
  }

  // ---------- Tela ----------

  function atualizarEtiquetas(card) {
    const modelo = $('select', card).value;
    // Espaço fixo dentro de cada preço, para o celular só quebrar a linha entre eles.
    const porLado = (preco) =>
      [1, 2].map((n) => `${lados(n)} ${formatBRL(preco(n))}`.replace(/ /g, '\u00a0')).join(' · ');
    const etiquetas = {
      analogicoOriginal: porLado((n) => precoAnalogicos(modelo, n, 0)),
      analogicoMagnetico: porLado((n) => precoAnalogicos(modelo, 0, n)),
      conectorCarga: formatBRL(precoFinal('conectorCarga', 'PS4', 1)),
      membranaBotoes: `+ ${formatBRL(PRECOS.pecas.membranaBotoes)}`,
      bateria: `+ ${formatBRL(PRECOS.pecas.bateria)}`,
    };
    Object.entries(etiquetas).forEach(([peca, texto]) => {
      $('.preco', linha(card, peca)).textContent = texto;
    });
  }

  function atualizarTotal() {
    const orcamento = calcularOrcamento();
    $('#labor-price').textContent = orcamento.maoDeObra ? formatBRL(orcamento.maoDeObra) : 'Inclusa';

    const total = $('#total-orcamento');
    total.textContent = formatBRL(orcamento.total);
    total.classList.add('pulse-animation');
    setTimeout(() => total.classList.remove('pulse-animation'), 300);
  }

  function definirQuantidade(card, peca, valor) {
    const row = linha(card, peca);
    const input = $('input[type="number"]', row);
    if (input) input.value = valor;
    $('input[type="checkbox"]', row).checked = valor > 0;
  }

  // Um controle só tem dois analógicos: escolher um tipo tira o que sobrar do outro.
  function definirAnalogicos(card, peca, valor) {
    const novo = Math.min(MAX_ANALOGICOS, Math.max(0, valor || 0));
    const outra = peca === 'analogicoOriginal' ? 'analogicoMagnetico' : 'analogicoOriginal';
    definirQuantidade(card, peca, novo);
    definirQuantidade(card, outra, Math.min(quantidade(card, outra), MAX_ANALOGICOS - novo));
  }

  function atualizarModelo(card) {
    const select = $('select', card);
    select.classList.toggle('selected', Boolean(select.value));

    const semBateria = SEM_BATERIA.includes(select.value);
    const bateria = linha(card, 'bateria');
    if (semBateria) definirQuantidade(card, 'bateria', 0);
    $('input', bateria).disabled = semBateria;
    bateria.style.opacity = semBateria ? '0.5' : '';

    const temConector = select.value === 'PS4';
    if (!temConector) definirQuantidade(card, 'conectorCarga', 0);
    linha(card, 'conectorCarga').hidden = !temConector;

    atualizarEtiquetas(card);
  }

  function limparControle(card) {
    $('select', card).selectedIndex = 0;
    $$('[data-peca]', card).forEach((row) => definirQuantidade(card, row.dataset.peca, 0));
    atualizarModelo(card);
  }

  function adicionarControle() {
    const card = $('#controller-template').content.firstElementChild.cloneNode(true);

    $('select', card).addEventListener('change', () => {
      atualizarModelo(card);
      atualizarTotal();
    });

    $('.remove-controller', card).addEventListener('click', () => {
      if ($$('.controller-item').length > 1) card.remove();
      else limparControle(card);
      atualizarTotal();
    });

    $$('[data-peca]', card).forEach((row) => {
      const peca = row.dataset.peca;
      const checkbox = $('input[type="checkbox"]', row);
      const input = $('input[type="number"]', row);
      if (!input) {
        checkbox.addEventListener('change', atualizarTotal);
        return;
      }

      const mudar = (valor) => {
        definirAnalogicos(card, peca, valor);
        atualizarTotal();
      };
      checkbox.addEventListener('change', () => mudar(checkbox.checked ? 1 : 0));
      input.addEventListener('focus', () => input.select());
      input.addEventListener('input', () => mudar(parseInt(input.value, 10)));
      $$('.number-btn', row).forEach((button) => {
        const passo = button.dataset.action === 'increment' ? 1 : -1;
        button.addEventListener('click', () => mudar(quantidade(card, peca) + passo));
      });
    });

    atualizarModelo(card);
    $('#controllers-container').appendChild(card);
    atualizarTotal();
  }

  // ---------- WhatsApp ----------

  function montarMensagem() {
    const { controles, total } = calcularOrcamento();
    const linhas = ['*Orçamento para Conserto de Controle*', ''];

    controles.forEach((controle, i) => {
      linhas.push(`*${i + 1}. ${controle.nome}*`);
      controle.itens.forEach((item) => linhas.push(`• ${item.nome}: ${formatBRL(item.valor)}`));
      linhas.push('');
    });

    linhas.push(
      `*Total: ${formatBRL(total)}*`,
      '',
      '*Informações Adicionais:*',
      '• Orçamento válido por 7 dias',
      '• Pagamento à vista no ato da entrega',
      '• Garantia de 90 dias para peças e mão de obra'
    );
    return linhas.join('\n');
  }

  function enviarWhatsApp() {
    const url = `https://wa.me/5512992265665?text=${encodeURIComponent(montarMensagem())}`;
    window.open(url, '_blank');
    mostrarAviso('Abrindo WhatsApp...');
  }

  function mostrarAviso(texto) {
    const aviso = document.createElement('div');
    aviso.textContent = texto;
    aviso.style.cssText = `
      position: fixed;
      top: 100px;
      right: 20px;
      padding: 16px 24px;
      background: #25D366;
      color: #ffffff;
      border: 2px solid #17181C;
      box-shadow: 4px 4px 0 #17181C;
      font-family: 'Space Mono', monospace;
      font-weight: 700;
      z-index: 1000;
      animation: slideIn 0.3s ease;
    `;
    document.body.appendChild(aviso);
    setTimeout(() => {
      aviso.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => aviso.remove(), 300);
    }, 3000);
  }

  // ---------- Início ----------

  if (!$('#orcamentoForm')) return;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
      from { transform: translateX(0); opacity: 1; }
      to { transform: translateX(100%); opacity: 0; }
    }
    @keyframes cardIn {
      from { transform: translateY(-10px); opacity: 0; }
    }
    @keyframes pulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.05); }
    }
    .controller-item { animation: cardIn 0.3s ease; }
    .pulse-animation { animation: pulse 0.3s ease; }
  `;
  document.head.appendChild(style);

  $('#add-controller').addEventListener('click', adicionarControle);
  $('#enviarWhatsApp').addEventListener('click', enviarWhatsApp);
  adicionarControle();
})();
