import { test, expect } from '@playwright/test';

test.describe('Loja Tetê E2E (Profissional v3)', () => {
  test('visitante comum não vê barra nem painel admin e usa recursos principais', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('#admin-toolbar')).toBeHidden();
    await expect(page.locator('#open-settings-btn')).toBeHidden();
    await expect(page.locator('.product-card').first()).toBeVisible();

    // Guia de Tamanhos
    await page.click('#open-size-guide-btn');
    await expect(page.locator('#modal-size-guide')).toHaveClass(/active/);
    await page.keyboard.press('Escape');

    // Favoritos + Carrinho
    await page.locator('.btn-favorite').first().click();
    await expect(page.locator('#fav-count-badge')).toHaveText('1');
    await page.locator('.btn-add-to-cart').first().click();
    await expect(page.locator('#cart-badge')).toHaveText('1');
  });

  test('modo admin (?admin=1) exibe barra admin, permite editar dólar, preços, faixa promo e WhatsApp do Tetê', async ({ page }) => {
    await page.goto('/?admin=1');

    await expect(page.locator('#admin-toolbar')).toBeVisible();
    await page.click('#admin-bar-open-btn');
    await expect(page.locator('#modal-settings')).toHaveClass(/active/);

    // Verifica WhatsApp padrão do Tetê
    await expect(page.locator('#store-phone')).toHaveValue('5518997144718');

    // Edita dólar manual e faixa de promoção
    await page.uncheck('#store-auto-rate-checkbox');
    await page.fill('#store-exchange-rate-input', '6.15');
    await page.fill('#store-promo-banner-input', 'Promoção Teste Admin');

    // Vai para aba Preços & Frete e ajusta preço Fan
    await page.click('.admin-tab[data-admin-tab="prices"]');
    await page.fill('#price-fan', '9.00');

    await page.click('#form-settings button[type="submit"]');
    await expect(page.locator('#header-rate-display')).toHaveText('6,15');
    await expect(page.locator('#promo-top-banner')).toBeVisible();
    await expect(page.locator('#promo-top-banner-text')).toHaveText('Promoção Teste Admin');
  });
});
