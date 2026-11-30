# 🛍️ Loja Tetê – Catálogo Premium & Pedidos via WhatsApp

Catálogo completo de camisas e kits esportivos com base em `products.json` (1.888 itens), sincronização automática com o Yupoo (`wanfing.x.yupoo.com/categories/3852491`), seleção de **Versão/Tipo, Tamanho, Quantidade e Adicionais**, ordenação, zoom de imagem (lightbox), cálculo automático de frete regressivo (grátis a partir de 5 peças), conversão USD → BRL configurável, suporte multilíngue (**PT / EN / 中文**) e envio direto formatado para o **WhatsApp**.

---

## 🚀 Publicação na Vercel

### Opção 1: Via GitHub (Automática)
```bash
git add -A
git commit -m "chore: improve security, UX, i18n, cart controls and performance"
git push origin main
```

### Opção 2: Via Vercel CLI
```bash
npx vercel --prod
```

---

## 🧪 Rodando Localmente e Executando Testes E2E

```bash
# Subir servidor local (porta 8080)
npm start

# Rodar suite Playwright E2E (Chromium + Firefox)
npm test
```

---

## ⚙️ Principais Melhorias Aplicadas

- **Segurança (`api/proxy-img.js`, `api/yupoo.js`, `server.py`, `vercel.json`)**: validação de métodos HTTP (`405`), validação de MIME `image/*` bloqueando SVG (`415`), limite de 10 MB por imagem (`413`), remoção de vazamento de erros internos em respostas `502`, sanitização de tags HTML nos títulos do Yupoo, remoção do arquivo residual `api/index.html` e headers de cache/segurança.
- **Carrinho & UX (`app.js`, `style.css`, `index.html`, `i18n.js`)**: botões `-`/`+` dentro do carrinho, atualização dinâmica de idioma e preço Fan no carrinho, busca sem sensibilidade a acentos, ordenação por relevância/preço/nome, zoom de foto (lightbox), persistência de nome/endereço do cliente no `localStorage` e correção do timer do toast.
- **Performance & SEO**: `products.json` minificado (~21% menor), favicon SVG inline, meta tags Open Graph para preview no WhatsApp, WAI-ARIA corrigido e suite E2E Playwright em `qa/playwright/tests/store.spec.ts`.
