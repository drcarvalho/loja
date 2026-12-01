// ============================================================================
// Loja Tetê — Painel Administrativo Dedicado (/admin)
// ============================================================================

const SESSION_TOKEN_KEY = 'loja_tete_admin_token';
const SESSION_USER_KEY = 'loja_tete_admin_user';

const PRICE_LABELS = {
  fan: 'Fan (Torcedor)',
  player: 'Player (Jogador)',
  retro: 'Retrô',
  kids: 'Conjunto Kids',
  kids_retro: 'Kids Retrô',
  fan_long_sleeve: 'Fan Manga Longa',
  long_sleeve: 'Manga Longa',
  retro_long_sleeve: 'Retrô Manga Longa',
  shorts: 'Shorts',
  training_kit: 'Kit Treino',
  tracksuit_zip: 'Agasalho Zíper',
  tracksuit_full_zip: 'Agasalho Full Zip',
  nba: 'NBA'
};

const SECTION_TITLES = {
  overview: 'Visão Geral',
  general: 'Geral & Dólar',
  prices: 'Preços & Frete',
  coupons: 'Cupons & Lucro',
  catalog: 'Vitrine & Catálogo',
  reviews: 'Avaliações & Prova Social',
  orders: 'Pedidos',
  publish: 'Publicar & Sistema'
};

let authToken = sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
let authUser = sessionStorage.getItem(SESSION_USER_KEY) || 'admin';
let storeConfig = null;
let serverConfig = null;
let cloudState = { cloudEnabled: false, source: 'static' };
let allProducts = [];
let allOrders = [];
let toastTimer = null;

// DOM — Login
const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const loginForm = document.getElementById('login-form');
const loginUsername = document.getElementById('login-username');
const loginPassword = document.getElementById('login-password');
const togglePasswordBtn = document.getElementById('toggle-password-btn');
const loginSetupAlert = document.getElementById('login-setup-alert');
const loginErrorAlert = document.getElementById('login-error-alert');
const loginSubmitBtn = document.getElementById('login-submit-btn');

// DOM — Shell
const sidebar = document.getElementById('admin-sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const openSidebarBtn = document.getElementById('open-sidebar-btn');
const closeSidebarBtn = document.getElementById('close-sidebar-btn');
const sectionHeading = document.getElementById('section-heading');
const cloudStatusBadge = document.getElementById('cloud-status-badge');
const loggedUserLabel = document.getElementById('logged-user-label');
const logoutBtn = document.getElementById('logout-btn');
const toastEl = document.getElementById('admin-toast');

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function normalizeText(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function fmtBRL(val) {
  return `R$ ${Number(val || 0).toFixed(2).replace('.', ',')}`;
}

function showToast(msg) {
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3500);
}

// === Autenticação ===
async function checkSession() {
  try {
    const res = await fetch('/api/auth', {
      headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {}
    });
    const data = await res.json();

    if (data.configured === false) {
      if (loginSetupAlert) loginSetupAlert.hidden = false;
      showLogin();
      return;
    }

    if (data.authenticated) {
      authUser = data.user || authUser;
      sessionStorage.setItem(SESSION_USER_KEY, authUser);
      await enterDashboard();
    } else {
      clearSession();
      showLogin();
    }
  } catch {
    showLogin();
  }
}

function clearSession() {
  authToken = '';
  sessionStorage.removeItem(SESSION_TOKEN_KEY);
  sessionStorage.removeItem(SESSION_USER_KEY);
}

function showLogin() {
  if (loginView) loginView.hidden = false;
  if (dashboardView) dashboardView.hidden = true;
}

async function handleLogin(e) {
  e.preventDefault();
  if (loginErrorAlert) loginErrorAlert.hidden = true;

  const username = loginUsername.value.trim();
  const password = loginPassword.value;
  if (!username || !password) return;

  loginSubmitBtn.disabled = true;
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) {
      if (loginErrorAlert) {
        loginErrorAlert.textContent = data?.error || 'Falha no login.';
        loginErrorAlert.hidden = false;
      }
      return;
    }

    authToken = data.token;
    authUser = data.user || username;
    sessionStorage.setItem(SESSION_TOKEN_KEY, authToken);
    sessionStorage.setItem(SESSION_USER_KEY, authUser);
    loginPassword.value = '';
    await enterDashboard();
    showToast(`Bem-vindo, ${authUser}!`);
  } catch {
    if (loginErrorAlert) {
      loginErrorAlert.textContent = 'Erro de conexão com o servidor.';
      loginErrorAlert.hidden = false;
    }
  } finally {
    loginSubmitBtn.disabled = false;
  }
}

async function enterDashboard() {
  if (loginView) loginView.hidden = true;
  if (dashboardView) dashboardView.hidden = false;
  if (loggedUserLabel) loggedUserLabel.textContent = authUser;

  await loadConfig();
  populateAllFields();
  loadLiveRate(false);
  loadOrders();
  loadCatalog();
}

// === Carregar Dados ===
async function loadConfig() {
  try {
    const res = await fetch('/api/config', { cache: 'no-cache' });
    if (res.ok) {
      const data = await res.json();
      cloudState = { cloudEnabled: Boolean(data.cloudEnabled), source: data.source || 'static' };
      serverConfig = data.config;
    }
  } catch {
    // fallback
  }

  if (!serverConfig) {
    try {
      const res = await fetch('/store-config.json', { cache: 'no-cache' });
      if (res.ok) serverConfig = await res.json();
    } catch {
      serverConfig = {};
    }
  }

  storeConfig = JSON.parse(JSON.stringify(serverConfig || {}));
  // Se houver prévia local salva no navegador, carrega por cima
  try {
    const localRaw = localStorage.getItem('loja_tete_admin_override');
    if (localRaw) {
      storeConfig = { ...storeConfig, ...JSON.parse(localRaw) };
    }
  } catch {
    // ignore
  }

  updateCloudBadge();
}

function updateCloudBadge() {
  if (!cloudStatusBadge) return;
  if (cloudState.cloudEnabled) {
    cloudStatusBadge.textContent = cloudState.source === 'cloud' ? 'Nuvem Ativa (Upstash)' : 'Nuvem Pronta';
    cloudStatusBadge.classList.add('online');
  } else {
    cloudStatusBadge.textContent = 'Modo Arquivo (store-config.json)';
    cloudStatusBadge.classList.remove('online');
  }
}

async function loadLiveRate(showMsg = false) {
  const spread = parseFloat(document.getElementById('cfg-spread')?.value ?? storeConfig.rateSpread ?? 0.25) || 0;
  try {
    const res = await fetch(`/api/rate?spread=${encodeURIComponent(spread.toFixed(2))}`);
    if (!res.ok) return;
    const data = await res.json();
    const statusEl = document.getElementById('rate-live-status');
    if (statusEl && data.rate) {
      statusEl.textContent = `Dólar comercial (${data.source}): ${fmtBRL(data.baseRate)} + spread ${fmtBRL(data.spread)} = ${fmtBRL(data.rate)}`;
    }
    if (storeConfig.autoRate && data.rate) {
      storeConfig.exchangeRate = Number(data.rate);
      const rateInput = document.getElementById('cfg-rate');
      if (rateInput) rateInput.value = Number(data.rate).toFixed(2);
      updatePriceBrlPreviews();
      updateProfitSimulator();
      updateKpis();
    }
    if (showMsg && data.rate) {
      showToast(`Dólar atualizado: 1 USD = ${fmtBRL(data.rate)}`);
    }
  } catch {
    if (showMsg) showToast('Não foi possível consultar o dólar agora.');
  }
}

async function loadCatalog() {
  try {
    const res = await fetch('/products.json');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        allProducts = data;
        updateKpis();
        renderCatalogManager();
      }
    }
  } catch {
    // ignore
  }
}

async function loadOrders() {
  let localList = [];
  try {
    const raw = localStorage.getItem('loja_tete_orders_history');
    if (raw) localList = JSON.parse(raw) || [];
  } catch {
    localList = [];
  }

  try {
    const res = await fetch('/api/orders', {
      headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {}
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.orders) && data.orders.length > 0) {
        allOrders = data.orders;
      } else {
        allOrders = localList;
      }
    } else {
      allOrders = localList;
    }
  } catch {
    allOrders = localList;
  }

  updateKpis();
  renderOrdersTable();
}

// === Preenchimento e Leitura dos Formulários ===
function populateAllFields() {
  if (!storeConfig) return;
  document.getElementById('cfg-name').value = storeConfig.name || 'Loja Tetê';
  document.getElementById('cfg-phone').value = storeConfig.phone || '5518997144718';
  document.getElementById('cfg-promo').value = storeConfig.promoBanner || '';
  document.getElementById('cfg-auto-rate').checked = storeConfig.autoRate !== false;
  document.getElementById('cfg-spread').value = Number(storeConfig.rateSpread ?? 0.25).toFixed(2);
  document.getElementById('cfg-rate').value = Number(storeConfig.exchangeRate ?? 5.80).toFixed(2);

  // Preços base
  const pricesGrid = document.getElementById('prices-grid-inputs');
  if (pricesGrid) {
    const prices = storeConfig.prices || {};
    pricesGrid.innerHTML = Object.entries(PRICE_LABELS).map(([key, label]) => {
      const val = Number(prices[key] ?? 8.00);
      return `
        <div class="field">
          <label for="cfg-price-${key}">${escapeHtml(label)} ($)</label>
          <input type="number" step="0.50" min="1" id="cfg-price-${key}" data-price-key="${key}" value="${val.toFixed(2)}">
          <span class="brl-preview" id="brl-prev-${key}">≈ ${fmtBRL(val * (storeConfig.exchangeRate || 5.80))}</span>
        </div>
      `;
    }).join('');
  }

  // Adicionais & tamanhos
  const addons = storeConfig.addons || {};
  document.getElementById('cfg-addon-personalization').value = Number(addons.personalization ?? 3).toFixed(2);
  document.getElementById('cfg-addon-patch').value = Number(addons.patch ?? 1).toFixed(2);
  document.getElementById('cfg-addon-full_sponsor').value = Number(addons.full_sponsor ?? 5).toFixed(2);

  const sur = storeConfig.sizeSurcharges || {};
  document.getElementById('cfg-surcharge-3XL').value = Number(sur['3XL'] ?? 2).toFixed(2);
  document.getElementById('cfg-surcharge-4XL').value = Number(sur['4XL'] ?? 2).toFixed(2);

  // Frete
  const ship = storeConfig.shipping || {};
  ['1', '2', '3', '4'].forEach(k => {
    document.getElementById(`cfg-ship-${k}`).value = Number(ship[k] ?? 0).toFixed(2);
  });
  document.getElementById('cfg-ship-free').value = String(ship.freeMinPieces ?? 5);

  // Simulador
  document.getElementById('sim-sell').value = Number(storeConfig.prices?.fan ?? 8).toFixed(2);
  document.getElementById('sim-cost').value = Number(storeConfig.costUsd?.fan ?? 6).toFixed(2);

  renderCouponsList();
  renderReviewsAdmin();
  updateProfitSimulator();
  updateKpis();
}

function readAllFieldsToConfig() {
  const cfg = JSON.parse(JSON.stringify(storeConfig || {}));
  let cleanPhone = document.getElementById('cfg-phone').value.replace(/\D/g, '');
  if (cleanPhone && !cleanPhone.startsWith('55') && cleanPhone.length <= 11) cleanPhone = '55' + cleanPhone;

  cfg.name = document.getElementById('cfg-name').value.trim() || 'Loja Tetê';
  cfg.phone = cleanPhone.length >= 10 ? cleanPhone : '5518997144718';
  cfg.promoBanner = document.getElementById('cfg-promo').value.trim();
  cfg.autoRate = document.getElementById('cfg-auto-rate').checked;
  cfg.rateSpread = Math.max(0, Math.min(5, parseFloat(document.getElementById('cfg-spread').value) || 0));
  cfg.exchangeRate = Math.max(1, parseFloat(document.getElementById('cfg-rate').value) || 5.80);

  cfg.prices = cfg.prices || {};
  Object.keys(PRICE_LABELS).forEach(key => {
    const v = parseFloat(document.getElementById(`cfg-price-${key}`)?.value);
    if (Number.isFinite(v) && v > 0) cfg.prices[key] = Number(v.toFixed(2));
  });

  cfg.addons = {
    personalization: Math.max(0, parseFloat(document.getElementById('cfg-addon-personalization').value) || 0),
    patch: Math.max(0, parseFloat(document.getElementById('cfg-addon-patch').value) || 0),
    full_sponsor: Math.max(0, parseFloat(document.getElementById('cfg-addon-full_sponsor').value) || 0)
  };

  cfg.sizeSurcharges = {
    '3XL': Math.max(0, parseFloat(document.getElementById('cfg-surcharge-3XL').value) || 0),
    '4XL': Math.max(0, parseFloat(document.getElementById('cfg-surcharge-4XL').value) || 0)
  };

  cfg.shipping = {
    '1': Math.max(0, parseFloat(document.getElementById('cfg-ship-1').value) || 0),
    '2': Math.max(0, parseFloat(document.getElementById('cfg-ship-2').value) || 0),
    '3': Math.max(0, parseFloat(document.getElementById('cfg-ship-3').value) || 0),
    '4': Math.max(0, parseFloat(document.getElementById('cfg-ship-4').value) || 0),
    freeMinPieces: Math.max(1, parseInt(document.getElementById('cfg-ship-free').value, 10) || 5)
  };

  storeConfig = cfg;
  return cfg;
}

function updatePriceBrlPreviews() {
  const rate = Math.max(1, parseFloat(document.getElementById('cfg-rate')?.value) || storeConfig?.exchangeRate || 5.80);
  Object.keys(PRICE_LABELS).forEach(key => {
    const val = parseFloat(document.getElementById(`cfg-price-${key}`)?.value) || 0;
    const prev = document.getElementById(`brl-prev-${key}`);
    if (prev) prev.textContent = `≈ ${fmtBRL(val * rate)}`;
  });
}

// === KPIs ===
function updateKpis() {
  const rate = Number(storeConfig?.exchangeRate || 5.80);
  document.getElementById('kpi-rate').textContent = fmtBRL(rate);
  document.getElementById('kpi-rate-sub').textContent = storeConfig?.autoRate
    ? `Automático (+${fmtBRL(storeConfig.rateSpread || 0)} spread)`
    : 'Cotação manual fixa';

  const hiddenCount = (storeConfig?.hiddenIds || []).length;
  const featuredCount = (storeConfig?.featuredIds || []).length;
  document.getElementById('kpi-products').textContent = allProducts.length
    ? allProducts.length.toLocaleString('pt-BR')
    : '—';
  document.getElementById('kpi-products-sub').textContent = `${featuredCount} destaques • ${hiddenCount} ocultos`;

  const totalPieces = allOrders.reduce((acc, o) => acc + (Number(o.pieces) || 0), 0);
  const totalBRL = allOrders.reduce((acc, o) => acc + (Number(o.totalBRL) || 0), 0);
  const totalUSD = allOrders.reduce((acc, o) => acc + (Number(o.totalUSD) || 0), 0);

  document.getElementById('kpi-orders').textContent = String(allOrders.length);
  document.getElementById('kpi-pieces').textContent = `${totalPieces} peças no total`;
  document.getElementById('kpi-revenue').textContent = fmtBRL(totalBRL);
  document.getElementById('kpi-revenue-usd').textContent = `$ ${totalUSD.toFixed(2)} USD`;

  const recentBox = document.getElementById('overview-recent-orders');
  if (recentBox) {
    if (allOrders.length === 0) {
      recentBox.innerHTML = '<p class="muted">Nenhum pedido registrado ainda.</p>';
    } else {
      recentBox.innerHTML = allOrders.slice(0, 5).map(o => `
        <div class="list-row">
          <div><strong>${escapeHtml(o.orderCode)}</strong> — ${escapeHtml(o.customerName)} (${o.pieces} un.)</div>
          <strong>${fmtBRL(o.totalBRL)}</strong>
        </div>
      `).join('');
    }
  }
}

// === Cupons & Simulador ===
function renderCouponsList() {
  const wrap = document.getElementById('coupons-table-wrap');
  if (!wrap) return;
  const list = storeConfig.coupons || [];
  if (list.length === 0) {
    wrap.innerHTML = '<p class="muted">Nenhum cupom cadastrado.</p>';
    return;
  }
  wrap.innerHTML = list.map((c, idx) => `
    <div class="list-row">
      <div>
        <strong>${escapeHtml(c.code)}</strong> —
        ${c.type === 'percent' ? `${c.value}% OFF` : `$${Number(c.value).toFixed(2)} OFF`}
        <span class="muted">(mín. ${c.minPieces} un.)</span>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-secondary btn-sm btn-toggle-coupon" data-idx="${idx}">${c.active ? 'Ativo' : 'Pausado'}</button>
        <button type="button" class="btn btn-ghost-danger btn-sm btn-del-coupon" data-idx="${idx}" aria-label="Excluir"><i class="fa-solid fa-trash-can"></i></button>
      </div>
    </div>
  `).join('');
}

function renderReviewsAdmin() {
  const wrap = document.getElementById('admin-reviews-list');
  if (!wrap) return;
  const list = storeConfig.reviews || [];
  if (list.length === 0) {
    wrap.innerHTML = '<p class="muted">Nenhuma avaliação cadastrada.</p>';
    return;
  }
  wrap.innerHTML = list.map((r, idx) => `
    <div class="list-row">
      <div style="min-width:0; flex:1;">
        <strong>${escapeHtml(r.name)}</strong> <span class="muted">• ${escapeHtml(r.city || '')} (${'★'.repeat(r.rating || 5)})</span>
        <div class="muted" style="margin-top:2px;">${escapeHtml(r.text)}</div>
        ${r.photoUrl ? `<div style="font-size:11px; color:var(--primary); margin-top:2px;">📷 Com foto real</div>` : ''}
      </div>
      <button type="button" class="btn btn-ghost-danger btn-sm btn-del-review" data-idx="${idx}" aria-label="Excluir"><i class="fa-solid fa-trash-can"></i></button>
    </div>
  `).join('');
}

function updateProfitSimulator() {
  const out = document.getElementById('sim-output');
  if (!out) return;
  const cost = Math.max(0, parseFloat(document.getElementById('sim-cost')?.value) || 0);
  const sell = Math.max(0, parseFloat(document.getElementById('sim-sell')?.value) || 0);
  const qty = Math.max(1, parseInt(document.getElementById('sim-qty')?.value, 10) || 1);
  const ship = Math.max(0, parseFloat(document.getElementById('sim-ship')?.value) || 0);
  const rate = Math.max(1, parseFloat(document.getElementById('cfg-rate')?.value) || storeConfig?.exchangeRate || 5.80);

  const revenueUSD = sell * qty;
  const totalCostUSD = cost * qty + ship;
  const profitUSD = revenueUSD - totalCostUSD;
  const profitBRL = profitUSD * rate;
  const marginPct = revenueUSD > 0 ? (profitUSD / revenueUSD) * 100 : 0;

  out.innerHTML = `
    <strong>Receita (${qty} peças):</strong> $${revenueUSD.toFixed(2)} USD (${fmtBRL(revenueUSD * rate)})<br>
    <strong>Custo total:</strong> $${totalCostUSD.toFixed(2)} USD (${fmtBRL(totalCostUSD * rate)})<br>
    <strong>Lucro Líquido Estimado:</strong> <strong>${fmtBRL(profitBRL)}</strong> ($${profitUSD.toFixed(2)} USD • Margem ${marginPct.toFixed(1)}%)
  `;
}

// === Gerenciador de Vitrine & Catálogo ===
function renderCatalogManager() {
  const listEl = document.getElementById('catalog-list');
  const countersEl = document.getElementById('catalog-counters');
  if (!listEl || !storeConfig) return;

  const featuredSet = new Set(storeConfig.featuredIds || []);
  const hiddenSet = new Set(storeConfig.hiddenIds || []);
  if (countersEl) {
    countersEl.textContent = `${featuredSet.size} destaques • ${hiddenSet.size} ocultos`;
  }

  const query = normalizeText(document.getElementById('catalog-search-input')?.value.trim() || '');
  const filterMode = document.getElementById('catalog-filter-select')?.value || 'all';

  let items = allProducts.filter(p => {
    const idStr = String(p.id);
    if (filterMode === 'featured' && !featuredSet.has(idStr)) return false;
    if (filterMode === 'hidden' && !hiddenSet.has(idStr)) return false;
    if (!query) return true;
    return normalizeText(`${p.model || ''} ${p.title || ''}`).includes(query);
  });

  if (items.length === 0) {
    listEl.innerHTML = '<p class="muted">Nenhum produto encontrado para este filtro.</p>';
    return;
  }

  listEl.innerHTML = items.slice(0, 48).map(p => {
    const idStr = String(p.id);
    const isFeat = featuredSet.has(idStr);
    const isHid = hiddenSet.has(idStr);
    const imgSrc = p.image ? `/proxy-img?url=${encodeURIComponent(p.image)}` : 'https://placehold.co/80x80?text=Camisa';
    const title = p.model || p.title || 'Camisa';
    return `
      <div class="cat-prod-row ${isHid ? 'is-hidden' : ''}">
        <img src="${escapeHtml(imgSrc)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        <div class="cat-prod-info">
          <div class="cat-prod-title" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
          <div class="cat-prod-meta">ID: ${escapeHtml(idStr)} • Tipo: ${escapeHtml(p.item_type || 'fan')}</div>
        </div>
        <div class="cat-prod-btns">
          <button type="button" class="pill-toggle btn-cat-star ${isFeat ? 'active-star' : ''}" data-id="${escapeHtml(idStr)}" title="Destacar na vitrine">
            <i class="${isFeat ? 'fa-solid' : 'fa-regular'} fa-star"></i>
          </button>
          <button type="button" class="pill-toggle btn-cat-hide ${isHid ? 'active-hide' : ''}" data-id="${escapeHtml(idStr)}" title="${isHid ? 'Reexibir' : 'Ocultar'}">
            <i class="fa-solid ${isHid ? 'fa-eye-slash' : 'fa-eye'}"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// === Pedidos ===
function renderOrdersTable() {
  const tbody = document.getElementById('orders-tbody');
  if (!tbody) return;
  const q = normalizeText(document.getElementById('orders-search-input')?.value.trim() || '');
  const list = allOrders.filter(o => {
    if (!q) return true;
    return normalizeText(`${o.orderCode || ''} ${o.customerName || ''} ${o.couponCode || ''}`).includes(q);
  });

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="muted" style="text-align:center; padding:20px;">Nenhum pedido encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(o => `
    <tr>
      <td><strong>${escapeHtml(o.orderCode)}</strong></td>
      <td>${o.createdAt ? escapeHtml(new Date(o.createdAt).toLocaleString('pt-BR')) : '—'}</td>
      <td>${escapeHtml(o.customerName)}</td>
      <td>${Number(o.pieces || 0)}</td>
      <td>${o.couponCode ? `<code>${escapeHtml(o.couponCode)}</code>` : '—'}</td>
      <td><strong>${fmtBRL(o.totalBRL)}</strong></td>
      <td>$ ${Number(o.totalUSD || 0).toFixed(2)}</td>
    </tr>
  `).join('');
}

function exportOrdersCsv() {
  if (allOrders.length === 0) {
    showToast('Nenhum pedido para exportar.');
    return;
  }
  const headers = ['Codigo', 'Data', 'Cliente', 'Endereco', 'Pecas', 'Cupom', 'TotalUSD', 'TotalBRL', 'Canal', 'Itens'];
  const rows = allOrders.map(o => [
    o.orderCode, o.createdAt, o.customerName, o.customerAddress || '',
    o.pieces, o.couponCode || '', Number(o.totalUSD || 0).toFixed(2),
    Number(o.totalBRL || 0).toFixed(2), o.channel || 'whatsapp', (o.itemsSummary || '').replace(/\n/g, ' | ')
  ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));

  const blob = new Blob(['\uFEFF' + [headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pedidos-loja-tete.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('CSV de pedidos exportado!');
}

// === Salvar Prévia / Publicar na Nuvem / Baixar JSON ===
function saveLocalPreview() {
  const cfg = readAllFieldsToConfig();
  localStorage.setItem('loja_tete_admin_override', JSON.stringify(cfg));
  updateKpis();
  showToast('Prévia salva neste navegador! Abra a loja para conferir.');
}

async function publishToCloud() {
  const cfg = readAllFieldsToConfig();
  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ config: cfg })
    });
    const data = await res.json();
    if (res.status === 401) {
      clearSession();
      showLogin();
      showToast('Sessão expirada. Faça login novamente.');
      return;
    }
    if (!res.ok) {
      showToast(data?.error || 'Falha ao publicar na nuvem.');
      return;
    }

    localStorage.removeItem('loja_tete_admin_override');
    serverConfig = JSON.parse(JSON.stringify(cfg));
    cloudState.source = data.source || 'cloud';
    updateCloudBadge();
    updateKpis();
    showToast('Publicado na nuvem! Todos os clientes já veem as mudanças.');
  } catch {
    showToast('Erro de conexão ao publicar na nuvem.');
  }
}

function downloadConfigJson() {
  const cfg = readAllFieldsToConfig();
  const blob = new Blob([JSON.stringify(cfg, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'store-config.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('store-config.json baixado! Substitua no repositório e dê git push.');
}

function restoreServerConfig() {
  localStorage.removeItem('loja_tete_admin_override');
  storeConfig = JSON.parse(JSON.stringify(serverConfig || {}));
  populateAllFields();
  renderCatalogManager();
  showToast('Prévia descartada. Configurações restauradas do servidor.');
}

// === Navegação ===
function switchSection(sectionKey) {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-section') === sectionKey);
  });
  document.querySelectorAll('.panel-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === `section-${sectionKey}`);
  });
  if (sectionHeading) sectionHeading.textContent = SECTION_TITLES[sectionKey] || 'Painel Admin';
  setSidebarOpen(false);
}

function setSidebarOpen(isOpen) {
  if (sidebar) sidebar.classList.toggle('open', isOpen);
  if (sidebarBackdrop) sidebarBackdrop.hidden = !isOpen;
}

// === Eventos ===
document.addEventListener('DOMContentLoaded', () => {
  if (loginForm) loginForm.addEventListener('submit', handleLogin);

  if (togglePasswordBtn && loginPassword) {
    togglePasswordBtn.addEventListener('click', () => {
      const isPass = loginPassword.type === 'password';
      loginPassword.type = isPass ? 'text' : 'password';
      togglePasswordBtn.innerHTML = isPass
        ? '<i class="fa-regular fa-eye-slash" aria-hidden="true"></i>'
        : '<i class="fa-regular fa-eye" aria-hidden="true"></i>';
    });
  }

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchSection(btn.getAttribute('data-section')));
  });
  document.querySelectorAll('[data-jump]').forEach(btn => {
    btn.addEventListener('click', () => switchSection(btn.getAttribute('data-jump')));
  });

  if (openSidebarBtn) openSidebarBtn.addEventListener('click', () => setSidebarOpen(true));
  if (closeSidebarBtn) closeSidebarBtn.addEventListener('click', () => setSidebarOpen(false));
  if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try { await fetch('/api/auth', { method: 'DELETE' }); } catch {}
      clearSession();
      showLogin();
      showToast('Você saiu do Painel Admin.');
    });
  }

  document.getElementById('admin-reviews-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-del-review');
    if (!btn) return;
    const idx = parseInt(btn.getAttribute('data-idx'), 10);
    if (Array.isArray(storeConfig.reviews)) {
      storeConfig.reviews.splice(idx, 1);
      renderReviewsAdmin();
    }
  });

  document.getElementById('btn-add-review')?.addEventListener('click', () => {
    const name = (document.getElementById('rev-name')?.value || '').trim();
    const city = (document.getElementById('rev-city')?.value || '').trim();
    const text = (document.getElementById('rev-text')?.value || '').trim();
    const rating = Math.max(1, Math.min(5, parseInt(document.getElementById('rev-rating')?.value || '5', 10) || 5));
    const photoUrl = (document.getElementById('rev-photo')?.value || '').trim();
    if (!name || !text) {
      showToast('Informe pelo menos o nome e o depoimento.');
      return;
    }
    storeConfig.reviews = storeConfig.reviews || [];
    storeConfig.reviews.unshift({ name, city, text, rating, photoUrl });
    document.getElementById('rev-name').value = '';
    document.getElementById('rev-city').value = '';
    document.getElementById('rev-text').value = '';
    document.getElementById('rev-photo').value = '';
    renderReviewsAdmin();
    showToast('Avaliação adicionada! Clique em Publicar na Nuvem para salvar.');
  });

  document.getElementById('btn-fetch-rate')?.addEventListener('click', () => loadLiveRate(true));
  document.getElementById('cfg-rate')?.addEventListener('input', () => {
    updatePriceBrlPreviews();
    updateProfitSimulator();
  });
  document.getElementById('prices-grid-inputs')?.addEventListener('input', updatePriceBrlPreviews);

  ['sim-cost', 'sim-sell', 'sim-qty', 'sim-ship'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateProfitSimulator);
  });

  // Cupons
  document.getElementById('coupons-table-wrap')?.addEventListener('click', (e) => {
    const tBtn = e.target.closest('.btn-toggle-coupon');
    if (tBtn) {
      const idx = parseInt(tBtn.getAttribute('data-idx'), 10);
      if (storeConfig.coupons[idx]) {
        storeConfig.coupons[idx].active = !storeConfig.coupons[idx].active;
        renderCouponsList();
      }
      return;
    }
    const dBtn = e.target.closest('.btn-del-coupon');
    if (dBtn) {
      const idx = parseInt(dBtn.getAttribute('data-idx'), 10);
      storeConfig.coupons.splice(idx, 1);
      renderCouponsList();
    }
  });

  document.getElementById('btn-create-coupon')?.addEventListener('click', () => {
    const code = (document.getElementById('new-coupon-code')?.value || '').trim().toUpperCase();
    const type = document.getElementById('new-coupon-type')?.value || 'percent';
    const value = parseFloat(document.getElementById('new-coupon-value')?.value) || 0;
    const minPieces = Math.max(1, parseInt(document.getElementById('new-coupon-min')?.value, 10) || 1);
    if (!code || value <= 0) {
      showToast('Informe um código e valor válidos.');
      return;
    }
    storeConfig.coupons = (storeConfig.coupons || []).filter(c => c.code !== code);
    storeConfig.coupons.push({ code, type, value, minPieces, active: true, label: '' });
    document.getElementById('new-coupon-code').value = '';
    renderCouponsList();
    showToast(`Cupom ${code} criado!`);
  });

  // Catálogo (Vitrine)
  document.getElementById('catalog-search-input')?.addEventListener('input', renderCatalogManager);
  document.getElementById('catalog-filter-select')?.addEventListener('change', renderCatalogManager);
  document.getElementById('catalog-list')?.addEventListener('click', (e) => {
    const starBtn = e.target.closest('.btn-cat-star');
    if (starBtn) {
      const id = starBtn.getAttribute('data-id');
      storeConfig.featuredIds = storeConfig.featuredIds || [];
      const idx = storeConfig.featuredIds.indexOf(id);
      if (idx > -1) storeConfig.featuredIds.splice(idx, 1);
      else storeConfig.featuredIds.unshift(id);
      renderCatalogManager();
      updateKpis();
      return;
    }
    const hideBtn = e.target.closest('.btn-cat-hide');
    if (hideBtn) {
      const id = hideBtn.getAttribute('data-id');
      storeConfig.hiddenIds = storeConfig.hiddenIds || [];
      const idx = storeConfig.hiddenIds.indexOf(id);
      if (idx > -1) storeConfig.hiddenIds.splice(idx, 1);
      else storeConfig.hiddenIds.push(id);
      renderCatalogManager();
      updateKpis();
    }
  });

  // Pedidos
  document.getElementById('orders-search-input')?.addEventListener('input', renderOrdersTable);
  document.getElementById('btn-reload-orders')?.addEventListener('click', async () => {
    await loadOrders();
    showToast('Lista de pedidos atualizada.');
  });
  document.getElementById('btn-export-csv')?.addEventListener('click', exportOrdersCsv);

  // Ações de Salvar / Publicar
  document.getElementById('topbar-save-local-btn')?.addEventListener('click', saveLocalPreview);
  document.getElementById('btn-save-preview')?.addEventListener('click', saveLocalPreview);
  document.getElementById('topbar-publish-btn')?.addEventListener('click', publishToCloud);
  document.getElementById('btn-publish-cloud-main')?.addEventListener('click', publishToCloud);
  document.getElementById('btn-download-json')?.addEventListener('click', downloadConfigJson);
  document.getElementById('btn-restore-server')?.addEventListener('click', restoreServerConfig);

  checkSession();
});
