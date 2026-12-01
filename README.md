# 🛍️ Loja Tetê – E-commerce Profissional + Painel Admin (`/admin`)

Loja completa de camisas esportivas (1.888+ modelos) otimizada para o plano gratuito da Vercel, com WhatsApp oficial do Tetê (`(18) 99714-4718`), **Painel Administrativo dedicado com Usuário e Senha (`/admin`)**, galeria de fotos do álbum, cupons de desconto, vitrine de destaques, PWA instalável e registro automático de pedidos.

---

## 🔐 Painel Administrativo (`/admin`) com Usuário e Senha

Acesse `https://sua-loja.vercel.app/admin` (ou clique **5 vezes rápidas** no logo da loja no rodapé).

### Configurar seu Usuário e Senha na Vercel (Obrigatório para Produção)
No painel da Vercel (**Settings → Environment Variables**), adicione:

| Variável | Exemplo | Obrigatória? |
| :--- | :--- | :--- |
| `ADMIN_USER` | `tete` (padrão: `admin`) | Recomendada |
| `ADMIN_PASSWORD` | `SuaSenhaForte#2026` | **Sim** (ativa o login em `/admin`) |
| `ADMIN_SESSION_SECRET` | string aleatória longa | Opcional |
| `UPSTASH_REDIS_REST_URL` | URL do Upstash Redis (Free) | Opcional (publicar sem `git push` + salvar pedidos) |
| `UPSTASH_REDIS_REST_TOKEN` | Token do Upstash Redis | Opcional |
| `ORDERS_WEBHOOK_URL` | Webhook Google Sheets / Make | Opcional |

> **Ambiente local (`npm start`):** se `ADMIN_USER`/`ADMIN_PASSWORD` não estiverem definidos no terminal, o servidor local usa `admin` / `tete2026` apenas para testes locais.

### O que tem no Painel (`/admin`)
- **Visão Geral:** KPIs (cotação aplicada, produtos ativos, pedidos registrados, volume estimado em R$/USD) + últimos pedidos.
- **Geral & Dólar:** nome da loja, WhatsApp, faixa de promoção no topo, dólar automático (`/api/rate`), spread/margem em R$, cotação manual e botão *Consultar Dólar Agora*.
- **Preços & Frete:** todos os 13 tipos em USD com prévia automática em R$ ao lado, adicionais (`Nome+Nº`, `Patch`, `Patrocinador`), tamanhos especiais (`3XL`/`4XL`) e frete regressivo.
- **Cupons & Lucro:** gestão de cupons (`TETE5`, `PRIMEIRA10`, etc.) + Simulador de Margem/Lucro em R$.
- **Vitrine & Catálogo:** busca nas 1.888 camisas para ⭐ Destacar ou 👁️ Ocultar direto pelo painel.
- **Pedidos:** tabela filtrável com histórico de `#LT-XXXX` e exportação **CSV**.
- **Publicar & Sistema:** Publicar na Nuvem em 1 clique, Baixar `store-config.json` ou Salvar Prévia Local.

---

## 🚀 Rodar Localmente & Deploy

```bash
npm start   # Loja: http://localhost:8080 | Painel: http://localhost:8080/admin
npm test    # Playwright E2E
```
