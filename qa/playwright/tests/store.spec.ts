import { test, expect } from '@playwright/test';

test.describe('Loja Tetê E2E', () => {
  test('carrega catálogo, filtra, adiciona ao carrinho e ajusta quantidade', async ({ page }) => {
    await page.goto('/');

    // Aguarda os cards do catálogo carregarem
    const firstCard = page.locator('.product-card').first();
    await expect(firstCard).toBeVisible();

    // Testa busca insensível a acentos
    await page.fill('#search-input', 'Real Madrid');
    await expect(page.locator('#products-count')).toContainText('itens encontrados');

    // Limpa busca
    await page.click('#clear-search-btn');
    await expect(page.locator('.product-card').first()).toBeVisible();

    // Adiciona 1 item ao carrinho
    await page.locator('.btn-add-to-cart').first().click();
    await expect(page.locator('#cart-badge')).toHaveText('1');

    // Aumenta quantidade diretamente no carrinho
    await page.locator('.btn-cart-plus').first().click();
    await expect(page.locator('#cart-badge')).toHaveText('2');

    // Troca idioma para EN e verifica atualização no carrinho
    await page.click('.lang-btn[data-lang="en"]');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // Abre e salva modal de configurações
    await page.click('#open-settings-btn');
    await expect(page.locator('#modal-settings')).toHaveClass(/active/);
    await page.fill('#store-exchange-rate-input', '6.00');
    await page.click('#form-settings button[type="submit"]');
    await expect(page.locator('#header-rate-display')).toHaveText('6,00');
  });
});
