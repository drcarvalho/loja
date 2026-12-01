# 🛍️ Loja Tetê – Catálogo Premium & Painel Admin (v3)

Catálogo completo de camisas esportivas (1.888+ itens) com WhatsApp oficial do Tetê (`(18) 99714-4718` / `5518997144718`), **Painel Admin completo** (`/?admin=1`), configuração global via `store-config.json`, cotação automática do dólar (`/api/rate`), Guia de Tamanhos, Favoritos, Ligas, Deep Links (`?produto=ID`), Copiar Pedido, FAQ e sincronização semanal automática com o Yupoo.

---

## 🔐 Como usar o Painel Admin

- **Acessar:** abra `https://sua-loja.vercel.app/?admin=1` (ou clique **5 vezes rápidas** no ícone de camisa no rodapé).
- **O que dá para editar no Painel Admin:**
  1. **Geral & Dólar:** WhatsApp da loja, nome da loja, cotação automática (`/api/rate`), margem/spread sobre o dólar comercial, cotação manual, botão **Buscar Dólar Agora** e **Faixa de Aviso/Promoção no Topo**.
  2. **Preços & Frete (USD):** preço base de todos os 13 tipos (`Fan`, `Player`, `Retrô`, `Kids`, `Manga Longa`, `Treino`, `NBA`, etc.), adicionais (`Nome+Nº`, `Patch`, `Patrocinador`), tamanhos especiais (`3XL`, `4XL`) e faixas de frete regressivo + mínimo para Frete Grátis.
  3. **Publicar para todos os clientes:**
     - **Salvar Alterações** aplica a prévia imediatamente no seu navegador.
     - Para publicar para **todos os clientes**, clique em **Baixar `store-config.json`**, substitua o arquivo na pasta da loja e faça `git push`.
- **Atalho só para dólar na Vercel (sem mexer em código):**
  - Em **Vercel → Settings → Environment Variables**, você pode definir:
    - `FIXED_RATE` (ex: `6.10`) para travar um valor fixo do dólar, **ou**
    - `RATE_SPREAD` (ex: `0.30`) para ajustar a margem sobre o dólar comercial automático.

---

## 🚀 Deploy & Testes Locais

```bash
npm start   # servidor local em http://localhost:8080
npm test    # suite E2E Playwright
```
