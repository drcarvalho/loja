# 🛍️ Loja Tetê – E-commerce Profissional (v4)

Loja completa de camisas esportivas (1.888+ modelos) otimizada para o plano gratuito da Vercel, com WhatsApp oficial do Tetê (`(18) 99714-4718`), galeria completa de fotos no próprio site, sistema de cupons, vitrine de destaques, PWA instalável, SEO, modais institucionais e Painel Admin com publicação na nuvem em 1 clique.

---

## ✨ Recursos da v4

1. **Conversão & UX:**
   - **Galeria do Álbum na Loja (`/api/yupoo-album`):** abre todas as fotos do produto em carrossel com miniaturas e setas sem tirar o cliente do site.
   - **Cupons de Desconto:** campo de cupom no carrinho (`TETE5`, `PRIMEIRA10` ou personalizados no Admin).
   - **Vitrine de Destaques 2026/27:** carrossel horizontal no topo com modelos selecionados.
   - **Busca Inteligente:** autocomplete ao digitar + termos populares em 1 clique.
   - **Prova Social + FAQ + Atendimento Rápido:** avaliações verificadas, 5 perguntas frequentes e botão flutuante do WhatsApp.
2. **Gestão & Painel Admin (`/?admin=1` ou 5 cliques no logo do rodapé):**
   - **Publicação na Nuvem em 1 clique (`/api/config`):** salve dólar, preços, cupons, promo banner e vitrine direto pelo celular sem `git push` (via Upstash Redis Free + `ADMIN_PASSWORD`).
   - **Registro Automático de Pedidos (`/api/orders`):** salva todos os pedidos `#LT-XXXX` com histórico no Admin, exportação em CSV e webhook opcional para Google Sheets (`ORDERS_WEBHOOK_URL`).
   - **Simulador de Margem/Lucro:** calcula lucro por peça e por pedido em R$ automaticamente.
   - **Controle de Vitrine nos Cards:** no Modo Admin, clique em ⭐ (Destacar) ou 👁️ (Ocultar) direto em qualquer produto.
3. **Performance, PWA, Marca & SEO:**
   - **Logo própria em SVG (`logo.svg`)**, ícones PWA (`icon-192.png`, `icon-512.png`), `manifest.json` e Service Worker (`sw.js`).
   - **Skeleton Loading** + `fetchpriority="high"` nas primeiras imagens.
   - **SEO:** `robots.txt`, `sitemap.xml`, `og-image.png` e JSON-LD `Store`.
   - **Institucional:** Rastreio de Pedidos (Correios/17Track), Política de Trocas e Privacidade (LGPD).

---

## ☁️ Variáveis de Ambiente Opcionais na Vercel (100% Gratuitas)

| Variável | Para que serve |
| :--- | :--- |
| `ADMIN_PASSWORD` | Senha exigida para publicar alterações na nuvem e ler pedidos no Admin |
| `UPSTASH_REDIS_REST_URL` | URL REST do banco Upstash Redis (Free Tier) para salvar config e pedidos |
| `UPSTASH_REDIS_REST_TOKEN` | Token REST do Upstash Redis |
| `ORDERS_WEBHOOK_URL` | (Opcional) URL de webhook (Google Apps Script / Make) para gravar pedidos no Google Sheets |
| `FIXED_RATE` / `RATE_SPREAD` | (Opcional) Fixar dólar ou ajustar margem no `/api/rate` |

---

## 🚀 Rodar Localmente & Deploy

```bash
npm start   # http://localhost:8080 e http://localhost:8080/?admin=1
npm test    # Playwright E2E
```
