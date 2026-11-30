# 🛍️ Loja Tetê – Catálogo Premium & Pedidos via WhatsApp (v2 Profissional)

Catálogo completo de camisas esportivas (1.888+ itens) com sincronização automática com o Yupoo, conversão automática de dólar (`/api/rate`), Guia de Tamanhos, Favoritos, Filtros por Liga/Seleção, Links diretos por produto (`?produto=ID`), número de pedido (`#LT-XXXX`), botão Copiar Pedido, FAQ, suporte multilíngue (**PT / EN / 中文**) e envio direto formatado para o **WhatsApp**.

---

## 🔐 Modo Administrador (`?admin=1`)

Para evitar que clientes alterem o número de WhatsApp, cotação ou preço base, o botão **Configurações** fica oculto por padrão.
- Para abrir o painel de configurações, acesse: `https://sua-loja.vercel.app/?admin=1`
- Para sair do modo admin: `https://sua-loja.vercel.app/?admin=0`

---

## 💱 Cotação Automática do Dólar (`/api/rate`)

A função serverless `api/rate.js` busca automaticamente a cotação USD→BRL (AwesomeAPI com fallback para Frankfurter), aplica o spread padrão de `R$ 0,25` e mantém cache CDN de 6 horas.
- Para ajustar a margem na Vercel, defina a variável de ambiente `RATE_SPREAD` (ex: `0.30`).

---

## 🤖 Atualização Automática do Catálogo (GitHub Actions)

O workflow `.github/workflows/sync-yupoo.yml` executa `scripts/sync_yupoo.py` toda segunda-feira às 06:00 UTC (ou manualmente na aba **Actions** do GitHub) para sincronizar novos álbuns do Yupoo no `products.json`.

---

## 📊 Métricas (Vercel Web Analytics)

O script `/_vercel/insights/script.js` e eventos de conversão (`add_to_cart`, `checkout_whatsapp`, `checkout_copy`, `share_product`, `search`) já estão integrados. Basta ativar **Web Analytics** no painel da Vercel (gratuito).

---

## 🚀 Deploy & Testes Locais

```bash
npm start   # servidor local em http://localhost:8080
npm test    # suite E2E Playwright
```
