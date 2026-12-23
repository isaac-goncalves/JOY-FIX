const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  // Anúncios, analytics e WhatsApp ficam bloqueados. Da internet só passa o Tailwind,
  // porque sem ele o layout do celular quebra.
  const liberados = ['127.0.0.1', 'cdn.tailwindcss.com'];
  await page.route((url) => !liberados.includes(url.hostname), (route) => route.abort());
  await page.addInitScript(() => {
    window.abertos = [];
    window.open = (url) => {
      window.abertos.push(url);
      return null;
    };
  });
  await page.goto('/');
});

const controles = (page) => page.locator('#controllers-container > .controller-item');
const controle = (page, n = 0) => controles(page).nth(n);
const escolher = (card, modelo) => card.locator('select').selectOption(modelo);
const peca = (escopo, nome) => escopo.locator('.part-row').filter({ hasText: nome });
const mais = (escopo, nome) => peca(escopo, nome).locator('[data-action="increment"]');
const total = (page) => page.locator('#total-orcamento');
const maoDeObra = (page) => page.locator('#labor-price');

async function colocar(card, nome, quantidade) {
  for (let i = 0; i < quantidade; i++) await mais(card, nome).click();
}

async function mensagem(page) {
  await page.locator('#enviarWhatsApp').click();
  const abertos = await page.evaluate(() => window.abertos);
  expect(abertos).toHaveLength(1);
  const url = new URL(abertos[0]);
  expect(url.origin + url.pathname).toBe('https://wa.me/5512992265665');
  return url.searchParams.get('text');
}

test.describe('dois analógicos magnéticos', () => {
  // O bug relatado: com PS5, o total ficava em R$ 70,00 enquanto o campo estava em foco.
  test('digitando, sem sair do campo', async ({ page }) => {
    await page.locator('#controllers-container > .controller-item select').selectOption('PS5');
    await peca(page, 'Magnético').locator('input[type="number"]').click();
    await page.keyboard.press('End');
    await page.keyboard.type('2');
    await expect(total(page)).toHaveText('R$ 180,00');
  });

  test('pelos botões', async ({ page }) => {
    await escolher(controle(page), 'PS5');
    await colocar(controle(page), 'Magnético', 2);
    await expect(total(page)).toHaveText('R$ 180,00');
    await expect(maoDeObra(page)).toHaveText('Inclusa');
  });

  test('pela caixinha', async ({ page }) => {
    const card = controle(page);
    const caixa = peca(card, 'Magnético').locator('input[type="checkbox"]');
    await escolher(card, 'PS5');
    await caixa.check();
    await expect(peca(card, 'Magnético').locator('input[type="number"]')).toHaveValue('1');
    await mais(card, 'Magnético').click();
    await expect(total(page)).toHaveText('R$ 180,00');
    await caixa.uncheck();
    await expect(total(page)).toHaveText('R$ 70,00');
  });
});

// Preços por modelo: [só mão de obra, original 1 e 2 lados, magnético 1 e 2 lados]
for (const [modelo, base, original1, original2, magnetico1, magnetico2] of [
  ['PS5', 70, 80, 110, 105, 180],
  ['PS5Edge', 70, 80, 160, 105, 200],
  ['PS4', 60, 80, 100, 95, 180],
  ['XboxOne', 60, 80, 100, 95, 180],
  ['XboxSeries', 60, 90, 100, 95, 180],
  ['Outro', 60, 80, 100, 95, 180],
]) {
  test(`preços do modelo ${modelo}: etiqueta e total iguais`, async ({ page }) => {
    const card = controle(page);
    await escolher(card, modelo);
    await expect(total(page)).toHaveText(`R$ ${base},00`);

    for (const [nome, um, dois] of [
      ['Analógico Original', original1, original2],
      ['Analógico Magnético', magnetico1, magnetico2],
    ]) {
      await expect(peca(card, nome).locator('.preco')).toHaveText(
        `1 lado R$ ${um},00 · 2 lados R$ ${dois},00`
      );
      await mais(card, nome).click();
      await expect(total(page)).toHaveText(`R$ ${um},00`);
      await mais(card, nome).click();
      await expect(total(page)).toHaveText(`R$ ${dois},00`);
      await peca(card, nome).locator('input[type="checkbox"]').uncheck();
    }
  });
}

test('um controle tem no máximo dois analógicos', async ({ page }) => {
  const card = controle(page);
  const original = peca(card, 'Original').locator('input[type="number"]');
  const magnetico = peca(card, 'Magnético').locator('input[type="number"]');

  await original.fill('9');
  await expect(original).toHaveValue('2');
  await mais(card, 'Magnético').click();
  await expect(original).toHaveValue('1');
  await expect(total(page)).toHaveText('R$ 115,00');
  await mais(card, 'Magnético').click();
  await expect(original).toHaveValue('0');
  await expect(magnetico).toHaveValue('2');
  await expect(total(page)).toHaveText('R$ 180,00');
});

test('botões e bateria somam sem repetir a mão de obra', async ({ page }) => {
  const card = controle(page);
  await escolher(card, 'PS4');
  await peca(card, 'Demais Botões').locator('input').check();
  await peca(card, 'Bateria').locator('input').check();
  await expect(total(page)).toHaveText('R$ 125,00');
  await expect(maoDeObra(page)).toHaveText('R$ 60,00');
  await colocar(card, 'Magnético', 2);
  await expect(total(page)).toHaveText('R$ 245,00');
  await expect(maoDeObra(page)).toHaveText('Inclusa');
});

test('conector de carga só aparece no PS4 e custa R$ 70', async ({ page }) => {
  const card = controle(page);
  const conector = peca(card, 'Conector de Carga');
  await expect(conector).toBeHidden();
  await escolher(card, 'PS4');
  await conector.locator('input').check();
  await expect(conector.locator('.preco')).toHaveText('R$ 70,00');
  await expect(total(page)).toHaveText('R$ 70,00');
  await escolher(card, 'XboxOne');
  await expect(conector).toBeHidden();
  await expect(total(page)).toHaveText('R$ 60,00');
});

for (const modelo of ['XboxOne', 'XboxSeries']) {
  test(`bateria desligada no ${modelo}`, async ({ page }) => {
    const card = controle(page);
    const bateria = peca(card, 'Bateria').locator('input');
    await escolher(card, 'PS4');
    await bateria.check();
    await expect(total(page)).toHaveText('R$ 100,00');
    await escolher(card, modelo);
    await expect(bateria).toBeDisabled();
    await expect(bateria).not.toBeChecked();
    await expect(total(page)).toHaveText('R$ 60,00');
    await escolher(card, 'PS5');
    await expect(bateria).toBeEnabled();
  });
}

test('adicionar e remover controles refaz a conta', async ({ page }) => {
  // Espera o render-products.js, que antes carregava a calculadora em dobro.
  await page.waitForLoadState('networkidle');
  await escolher(controle(page), 'PS5');
  await colocar(controle(page), 'Magnético', 2);

  await page.locator('#add-controller').click();
  await expect(controles(page)).toHaveCount(2);
  await expect(total(page)).toHaveText('R$ 180,00'); // em branco não cobra

  await escolher(controle(page, 1), 'XboxSeries');
  await colocar(controle(page, 1), 'Original', 1);
  await expect(total(page)).toHaveText('R$ 270,00');

  await controle(page, 0).locator('.remove-controller').click();
  await expect(controles(page)).toHaveCount(1);
  await expect(total(page)).toHaveText('R$ 90,00');

  // O último não some: volta ao estado inicial.
  await controle(page).locator('.remove-controller').click();
  await expect(controles(page)).toHaveCount(1);
  await expect(controle(page).locator('select')).toHaveValue('');
  await expect(total(page)).toHaveText('R$ 60,00');
});

test('mensagem do WhatsApp bate com a tela', async ({ page }) => {
  await page.waitForLoadState('networkidle');
  await escolher(controle(page), 'PS5');
  await colocar(controle(page), 'Magnético', 2);
  await page.locator('#add-controller').click();
  await escolher(controle(page, 1), 'PS4');
  await peca(controle(page, 1), 'Demais Botões').locator('input').check();
  await expect(total(page)).toHaveText('R$ 265,00');

  expect(await mensagem(page)).toBe(
    [
      '*Orçamento para Conserto de Controle*',
      '',
      '*1. PlayStation 5*',
      '• Analógico Magnético (2 lados): R$ 180,00',
      '',
      '*2. PlayStation 4*',
      '• Mão de Obra: R$ 60,00',
      '• Demais Botões: R$ 25,00',
      '',
      '*Total: R$ 265,00*',
      '',
      '*Informações Adicionais:*',
      '• Orçamento válido por 7 dias',
      '• Pagamento à vista no ato da entrega',
      '• Garantia de 90 dias para peças e mão de obra',
    ].join('\n')
  );
});

test('orcamento.html leva para a calculadora única', async ({ page }) => {
  await page.goto('/orcamento.html?gclid=teste');
  await expect(page).toHaveURL('/index.html?gclid=teste#orcamento');
  await expect(total(page)).toHaveText('R$ 60,00');
});
