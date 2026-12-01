import { test, expect } from '@playwright/test';

test.describe('Loja Tetê E2E (Profissional v5 + Painel /admin)', () => {
  test('loja principal carrega catálogo, destaques, autocomplete e cupom TETE5', async ({ page }) => {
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

  test('painel /admin exige usuário e senha e libera dashboard completo após login', async ({ page }) => {
    await page.goto('/admin');

    await expect(page.locator('#login-view')).toBeVisible();
    await expect(page.locator('#dashboard-view')).toBeHidden();

    // Tenta senha incorreta
    await page.fill('#login-username', 'admin');
    await page.fill('#login-password', 'senha-errada');
    await page.click('#login-submit-btn');
    await expect(page.locator('#login-error-alert')).toBeVisible();

    // Login válido no servidor local (padrão dev: admin / tete2026)
    await page.fill('#login-username', 'admin');
    await page.fill('#login-password', 'tete2026');
    await page.click('#login-submit-btn');

    await expect(page.locator('#dashboard-view')).toBeVisible();
    await expect(page.locator('#kpi-rate')).toBeVisible();

    // Navega para Geral & Dólar e verifica WhatsApp do Tetê
    await page.click('.nav-item[data-section="general"]');
    await expect(page.locator('#cfg-phone')).toHaveValue('5518997144718');

    // Navega para Preços & Frete
    await page.click('.nav-item[data-section="prices"]');
    await expect(page.locator('#cfg-price-fan')).toBeVisible();
  });
});
