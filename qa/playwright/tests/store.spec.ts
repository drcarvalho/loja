import { test, expect } from '@playwright/test';

test.describe('Loja Tetê E2E (Profissional v2)', () => {
  test('visitante comum não vê Configurações, usa Guia de Tamanhos, Favoritos, Ligas e Carrinho', async ({ page }) => {
    await page.goto('/');

    // Configurações ocultas para visitante comum
    await expect(page.locator('#open-settings-btn')).toBeHidden();

    // Aguarda os cards do catálogo carregarem
    const firstCard = page.locator('.product-card').first();
    await expect(firstCard).toBeVisible();

    // Abre Guia de Tamanhos e alterna abas
    await page.click('#open-size-guide-btn');
    await expect(page.locator('#modal-size-guide')).toHaveClass(/active/);
    await page.click('.size-tab[data-size-tab="player"]');
    await expect(page.locator('#size-panel-player')).toHaveClass(/active/);
    await page.keyboard.press('Escape');

    // Favorita o primeiro item e filtra por Favoritos
    await page.locator('.btn-favorite').first().click();
    await expect(page.locator('#fav-count-badge')).toHaveText('1');
    await page.click('#chip-favorites');
    await expect(page.locator('.product-card')).toHaveCount(1);

    // Volta para Todos e testa filtro de Liga
    await page.click('.chip[data-filter="all"]');
    await page.click('.league-chip[data-league="espanha"]');
    await expect(page.locator('.product-card').first()).toBeVisible();

    // Adiciona ao carrinho e ajusta quantidade
    await page.locator('.btn-add-to-cart').first().click();
    await expect(page.locator('#cart-badge')).toHaveText('1');
    await page.locator('.btn-cart-plus').first().click();
    await expect(page.locator('#cart-badge')).toHaveText('2');
    await expect(page.locator('#btn-copy-order')).toBeEnabled();
  });

  test('modo admin (?admin=1) libera Configurações e Deep Link (?produto=1) funciona', async ({ page }) => {
    await page.goto('/?admin=1&produto=1');

    await expect(page.locator('#open-settings-btn')).toBeVisible();
    await expect(page.locator('#deeplink-banner')).toBeVisible();
    await expect(page.locator('.product-card')).toHaveCount(1);

    await page.click('#open-settings-btn');
    await expect(page.locator('#modal-settings')).toHaveClass(/active/);
    await page.uncheck('#store-auto-rate-checkbox');
    await page.fill('#store-exchange-rate-input', '6.00');
    await page.click('#form-settings button[type="submit"]');
    await expect(page.locator('#header-rate-display')).toHaveText('6,00');
  });
});
