import { test, expect } from '@playwright/test';

test.describe('Loja Tetê E2E (Profissional v6 — Desktop + Mobile + /admin)', () => {
  test('desktop: catálogo, destaques, cupom TETE5', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#admin-toolbar')).toBeHidden();
    await expect(page.locator('.product-card').first()).toBeVisible();
    await expect(page.locator('#featured-section')).toBeVisible();

    await page.locator('.btn-add-to-cart').first().click();
    await page.locator('.btn-cart-plus').first().click();
    await page.fill('#coupon-input', 'TETE5');
    await page.click('#btn-apply-coupon');
    await expect(page.locator('#discount-display-row')).toBeVisible();
  });

  test('mobile (390x844): card limpo abre Bottom Sheet com seleção de tamanho e adiciona ao carrinho', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.locator('.product-card').first()).toBeVisible();
    await expect(page.locator('.btn-open-product-sheet').first()).toBeVisible();

    // Abre Bottom Sheet do primeiro produto
    await page.locator('.btn-open-product-sheet').first().click();
    await expect(page.locator('#modal-product-sheet')).toHaveClass(/active/);

    // Seleciona tamanho G (L) e adiciona ao carrinho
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
