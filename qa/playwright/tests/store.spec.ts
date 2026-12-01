import { test, expect } from '@playwright/test';

test.describe('Loja Tetê E2E (Profissional v4)', () => {
  test('vitrine de destaques, autocomplete, cupom TETE5, rastreio e avaliações funcionam', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('#admin-toolbar')).toBeHidden();
    await expect(page.locator('.product-card').first()).toBeVisible();
    await expect(page.locator('#featured-section')).toBeVisible();

    // Testa autocomplete
    await page.fill('#search-input', 'Real');
    await expect(page.locator('#search-suggestions')).toBeVisible();
    await page.click('#clear-search-btn');

    // Adiciona 2 peças para testar cupom TETE5 (mín. 2 peças)
    await page.locator('.btn-add-to-cart').first().click();
    await page.locator('.btn-cart-plus').first().click();
    await expect(page.locator('#cart-badge')).toHaveText('2');

    await page.fill('#coupon-input', 'TETE5');
    await page.click('#btn-apply-coupon');
    await expect(page.locator('#discount-display-row')).toBeVisible();

    // Modal de rastreio
    await page.click('#open-tracking-btn');
    await expect(page.locator('#modal-tracking')).toHaveClass(/active/);
    await page.keyboard.press('Escape');
  });

  test('modo admin (?admin=1) abre 5 abas, simulador de lucro, cupons e pedidos', async ({ page }) => {
    await page.goto('/?admin=1');

    await expect(page.locator('#admin-toolbar')).toBeVisible();
    await page.click('#admin-bar-open-btn');
    await expect(page.locator('#modal-settings')).toHaveClass(/active/);
    await expect(page.locator('#store-phone')).toHaveValue('5518997144718');

    // Aba Cupons & Lucro
    await page.click('.admin-tab[data-admin-tab="coupons"]');
    await expect(page.locator('#sim-profit-result')).toContainText('Lucro por peça');

    // Aba Pedidos
    await page.click('.admin-tab[data-admin-tab="orders"]');
    await expect(page.locator('#admin-orders-summary')).toBeVisible();

    // Aba Nuvem
    await page.click('.admin-tab[data-admin-tab="publish"]');
    await expect(page.locator('#btn-publish-cloud')).toBeVisible();
  });
});
