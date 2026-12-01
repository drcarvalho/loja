import { test, expect } from '@playwright/test';

test.describe('Loja Tetê E2E (Clean Editorial v7 + /admin)', () => {
  test('desktop: busca com lupa, card clean abre Quick View, adiciona ao carrinho e aplica cupom TETE5', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.product-card').first()).toBeVisible();
    await expect(page.locator('#featured-section')).toBeVisible();

    // Busca com lupa
    await page.fill('#search-input', 'Real');
    await expect(page.locator('#search-suggestions')).toBeVisible();
    await page.click('#clear-search-btn');

    // Abre Quick View do primeiro card clean e adiciona 2 peças
    await page.locator('.btn-open-product-sheet').first().click();
    await expect(page.locator('#modal-product-sheet')).toHaveClass(/active/);
    await page.click('#sheet-qty-plus');
    await page.click('#sheet-add-to-cart-btn');
    await expect(page.locator('#cart-badge')).toHaveText('2');

    // Abre o drawer do carrinho e aplica cupom TETE5
    await page.click('#cart-floating-btn');
    await expect(page.locator('#cart-sidebar')).toHaveClass(/open/);
    await page.fill('#coupon-input', 'TETE5');
    await page.click('#btn-apply-coupon');
    await expect(page.locator('#discount-display-row')).toBeVisible();
  });

  test('mobile (390x844): card clean abre Bottom Sheet e adiciona ao carrinho', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.locator('.product-card').first()).toBeVisible();
    await page.locator('.btn-open-product-sheet').first().click();
    await expect(page.locator('#modal-product-sheet')).toHaveClass(/active/);
    await page.locator('.size-pill-btn').nth(2).click();
    await page.click('#sheet-add-to-cart-btn');
    await expect(page.locator('#mobile-badge')).toHaveText('1');
  });

  test('painel /admin exige usuário e senha e libera dashboard após login', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.locator('#login-view')).toBeVisible();

    await page.fill('#login-username', 'admin');
    await page.fill('#login-password', 'tete2026');
    await page.click('#login-submit-btn');

    await expect(page.locator('#dashboard-view')).toBeVisible();
    await page.click('.nav-item[data-section="general"]');
    await expect(page.locator('#cfg-phone')).toHaveValue('5518997144718');
  });
});
