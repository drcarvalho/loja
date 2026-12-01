// ============================================================================
// Loja Tetê — Aplicação Principal Profissional v4
// (Galeria Álbum, Cupons, Destaques, Autocomplete, PWA, Admin Nuvem, Pedidos)
// ============================================================================

let currentLang = localStorage.getItem('store_lang') || 'pt';
let allProducts = [];
let filteredProducts = [];
let cart = [];
let favorites = new Set();
let currentPage = 1;
let activeCategory = 'all';
let activeLeague = 'all';
let activeSort = 'default';
let deepLinkProductId = null;
let appliedCouponCode = '';
let cloudConfigState = { cloudEnabled: false, passwordProtected: false, source: 'static' };
let ordersHistory = [];
const ITEMS_PER_PAGE = 24;

// Estado da Galeria / Lightbox
let galleryImages = [];
let galleryIndex = 0;

// Estado do Bottom Sheet de Produto (Mobile / Quick View)
let activeSheetProduct = null;
let sheetSelectedSize = 'P (S)';
let sheetGalleryImages = [];
let sheetGalleryIndex = 0;

// === Modo Admin (?admin=1 desbloqueia Painel Admin; ?admin=0 oculta) ===
function resolveAdminMode() {
  const params = new URLSearchParams(window.location.search);
  const flag = params.get('admin');
  if (flag === '1' || flag === 'true') {
    sessionStorage.setItem('loja_admin_mode', '1');
    return true;
  }
  if (flag === '0' || flag === 'false') {
    sessionStorage.removeItem('loja_admin_mode');
    return false;
  }
  return sessionStorage.getItem('loja_admin_mode') === '1';
}

let isAdminMode = resolveAdminMode();

// === Configuração Padrão (sincronizada com store-config.json / /api/config) ===
const DEFAULT_WHATSAPP = '5518997144718';
const LEGACY_WHATSAPPS = new Set(['8615875982936', '5511999999999']);

const DEFAULT_STORE_CONFIG = {
  name: 'Loja Tetê',
  phone: DEFAULT_WHATSAPP,
  exchangeRate: 5.80,
  autoRate: true,
  rateSpread: 0.25,
  promoBanner: '',
  prices: {
    fan: 8.00,
    player: 10.00,
    fan_long_sleeve: 11.00,
    long_sleeve: 13.00,
    retro_long_sleeve: 17.00,
    retro: 12.00,
    shorts: 8.00,
    training_kit: 22.00,
    tracksuit_full_zip: 40.00,
    tracksuit_zip: 39.00,
    kids: 10.00,
    kids_retro: 14.00,
    nba: 18.00
  },
  addons: {
    personalization: 3.00,
    patch: 1.00,
    full_sponsor: 5.00
  },
  sizeSurcharges: {
    '3XL': 2.00,
    '4XL': 2.00
  },
  shipping: {
    '1': 5.00,
    '2': 4.00,
    '3': 3.00,
    '4': 2.00,
    freeMinPieces: 5
  },
  coupons: [
    { code: 'TETE5', type: 'percent', value: 5, minPieces: 2, active: true, label: '5% OFF em 2+ peças' },
    { code: 'PRIMEIRA10', type: 'percent', value: 10, minPieces: 3, active: true, label: '10% OFF em 3+ peças' }
  ],
  featuredIds: [],
  hiddenIds: [],
  costUsd: { fan: 6.00, player: 7.50, retro: 9.00, kids: 7.50 },
  reviews: [
    { name: 'Rafael M.', city: 'Bauru/SP', rating: 5, text: 'Peguei 5 camisas com os amigos para aproveitar o frete grátis. Chegou tudo certinho com rastreio e a qualidade da Player impressionou demais.', photoUrl: '' },
    { name: 'Lucas S.', city: 'São Paulo/SP', rating: 5, text: 'A personalização com nome e número veio perfeita e o Guia de Tamanhos ajudou muito a acertar na primeira. Atendimento super rápido no WhatsApp.', photoUrl: '' },
    { name: 'Camila R.', city: 'Presidente Prudente/SP', rating: 5, text: 'Comprei um conjunto Kids pro meu filho e uma Retrô pra mim. Tecido muito confortável e escudo impecável. Já estou montando o próximo pedido.', photoUrl: '' }
  ]
};

function deepCloneConfig(cfg) {
  return JSON.parse(JSON.stringify(cfg));
}

function mergeConfig(base, patch) {
  const out = deepCloneConfig(base);
  if (!patch || typeof patch !== 'object') return out;
  if (typeof patch.name === 'string' && patch.name.trim()) out.name = patch.name.trim();
  if (typeof patch.phone === 'string' && patch.phone.trim()) {
    const clean = patch.phone.replace(/\D/g, '');
    if (clean.length >= 10 && !LEGACY_WHATSAPPS.has(clean)) out.phone = clean;
  }
  if (Number.isFinite(Number(patch.exchangeRate)) && Number(patch.exchangeRate) > 1) {
    out.exchangeRate = Number(patch.exchangeRate);
  }
  if (typeof patch.autoRate === 'boolean') out.autoRate = patch.autoRate;
  if (Number.isFinite(Number(patch.rateSpread)) && Number(patch.rateSpread) >= 0) {
    out.rateSpread = Number(patch.rateSpread);
  }
  if (typeof patch.promoBanner === 'string') out.promoBanner = patch.promoBanner.trim();

  if (patch.prices && typeof patch.prices === 'object') {
    Object.keys(out.prices).forEach(k => {
      const v = Number(patch.prices[k]);
      if (Number.isFinite(v) && v > 0) out.prices[k] = v;
    });
  }
  if (patch.addons && typeof patch.addons === 'object') {
    Object.keys(out.addons).forEach(k => {
      const v = Number(patch.addons[k]);
      if (Number.isFinite(v) && v >= 0) out.addons[k] = v;
    });
  }
  if (patch.sizeSurcharges && typeof patch.sizeSurcharges === 'object') {
    Object.keys(out.sizeSurcharges).forEach(k => {
      const v = Number(patch.sizeSurcharges[k]);
      if (Number.isFinite(v) && v >= 0) out.sizeSurcharges[k] = v;
    });
  }
  if (patch.shipping && typeof patch.shipping === 'object') {
    ['1', '2', '3', '4'].forEach(k => {
      const v = Number(patch.shipping[k]);
      if (Number.isFinite(v) && v >= 0) out.shipping[k] = v;
    });
    const fMin = parseInt(patch.shipping.freeMinPieces, 10);
    if (Number.isFinite(fMin) && fMin >= 1) out.shipping.freeMinPieces = fMin;
  }
  if (Array.isArray(patch.coupons)) {
    out.coupons = patch.coupons
      .filter(c => c && typeof c.code === 'string' && c.code.trim())
      .map(c => ({
        code: c.code.trim().toUpperCase(),
        type: c.type === 'fixed_usd' ? 'fixed_usd' : 'percent',
        value: Math.max(0, Number(c.value) || 0),
        minPieces: Math.max(1, parseInt(c.minPieces, 10) || 1),
        active: c.active !== false,
        label: String(c.label || '')
      }));
  }
  if (Array.isArray(patch.featuredIds)) out.featuredIds = patch.featuredIds.map(String);
  if (Array.isArray(patch.hiddenIds)) out.hiddenIds = patch.hiddenIds.map(String);
  if (patch.costUsd && typeof patch.costUsd === 'object') {
    out.costUsd = { ...out.costUsd, ...patch.costUsd };
  }
  if (Array.isArray(patch.reviews)) {
    out.reviews = patch.reviews
      .filter(r => r && typeof r.name === 'string' && typeof r.text === 'string')
      .map(r => ({
        name: r.name.trim(),
        city: String(r.city || '').trim(),
        rating: Math.max(1, Math.min(5, parseInt(r.rating, 10) || 5)),
        text: r.text.trim(),
        photoUrl: String(r.photoUrl || '').trim()
      }));
  }
  return out;
}

let serverStoreConfig = deepCloneConfig(DEFAULT_STORE_CONFIG);
let storeConfig = deepCloneConfig(DEFAULT_STORE_CONFIG);

const BASE_SIZES = [
  'P (S)', 'M (M)', 'G (L)', 'GG (XL)', '2XL (XG)',
  '3XL', '4XL',
  'Kids (16)', 'Kids (18)', 'Kids (20)',
  'Kids (22)', 'Kids (24)', 'Kids (26)', 'Kids (28)'
];

const LEAGUE_KEYWORDS = {
  brasil: [
    'flamengo', 'palmeiras', 'corinthians', 'sao paulo', 'santos', 'gremio',
    'internacional', 'vasco', 'botafogo', 'fluminense', 'atletico mineiro',
    'cruzeiro', 'bahia', 'fortaleza', 'athletico', 'bragantino', 'vitoria', 'sport recife'
  ],
  espanha: [
    'real madrid', 'barcelona', 'atletico madrid', 'sevilla', 'valencia',
    'real betis', 'betis', 'villarreal', 'athletic bilbao', 'real sociedad',
    'girona', 'celta', 'espanyol', 'osasuna', 'mallorca', 'deportivo', 'leonesa'
  ],
  inglaterra: [
    'manchester united', 'manchester city', 'man city', 'man utd', 'liverpool',
    'arsenal', 'chelsea', 'tottenham', 'newcastle', 'aston villa', 'west ham',
    'everton', 'brighton', 'crystal palace', 'wolves', 'leicester', 'nottingham', 'fulham', 'leeds'
  ],
  italia: [
    'ac milan', 'milan', 'inter milan', 'inter ', 'juventus', 'napoli', 'roma',
    'lazio', 'atalanta', 'fiorentina', 'bologna', 'torino', 'parma', 'como', 'venezia', 'palermo'
  ],
  alemanha: [
    'bayern', 'dortmund', 'borussia', 'leverkusen', 'rb leipzig', 'leipzig',
    'frankfurt', 'schalke', 'stuttgart', 'wolfsburg', 'werder', 'hamburg', 'freiburg', 'st pauli'
  ],
  franca: [
    'psg', 'paris saint', 'marseille', 'lyon', 'monaco', 'lille', 'lens',
    'nice', 'rennes', 'nantes', 'bordeaux', 'saint etienne'
  ],
  selecoes: [
    'brazil', 'brasil', 'argentina', 'france', 'franca', 'england', 'inglaterra',
    'spain', 'espanha', 'portugal', 'germany', 'alemanha', 'italy', 'italia',
    'netherlands', 'holland', 'holanda', 'belgium', 'uruguay', 'colombia',
    'mexico', 'usa', 'japan', 'japao', 'korea', 'croatia', 'morocco',
    'senegal', 'nigeria', 'chile', 'peru', 'ecuador', 'switzerland', 'denmark', 'sweden'
  ]
};

const DEFAULT_FEATURED_TERMS = [
  'real madrid', 'flamengo', 'brazil', 'barcelona', 'argentina',
  'manchester city', 'arsenal', 'psg', 'palmeiras', 'corinthians', 'ac milan', 'liverpool'
];

// === Elementos DOM ===
const productsGrid = document.getElementById('products-grid');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const searchSuggestions = document.getElementById('search-suggestions');
const popularSearches = document.getElementById('popular-searches');
const categoryChips = document.getElementById('category-chips');
const leagueChips = document.getElementById('league-chips');
const leagueSelect = document.getElementById('league-select');
const favCountBadge = document.getElementById('fav-count-badge');
const deeplinkBanner = document.getElementById('deeplink-banner');
const btnClearDeeplink = document.getElementById('btn-clear-deeplink');
const sortSelect = document.getElementById('sort-select');
const productsCountEl = document.getElementById('products-count');
const cartItemsContainer = document.getElementById('cart-items');
const cartBadge = document.getElementById('cart-badge');
const subtotalVal = document.getElementById('subtotal-val');
const subtotalUsdVal = document.getElementById('subtotal-usd-val');
const discountDisplayRow = document.getElementById('discount-display-row');
const discountLabelText = document.getElementById('discount-label-text');
const discountVal = document.getElementById('discount-val');
const couponInput = document.getElementById('coupon-input');
const btnApplyCoupon = document.getElementById('btn-apply-coupon');
const couponFeedback = document.getElementById('coupon-feedback');
const shippingUsdVal = document.getElementById('shipping-usd-val');
const shippingInfoBadge = document.getElementById('shipping-info-badge');
const progressBarFill = document.getElementById('shipping-progress-bar');
const progressTargetText = document.getElementById('progress-target-text');
const totalVal = document.getElementById('total-val');
const totalUsdVal = document.getElementById('total-usd-val');
const cartExchangeRate = document.getElementById('cart-exchange-rate');
const headerRateDisplay = document.getElementById('header-rate-display');
const rateBadgePill = document.getElementById('rate-badge-pill');
const btnSendWhatsapp = document.getElementById('btn-send-whatsapp');
const btnCopyOrder = document.getElementById('btn-copy-order');
const clearCartBtn = document.getElementById('clear-cart-btn');
const toastEl = document.getElementById('toast');
const paginationContainer = document.getElementById('pagination-container');

// Destaques
const featuredSection = document.getElementById('featured-section');
const featuredTrack = document.getElementById('featured-track');
const featuredPrevBtn = document.getElementById('featured-prev-btn');
const featuredNextBtn = document.getElementById('featured-next-btn');
const recentlyViewedSection = document.getElementById('recently-viewed-section');
const recentlyViewedTrack = document.getElementById('recently-viewed-track');
const cartUpsellBox = document.getElementById('cart-upsell-box');
const cartUpsellTitle = document.getElementById('cart-upsell-title');
const cartUpsellList = document.getElementById('cart-upsell-list');
const cartSavingsBanner = document.getElementById('cart-savings-banner');
const cartSavingsText = document.getElementById('cart-savings-text');
const reviewsGridEl = document.getElementById('reviews-grid');
const sheetFullscreenBtn = document.getElementById('sheet-fullscreen-btn');
let recentlyViewedIds = [];

// Promo & Admin Toolbar
const promoTopBanner = document.getElementById('promo-top-banner');
const promoTopBannerText = document.getElementById('promo-top-banner-text');
const adminToolbar = document.getElementById('admin-toolbar');
const adminPreviewBadge = document.getElementById('admin-preview-badge');
const adminBarOpenBtn = document.getElementById('admin-bar-open-btn');
const adminBarExportBtn = document.getElementById('admin-bar-export-btn');
const adminBarExitBtn = document.getElementById('admin-bar-exit-btn');
const footerAdminTrigger = document.getElementById('footer-admin-trigger');

// Cliente
const customerNameInput = document.getElementById('customer-name');
const customerAddressInput = document.getElementById('customer-address');
const orderNotesInput = document.getElementById('order-notes');

// Drawer, Mobile & Floating WhatsApp
const cartFloatingBtn = document.getElementById('cart-floating-btn');
const cartSidebar = document.getElementById('cart-sidebar');
const cartBackdrop = document.getElementById('cart-backdrop');
const closeCartDrawerBtn = document.getElementById('close-cart-drawer');
const mobileBadge = document.getElementById('mobile-badge');
const mobileTotalVal = document.getElementById('mobile-total-val');
const mobileCartScrollBtn = document.getElementById('mobile-cart-scroll-btn');
const btnBackToTop = document.getElementById('btn-back-to-top');
const floatingWhatsappBtn = document.getElementById('floating-whatsapp-btn');

// Modal Admin Settings
const modalSettings = document.getElementById('modal-settings');
const openSettingsBtn = document.getElementById('open-settings-btn');
const closeSettingsModal = document.getElementById('close-settings-modal');
const cancelSettingsModal = document.getElementById('cancel-settings-modal');
const formSettings = document.getElementById('form-settings');
const storePhoneInput = document.getElementById('store-phone');
const storeNameInput = document.getElementById('store-name-input');
const storeExchangeRateInput = document.getElementById('store-exchange-rate-input');
const storeRateSpreadInput = document.getElementById('store-rate-spread-input');
const storeAutoRateCheckbox = document.getElementById('store-auto-rate-checkbox');
const storePromoBannerInput = document.getElementById('store-promo-banner-input');
const btnFetchRateNow = document.getElementById('btn-fetch-rate-now');
const adminRateLiveInfo = document.getElementById('admin-rate-live-info');
const adminCouponsList = document.getElementById('admin-coupons-list');
const btnAddCoupon = document.getElementById('btn-add-coupon');
const simCostUsd = document.getElementById('sim-cost-usd');
const simSellUsd = document.getElementById('sim-sell-usd');
const simQty = document.getElementById('sim-qty');
const simProfitResult = document.getElementById('sim-profit-result');
const adminOrdersSummary = document.getElementById('admin-orders-summary');
const adminOrdersList = document.getElementById('admin-orders-list');
const btnRefreshOrders = document.getElementById('btn-refresh-orders');
const btnExportOrdersCsv = document.getElementById('btn-export-orders-csv');
const adminCloudStatus = document.getElementById('admin-cloud-status');
const adminPasswordInput = document.getElementById('admin-password-input');
const btnPublishCloud = document.getElementById('btn-publish-cloud');
const btnExportStoreConfig = document.getElementById('btn-export-store-config');
const btnCopyAdminLink = document.getElementById('btn-copy-admin-link');
const btnResetStoreConfig = document.getElementById('btn-reset-store-config');
const btnExitAdminMode = document.getElementById('btn-exit-admin-mode');

// Modal Size Guide
const modalSizeGuide = document.getElementById('modal-size-guide');
const openSizeGuideBtn = document.getElementById('open-size-guide-btn');
const closeSizeGuideModal = document.getElementById('close-size-guide-modal');
const backdropSizeGuide = document.getElementById('backdrop-size-guide');

// Bottom Sheet de Produto (Mobile)
const modalProductSheet = document.getElementById('modal-product-sheet');
const backdropProductSheet = document.getElementById('backdrop-product-sheet');
const closeProductSheetBtn = document.getElementById('close-product-sheet');
const sheetProductTitle = document.getElementById('sheet-product-title');
const sheetPriceBrl = document.getElementById('sheet-price-brl');
const sheetPriceUsd = document.getElementById('sheet-price-usd');
const sheetSurchargeBadge = document.getElementById('sheet-surcharge-badge');
const sheetMainImg = document.getElementById('sheet-main-img');
const sheetGalPrev = document.getElementById('sheet-gal-prev');
const sheetGalNext = document.getElementById('sheet-gal-next');
const sheetGalCounter = document.getElementById('sheet-gal-counter');
const sheetThumbs = document.getElementById('sheet-thumbs');
const sheetTypeSelect = document.getElementById('sheet-type-select');
const sheetSizePills = document.getElementById('sheet-size-pills');
const sheetSizeGuideBtn = document.getElementById('sheet-size-guide-btn');
const sheetAddonsToggle = document.getElementById('sheet-addons-toggle');
const sheetAddonsChevron = document.getElementById('sheet-addons-chevron');
const sheetAddonsBody = document.getElementById('sheet-addons-body');
const sheetAddonPerso = document.getElementById('sheet-addon-perso');
const sheetAddonPatch = document.getElementById('sheet-addon-patch');
const sheetAddonSponsor = document.getElementById('sheet-addon-sponsor');
const sheetPersoInputs = document.getElementById('sheet-perso-inputs');
const sheetPatchInputs = document.getElementById('sheet-patch-inputs');
const sheetCustomName = document.getElementById('sheet-custom-name');
const sheetCustomNumber = document.getElementById('sheet-custom-number');
const sheetCustomPatch = document.getElementById('sheet-custom-patch');
const sheetQtyMinus = document.getElementById('sheet-qty-minus');
const sheetQtyPlus = document.getElementById('sheet-qty-plus');
const sheetQtyInput = document.getElementById('sheet-qty-input');
const sheetAddToCartBtn = document.getElementById('sheet-add-to-cart-btn');
const sheetCtaText = document.getElementById('sheet-cta-text');

// Modal Lightbox / Galeria
const modalLightbox = document.getElementById('modal-lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxCaption = document.getElementById('lightbox-caption');
const lightboxCounter = document.getElementById('lightbox-counter');
const lightboxPrevBtn = document.getElementById('lightbox-prev-btn');
const lightboxNextBtn = document.getElementById('lightbox-next-btn');
const lightboxThumbs = document.getElementById('lightbox-thumbs');
const closeLightboxModal = document.getElementById('close-lightbox-modal');
const backdropLightbox = document.getElementById('backdrop-lightbox');

// Modais Institucionais (Rastreio & Políticas)
const modalTracking = document.getElementById('modal-tracking');
const openTrackingBtn = document.getElementById('open-tracking-btn');
const closeTrackingModal = document.getElementById('close-tracking-modal');
const backdropTracking = document.getElementById('backdrop-tracking');
const trackingCodeInput = document.getElementById('tracking-code-input');
const btnTrackCorreios = document.getElementById('btn-track-correios');
const btnTrack17 = document.getElementById('btn-track-17');

const modalPolicy = document.getElementById('modal-policy');
const policyModalTitle = document.getElementById('policy-modal-title');
const policyModalBody = document.getElementById('policy-modal-body');
const closePolicyModal = document.getElementById('close-policy-modal');
const backdropPolicy = document.getElementById('backdrop-policy');

let lastModalTrigger = null;
let toastTimer = null;

// === Analytics ===
function trackEvent(eventName, payload = {}) {
  try {
    if (typeof window.va === 'function') {
      window.va('event', { name: eventName, ...payload });
    }
  } catch {
    // ignore
  }
}

// === Cálculos e Helpers ===
function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getFreeShippingMinPieces() {
  return Math.max(1, parseInt(storeConfig.shipping?.freeMinPieces ?? 5, 10) || 5);
}

function calculateShipping(totalPieces) {
  if (totalPieces <= 0) return 0;
  const freeMin = getFreeShippingMinPieces();
  if (totalPieces >= freeMin) return 0;
  const key = String(Math.min(4, totalPieces));
  const val = Number(storeConfig.shipping?.[key]);
  return Number.isFinite(val) ? val : 0;
}

function getBaseTypePriceUSD(typeKey) {
  const val = Number(storeConfig.prices?.[typeKey]);
  if (Number.isFinite(val) && val > 0) return val;
  return Number(storeConfig.prices?.fan) || 8.00;
}

function getSizeSurchargeUSD(sizeVal) {
  const val = Number(storeConfig.sizeSurcharges?.[sizeVal]);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function getAddonPriceUSD(key) {
  const val = Number(storeConfig.addons?.[key]);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

function getCartItemUnitPriceUSD(item) {
  const base = getBaseTypePriceUSD(item.typeKey || 'fan');
  const sizeSurcharge = getSizeSurchargeUSD(item.size);
  let addons = 0;
  if (item.hasPerso) addons += getAddonPriceUSD('personalization');
  if (item.hasPatch) addons += getAddonPriceUSD('patch');
  if (item.hasSponsor) addons += getAddonPriceUSD('full_sponsor');
  return base + sizeSurcharge + addons;
}

function getCouponDiscount(itemsTotalUSD, totalPieces) {
  if (!appliedCouponCode) return { discountUSD: 0, coupon: null };
  const coupon = (storeConfig.coupons || []).find(
    c => c.active && c.code.toUpperCase() === appliedCouponCode.toUpperCase()
  );
  if (!coupon || totalPieces < (coupon.minPieces || 1)) {
    return { discountUSD: 0, coupon: null };
  }
  let discountUSD = 0;
  if (coupon.type === 'percent') {
    discountUSD = (itemsTotalUSD * Math.min(90, coupon.value)) / 100;
  } else {
    discountUSD = Math.min(itemsTotalUSD, coupon.value);
  }
  return { discountUSD: Number(discountUSD.toFixed(2)), coupon };
}

function formatUsdShort(num) {
  return Number.isInteger(num) ? String(num) : Number(num).toFixed(2);
}

function generateOrderCode() {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `#LT-${num}`;
}

function t(key, ...args) {
  const dict = i18n[currentLang] || i18n.pt;
  let text = dict[key] || i18n.pt[key] || key;
  args.forEach(arg => { text = text.replace('%s', arg); });
  return text;
}

function getTypeLabel(typeKey) {
  const dict = i18n[currentLang] || i18n.pt;
  const raw = (dict.types && dict.types[typeKey]) ? dict.types[typeKey] : typeKey;
  const price = getBaseTypePriceUSD(typeKey);
  return raw.replace(/\(\$\d+(?:\.\d+)?\)/, `($${formatUsdShort(price)})`);
}

function getSizeLabel(sizeKey) {
  const dict = i18n[currentLang] || i18n.pt;
  const raw = (dict.sizes && dict.sizes[sizeKey]) ? dict.sizes[sizeKey] : sizeKey;
  const surcharge = getSizeSurchargeUSD(sizeKey);
  if (surcharge > 0) {
    return raw.replace(/\(\+\$\d+(?:\.\d+)?\)/, `(+$${formatUsdShort(surcharge)})`);
  }
  return raw;
}

function safeExternalUrl(url) {
  if (!url) return '#';
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // ignore
  }
  return '#';
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

// === Inicialização ===
document.addEventListener('DOMContentLoaded', async () => {
  const yearEl = document.getElementById('current-year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // Registra Service Worker (PWA)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  const urlParams = new URLSearchParams(window.location.search);
  const sharedProd = urlParams.get('produto');
  if (sharedProd) {
    deepLinkProductId = sharedProd.trim();
  }

  await loadGlobalStoreConfig();
  loadLocalOrders();

  applyAdminVisibility();
  loadFavoritesFromStorage();
  loadCustomerFromStorage();
  applyLanguage(currentLang);
  populateAdminForm();
  applyPromoBanner();
  updateDynamicPriceLabels();
  renderReviews();
  loadRecentlyViewed();
  loadCartFromStorage();
  setupEventListeners();

  fetchLiveExchangeRate();
  fetchProducts();
});

async function loadGlobalStoreConfig() {
  // 1) Tenta carregar via /api/config (Nuvem Upstash Redis ou estático)
  try {
    const res = await fetch('/api/config', { cache: 'no-cache' });
    if (res.ok) {
      const data = await res.json();
      cloudConfigState = {
        cloudEnabled: Boolean(data.cloudEnabled),
        passwordProtected: Boolean(data.passwordProtected),
        source: data.source || 'static'
      };
      if (data.config) {
        serverStoreConfig = mergeConfig(DEFAULT_STORE_CONFIG, data.config);
      }
    }
  } catch {
    // fallback direto para store-config.json
    try {
      const res = await fetch('/store-config.json', { cache: 'no-cache' });
      if (res.ok) {
        serverStoreConfig = mergeConfig(DEFAULT_STORE_CONFIG, await res.json());
      }
    } catch {
      serverStoreConfig = deepCloneConfig(DEFAULT_STORE_CONFIG);
    }
  }

  storeConfig = deepCloneConfig(serverStoreConfig);

  // Override local de prévia do Admin (se existir)
  try {
    const localOverrideRaw = localStorage.getItem('loja_tete_admin_override');
    if (localOverrideRaw) {
      storeConfig = mergeConfig(serverStoreConfig, JSON.parse(localOverrideRaw));
      if (adminPreviewBadge) adminPreviewBadge.hidden = false;
    } else if (adminPreviewBadge) {
      adminPreviewBadge.hidden = true;
    }
  } catch {
    // ignore
  }

  const oldPhone = localStorage.getItem('store_whatsapp');
  if (oldPhone && LEGACY_WHATSAPPS.has(oldPhone)) {
    localStorage.removeItem('store_whatsapp');
  }
}

function applyAdminVisibility() {
  if (adminToolbar) adminToolbar.hidden = !isAdminMode;
  if (openSettingsBtn) openSettingsBtn.hidden = !isAdminMode;
  if (rateBadgePill) {
    rateBadgePill.classList.toggle('readonly-rate', !isAdminMode);
    rateBadgePill.title = isAdminMode
      ? 'Clique para ajustar a cotação do dólar (Modo Admin)'
      : 'Cotação do dólar aplicada';
  }
  updateCloudStatusUI();
}

function updateCloudStatusUI() {
  if (!adminCloudStatus) return;
  if (cloudConfigState.cloudEnabled) {
    adminCloudStatus.textContent = cloudConfigState.source === 'cloud' ? 'Nuvem Ativa' : 'Pronto para Nuvem';
    adminCloudStatus.classList.add('online');
  } else {
    adminCloudStatus.textContent = 'Modo Arquivo (JSON)';
    adminCloudStatus.classList.remove('online');
  }
}

function applyPromoBanner() {
  if (!promoTopBanner || !promoTopBannerText) return;
  const text = (storeConfig.promoBanner || '').trim();
  if (text) {
    promoTopBannerText.textContent = text;
    promoTopBanner.hidden = false;
  } else {
    promoTopBanner.hidden = true;
  }
}

function updateDynamicPriceLabels() {
  const chipMap = {
    fan: getBaseTypePriceUSD('fan'),
    player: getBaseTypePriceUSD('player'),
    retro: getBaseTypePriceUSD('retro'),
    kids: getBaseTypePriceUSD('kids'),
    long_sleeve: getBaseTypePriceUSD('long_sleeve'),
    training: getBaseTypePriceUSD('training_kit')
  };
  Object.entries(chipMap).forEach(([filterKey, price]) => {
    const chip = document.querySelector(`.chip[data-filter="${filterKey}"]`);
    if (chip) {
      chip.textContent = chip.textContent.replace(/\(\$\d+(?:\.\d+)?\)/, `($${formatUsdShort(price)})`);
    }
  });
}

// === Cotação Automática (/api/rate) ===
async function fetchLiveExchangeRate(showFeedback = false) {
  if (!storeConfig.autoRate && !showFeedback) return;
  try {
    const spread = Number(storeConfig.rateSpread ?? 0.25);
    const res = await fetch(`/api/rate?spread=${encodeURIComponent(spread.toFixed(2))}`);
    if (!res.ok) return;
    const data = await res.json();
    const rate = parseFloat(data?.rate);
    if (Number.isFinite(rate) && rate > 1) {
      storeConfig.exchangeRate = rate;
      if (storeExchangeRateInput) storeExchangeRateInput.value = rate.toFixed(2);
      if (adminRateLiveInfo && data.baseRate) {
        adminRateLiveInfo.textContent = `Dólar comercial (${data.source}): R$ ${Number(data.baseRate).toFixed(2).replace('.', ',')} + spread R$ ${Number(data.spread || 0).toFixed(2).replace('.', ',')} = R$ ${rate.toFixed(2).replace('.', ',')}`;
      }
      updateHeaderRate();
      updateProfitSimulator();
      if (allProducts.length > 0) {
        renderFeaturedCarousel();
        renderProducts();
      }
      renderCart();
      if (showFeedback) {
        showToast(`Dólar atualizado: 1 USD = R$ ${rate.toFixed(2).replace('.', ',')}`);
      }
    }
  } catch {
    if (showFeedback) showToast('Não foi possível consultar o dólar agora.');
  }
}

// === Painel Admin: Geral, Preços, Cupons, Simulador de Lucro, Pedidos, Nuvem ===
function populateAdminForm() {
  if (storeNameInput) storeNameInput.value = storeConfig.name;
  if (storePhoneInput) storePhoneInput.value = storeConfig.phone;
  if (storeExchangeRateInput) storeExchangeRateInput.value = storeConfig.exchangeRate.toFixed(2);
  if (storeRateSpreadInput) storeRateSpreadInput.value = Number(storeConfig.rateSpread ?? 0.25).toFixed(2);
  if (storeAutoRateCheckbox) storeAutoRateCheckbox.checked = Boolean(storeConfig.autoRate);
  if (storePromoBannerInput) storePromoBannerInput.value = storeConfig.promoBanner || '';

  Object.entries(storeConfig.prices).forEach(([k, val]) => {
    const el = document.getElementById(`price-${k}`);
    if (el) el.value = Number(val).toFixed(2);
  });

  Object.entries(storeConfig.addons).forEach(([k, val]) => {
    const el = document.getElementById(`addon-price-${k}`);
    if (el) el.value = Number(val).toFixed(2);
  });

  const s3 = document.getElementById('surcharge-3xl');
  const s4 = document.getElementById('surcharge-4xl');
  if (s3) s3.value = Number(storeConfig.sizeSurcharges['3XL'] ?? 2).toFixed(2);
  if (s4) s4.value = Number(storeConfig.sizeSurcharges['4XL'] ?? 2).toFixed(2);

  ['1', '2', '3', '4'].forEach(k => {
    const el = document.getElementById(`ship-${k}`);
    if (el) el.value = Number(storeConfig.shipping[k] ?? 0).toFixed(2);
  });
  const freeMinEl = document.getElementById('ship-free-min');
  if (freeMinEl) freeMinEl.value = String(getFreeShippingMinPieces());

  if (simSellUsd) simSellUsd.value = getBaseTypePriceUSD('fan').toFixed(2);
  if (simCostUsd) simCostUsd.value = Number(storeConfig.costUsd?.fan ?? 6.00).toFixed(2);

  renderAdminCouponsList();
  updateProfitSimulator();
  renderAdminOrders();
  updateCloudStatusUI();
  updateHeaderRate();
}

function renderAdminCouponsList() {
  if (!adminCouponsList) return;
  const coupons = storeConfig.coupons || [];
  if (coupons.length === 0) {
    adminCouponsList.innerHTML = '<div class="admin-coupon-row"><span>Nenhum cupom cadastrado.</span></div>';
    return;
  }
  adminCouponsList.innerHTML = coupons.map((c, idx) => `
    <div class="admin-coupon-row">
      <div>
        <strong>${escapeHtml(c.code)}</strong> —
        ${c.type === 'percent' ? `${c.value}% OFF` : `$${Number(c.value).toFixed(2)} OFF`}
        (mín. ${c.minPieces} un.)
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <button type="button" class="btn-mini-action btn-toggle-coupon" data-idx="${idx}">${c.active ? 'Ativo' : 'Pausado'}</button>
        <button type="button" class="btn-remove-item btn-delete-coupon" data-idx="${idx}" aria-label="Excluir cupom"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button>
      </div>
    </div>
  `).join('');
}

function updateProfitSimulator() {
  if (!simProfitResult) return;
  const cost = Math.max(0, parseFloat(simCostUsd?.value) || 0);
  const sell = Math.max(0, parseFloat(simSellUsd?.value) || 0);
  const qty = Math.max(1, parseInt(simQty?.value, 10) || 1);
  const rate = storeConfig.exchangeRate || 5.80;

  const profitUnitUSD = sell - cost;
  const profitUnitBRL = profitUnitUSD * rate;
  const totalProfitBRL = profitUnitBRL * qty;
  const marginPct = sell > 0 ? (profitUnitUSD / sell) * 100 : 0;

  simProfitResult.innerHTML = `
    <strong>Lucro por peça:</strong> $${profitUnitUSD.toFixed(2)} USD (≈ <strong>R$ ${profitUnitBRL.toFixed(2).replace('.', ',')}</strong> | Margem ${marginPct.toFixed(1)}%)<br>
    <strong>Lucro estimado (${qty} peças):</strong> <strong>R$ ${totalProfitBRL.toFixed(2).replace('.', ',')}</strong> (câmbio R$ ${rate.toFixed(2).replace('.', ',')})
  `;
}

function readAdminFormToConfig() {
  let cleanPhone = (storePhoneInput ? storePhoneInput.value : '').replace(/\D/g, '');
  if (cleanPhone && !cleanPhone.startsWith('55') && cleanPhone.length <= 11) {
    cleanPhone = '55' + cleanPhone;
  }

  const next = deepCloneConfig(storeConfig);
  next.name = (storeNameInput?.value || '').trim() || 'Loja Tetê';
  next.phone = cleanPhone.length >= 10 ? cleanPhone : DEFAULT_WHATSAPP;
  next.exchangeRate = Math.max(1, parseFloat(storeExchangeRateInput?.value) || 5.80);
  next.rateSpread = Math.max(0, Math.min(5, parseFloat(storeRateSpreadInput?.value) || 0));
  next.autoRate = storeAutoRateCheckbox ? storeAutoRateCheckbox.checked : true;
  next.promoBanner = (storePromoBannerInput?.value || '').trim();

  Object.keys(next.prices).forEach(k => {
    const el = document.getElementById(`price-${k}`);
    const v = parseFloat(el?.value);
    if (Number.isFinite(v) && v > 0) next.prices[k] = Number(v.toFixed(2));
  });

  Object.keys(next.addons).forEach(k => {
    const el = document.getElementById(`addon-price-${k}`);
    const v = parseFloat(el?.value);
    if (Number.isFinite(v) && v >= 0) next.addons[k] = Number(v.toFixed(2));
  });

  const v3 = parseFloat(document.getElementById('surcharge-3xl')?.value);
  const v4 = parseFloat(document.getElementById('surcharge-4xl')?.value);
  if (Number.isFinite(v3) && v3 >= 0) next.sizeSurcharges['3XL'] = Number(v3.toFixed(2));
  if (Number.isFinite(v4) && v4 >= 0) next.sizeSurcharges['4XL'] = Number(v4.toFixed(2));

  ['1', '2', '3', '4'].forEach(k => {
    const el = document.getElementById(`ship-${k}`);
    const v = parseFloat(el?.value);
    if (Number.isFinite(v) && v >= 0) next.shipping[k] = Number(v.toFixed(2));
  });
  const freeMin = parseInt(document.getElementById('ship-free-min')?.value, 10);
  if (Number.isFinite(freeMin) && freeMin >= 1) next.shipping.freeMinPieces = freeMin;

  return next;
}

function updateHeaderRate() {
  if (headerRateDisplay) {
    headerRateDisplay.textContent = storeConfig.exchangeRate.toFixed(2).replace('.', ',');
  }
  if (cartExchangeRate) {
    cartExchangeRate.textContent = `1 USD = R$ ${storeConfig.exchangeRate.toFixed(2).replace('.', ',')}`;
  }
}

function persistLocalAdminOverride() {
  try {
    localStorage.setItem('loja_tete_admin_override', JSON.stringify(storeConfig));
    if (adminPreviewBadge) adminPreviewBadge.hidden = false;
  } catch {
    // ignore
  }
}

function saveStoreConfig(e) {
  e.preventDefault();
  storeConfig = readAdminFormToConfig();
  persistLocalAdminOverride();

  cart = cart.map(item => {
    const unitUSD = getCartItemUnitPriceUSD(item);
    return {
      ...item,
      sizeSurcharge: getSizeSurchargeUSD(item.size),
      price_usd: unitUSD,
      price_brl: unitUSD * storeConfig.exchangeRate
    };
  });
  saveCartToStorage();

  updateHeaderRate();
  applyPromoBanner();
  updateDynamicPriceLabels();
  closeModal(modalSettings);
  showToast(`Configurações salvas! Dólar: R$ ${storeConfig.exchangeRate.toFixed(2).replace('.', ',')}`);
  renderFeaturedCarousel();
  applyFilters();
  renderCart();

  if (storeConfig.autoRate) {
    fetchLiveExchangeRate();
  }
}

async function publishConfigToCloud() {
  const password = (adminPasswordInput?.value || '').trim();
  if (cloudConfigState.passwordProtected && !password) {
    showToast('Digite a senha de administrador primeiro.');
    adminPasswordInput?.focus();
    return;
  }

  const cfg = readAdminFormToConfig();
  storeConfig = cfg;

  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(password ? { 'Authorization': `Bearer ${password}` } : {})
      },
      body: JSON.stringify({ config: cfg })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error || 'Falha ao publicar na nuvem.');
      return;
    }

    localStorage.removeItem('loja_tete_admin_override');
    serverStoreConfig = deepCloneConfig(cfg);
    if (adminPreviewBadge) adminPreviewBadge.hidden = true;
    cloudConfigState.source = data.source || 'cloud';
    updateCloudStatusUI();
    applyPromoBanner();
    updateDynamicPriceLabels();
    renderFeaturedCarousel();
    applyFilters();
    renderCart();
    showToast('Publicado na nuvem! Todos os clientes já veem as mudanças.');
  } catch {
    showToast('Erro de conexão ao publicar na nuvem.');
  }
}

function exportStoreConfigJson() {
  const cfg = modalSettings && modalSettings.classList.contains('active')
    ? readAdminFormToConfig()
    : storeConfig;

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

function resetStoreConfigToServer() {
  localStorage.removeItem('loja_tete_admin_override');
  storeConfig = deepCloneConfig(serverStoreConfig);
  if (adminPreviewBadge) adminPreviewBadge.hidden = true;
  populateAdminForm();
  applyPromoBanner();
  updateDynamicPriceLabels();
  renderFeaturedCarousel();
  applyFilters();
  renderCart();
  showToast('Configurações restauradas para o padrão do servidor.');
}

function exitAdminMode() {
  sessionStorage.removeItem('loja_admin_mode');
  isAdminMode = false;
  applyAdminVisibility();
  closeModal(modalSettings);
  const url = new URL(window.location.href);
  url.searchParams.delete('admin');
  window.history.replaceState({}, '', url.toString());
  applyFilters();
  showToast('Modo Admin encerrado.');
}

// === Histórico de Pedidos (Local + Nuvem /api/orders) ===
function loadLocalOrders() {
  try {
    const raw = localStorage.getItem('loja_tete_orders_history');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) ordersHistory = parsed;
    }
  } catch {
    ordersHistory = [];
  }
}

function saveLocalOrder(record) {
  ordersHistory.unshift(record);
  ordersHistory = ordersHistory.slice(0, 100);
  try {
    localStorage.setItem('loja_tete_orders_history', JSON.stringify(ordersHistory));
  } catch {
    // ignore
  }
}

async function logOrderToServer(record) {
  saveLocalOrder(record);
  try {
    await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record)
    });
  } catch {
    // non-blocking
  }
}

async function fetchCloudOrders() {
  const password = (adminPasswordInput?.value || '').trim();
  try {
    const res = await fetch('/api/orders', {
      headers: password ? { 'Authorization': `Bearer ${password}` } : {}
    });
    if (!res.ok) {
      if (res.status === 401) showToast('Informe a senha na aba Nuvem para carregar pedidos da nuvem.');
      return;
    }
    const data = await res.json();
    if (Array.isArray(data.orders) && data.orders.length > 0) {
      ordersHistory = data.orders;
      renderAdminOrders();
      showToast(`${data.orders.length} pedidos carregados.`);
    } else {
      renderAdminOrders();
    }
  } catch {
    renderAdminOrders();
  }
}

function renderAdminOrders() {
  if (!adminOrdersList || !adminOrdersSummary) return;
  const totalOrders = ordersHistory.length;
  const totalBRL = ordersHistory.reduce((acc, o) => acc + (Number(o.totalBRL) || 0), 0);
  const totalPieces = ordersHistory.reduce((acc, o) => acc + (Number(o.pieces) || 0), 0);

  adminOrdersSummary.innerHTML = `
    <span>Pedidos: ${totalOrders}</span>
    <span>• Peças: ${totalPieces}</span>
    <span>• Volume: R$ ${totalBRL.toFixed(2).replace('.', ',')}</span>
  `;

  if (totalOrders === 0) {
    adminOrdersList.innerHTML = '<div class="admin-order-row"><span>Nenhum pedido registrado ainda.</span></div>';
    return;
  }

  adminOrdersList.innerHTML = ordersHistory.slice(0, 30).map(o => {
    const dt = o.createdAt ? new Date(o.createdAt).toLocaleString('pt-BR') : '';
    return `
      <div class="admin-order-row">
        <div>
          <strong>${escapeHtml(o.orderCode)}</strong> — ${escapeHtml(o.customerName)} (${o.pieces} un.)
          ${o.couponCode ? `<span>[Cupom: ${escapeHtml(o.couponCode)}]</span>` : ''}
          <div style="color:var(--text-muted); font-size:11px;">${escapeHtml(dt)}</div>
        </div>
        <div style="text-align:right;">
          <strong>R$ ${Number(o.totalBRL || 0).toFixed(2).replace('.', ',')}</strong>
          <div style="color:var(--text-muted); font-size:11px;">$${Number(o.totalUSD || 0).toFixed(2)} USD</div>
        </div>
      </div>
    `;
  }).join('');
}

function exportOrdersCsv() {
  if (ordersHistory.length === 0) {
    showToast('Nenhum pedido para exportar.');
    return;
  }
  const headers = ['Codigo', 'Data', 'Cliente', 'Endereco', 'Pecas', 'Cupom', 'TotalUSD', 'TotalBRL', 'Canal', 'Itens'];
  const rows = ordersHistory.map(o => [
    o.orderCode, o.createdAt, o.customerName, o.customerAddress || '',
    o.pieces, o.couponCode || '', Number(o.totalUSD || 0).toFixed(2),
    Number(o.totalBRL || 0).toFixed(2), o.channel || 'whatsapp', (o.itemsSummary || '').replace(/\n/g, ' | ')
  ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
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

// === Controle de Vitrine no Admin (Destacar / Ocultar Produto) ===
function toggleFeaturedProduct(productId) {
  const idStr = String(productId);
  const idx = storeConfig.featuredIds.indexOf(idStr);
  if (idx > -1) {
    storeConfig.featuredIds.splice(idx, 1);
    showToast('Removido dos Destaques.');
  } else {
    storeConfig.featuredIds.unshift(idStr);
    showToast('Marcado como Destaque!');
  }
  persistLocalAdminOverride();
  renderFeaturedCarousel();
  renderProducts();
}

function toggleHiddenProduct(productId) {
  const idStr = String(productId);
  const idx = storeConfig.hiddenIds.indexOf(idStr);
  if (idx > -1) {
    storeConfig.hiddenIds.splice(idx, 1);
    showToast('Produto visível novamente.');
  } else {
    storeConfig.hiddenIds.push(idStr);
    showToast('Produto ocultado para visitantes.');
  }
  persistLocalAdminOverride();
  renderFeaturedCarousel();
  applyFilters();
}

// === Vitrine de Destaques ===
function renderFeaturedCarousel() {
  if (!featuredSection || !featuredTrack || allProducts.length === 0) return;

  const hiddenSet = new Set(storeConfig.hiddenIds || []);
  let featuredList = [];

  if (Array.isArray(storeConfig.featuredIds) && storeConfig.featuredIds.length > 0) {
    featuredList = storeConfig.featuredIds
      .map(id => allProducts.find(p => String(p.id) === String(id)))
      .filter(p => p && !hiddenSet.has(String(p.id)));
  }

  if (featuredList.length < 8) {
    const usedIds = new Set(featuredList.map(p => String(p.id)));
    for (const term of DEFAULT_FEATURED_TERMS) {
      const found = allProducts.find(p => {
        const idStr = String(p.id);
        if (usedIds.has(idStr) || hiddenSet.has(idStr)) return false;
        const hay = normalizeText(`${p.model || ''} ${p.title || ''}`);
        return hay.includes(term);
      });
      if (found) {
        usedIds.add(String(found.id));
        featuredList.push(found);
      }
      if (featuredList.length >= 10) break;
    }
  }

  if (featuredList.length === 0) {
    featuredSection.hidden = true;
    return;
  }

  featuredSection.hidden = false;
  featuredTrack.innerHTML = featuredList.map(prod => {
    const prodId = String(prod.id);
    const priceUSD = getBaseTypePriceUSD(prod.item_type || 'fan');
    const priceBRL = priceUSD * storeConfig.exchangeRate;
    const imgSrc = prod.image
      ? `/proxy-img?url=${encodeURIComponent(prod.image)}`
      : 'https://placehold.co/300x300?text=Camisa';
    const title = prod.model || prod.title || 'Camisa';
    return `
      <button type="button" class="featured-card" data-featured-id="${escapeHtml(prodId)}">
        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
             onerror="this.onerror=null; this.src='https://placehold.co/300x300?text=Sem+Foto';">
        <div class="featured-card-body">
          <div class="featured-card-title">${escapeHtml(title)}</div>
          <div class="featured-card-price">$${priceUSD.toFixed(2)} • R$ ${priceBRL.toFixed(2).replace('.', ',')}</div>
        </div>
      </button>
    `;
  }).join('');
}

// === Galeria Completa do Álbum (/api/yupoo-album) ===
function renderLightboxCurrent() {
  if (!lightboxImg || galleryImages.length === 0) return;
  const currentUrl = galleryImages[galleryIndex];
  lightboxImg.src = currentUrl;
  if (lightboxCounter) {
    lightboxCounter.textContent = `${galleryIndex + 1} / ${galleryImages.length}`;
  }
  const hasMultiple = galleryImages.length > 1;
  if (lightboxPrevBtn) lightboxPrevBtn.hidden = !hasMultiple;
  if (lightboxNextBtn) lightboxNextBtn.hidden = !hasMultiple;

  if (lightboxThumbs) {
    if (!hasMultiple) {
      lightboxThumbs.hidden = true;
      lightboxThumbs.innerHTML = '';
    } else {
      lightboxThumbs.hidden = false;
      lightboxThumbs.innerHTML = galleryImages.map((src, idx) => `
        <img src="${escapeHtml(src)}" alt="Foto ${idx + 1}" class="lightbox-thumb ${idx === galleryIndex ? 'active' : ''}" data-thumb-idx="${idx}" referrerpolicy="no-referrer">
      `).join('');
    }
  }
}

async function openProductGallery(product, fallbackSrc, triggerEl) {
  if (!modalLightbox || !lightboxImg) return;
  const caption = product ? (product.model || product.title) : '';
  galleryImages = [fallbackSrc];
  galleryIndex = 0;

  if (lightboxCaption) lightboxCaption.textContent = caption;
  renderLightboxCurrent();
  openModal(modalLightbox, triggerEl);

  if (product && product.yupoo_url) {
    if (lightboxCounter) lightboxCounter.textContent = t('loadingGallery');
    try {
      const res = await fetch(`/api/yupoo-album?url=${encodeURIComponent(product.yupoo_url)}`);
      if (!res.ok) throw new Error('album err');
      const data = await res.json();
      if (Array.isArray(data.images) && data.images.length > 0) {
        const proxied = data.images.map(u => `/proxy-img?url=${encodeURIComponent(u)}`);
        // Mantém a capa como primeira se não estiver na lista
        galleryImages = proxied;
        galleryIndex = 0;
        if (modalLightbox.classList.contains('active')) {
          renderLightboxCurrent();
        }
        return;
      }
    } catch {
      // fallback para imagem única
    }
    if (modalLightbox.classList.contains('active')) {
      renderLightboxCurrent();
    }
  }
}

function stepGallery(delta) {
  if (galleryImages.length <= 1) return;
  galleryIndex = (galleryIndex + delta + galleryImages.length) % galleryImages.length;
  renderLightboxCurrent();
}

// === Microinteração: Pulse no Badge do Carrinho ===
function pulseCartBadges() {
  [cartBadge, mobileBadge].forEach(el => {
    if (!el) return;
    el.classList.remove('badge-pulse');
    void el.offsetWidth;
    el.classList.add('badge-pulse');
  });
}

// === Avaliações Dinâmicas (editáveis no /admin) ===
function renderReviews() {
  if (!reviewsGridEl) return;
  const list = Array.isArray(storeConfig.reviews) && storeConfig.reviews.length > 0
    ? storeConfig.reviews
    : DEFAULT_STORE_CONFIG.reviews;

  reviewsGridEl.innerHTML = list.map(r => {
    const stars = '★'.repeat(Math.max(1, Math.min(5, r.rating || 5))) + '☆'.repeat(5 - Math.max(1, Math.min(5, r.rating || 5)));
    const safePhoto = r.photoUrl ? safeExternalUrl(r.photoUrl) : '#';
    const photoHtml = (r.photoUrl && safePhoto !== '#')
      ? `<img src="${escapeHtml(safePhoto)}" alt="Entrega real - ${escapeHtml(r.name)}" class="review-photo" loading="lazy" referrerpolicy="no-referrer">`
      : '';
    return `
      <article class="review-card">
        ${photoHtml}
        <div class="review-stars" aria-label="${r.rating || 5} de 5 estrelas">${stars}</div>
        <p>"${escapeHtml(r.text)}"</p>
        <div class="review-author"><strong>${escapeHtml(r.name)}</strong>${r.city ? ` • ${escapeHtml(r.city)}` : ''} <span class="verified-buy">Compra verificada</span></div>
      </article>
    `;
  }).join('');
}

// === Vistos Recentemente (localStorage) ===
function loadRecentlyViewed() {
  try {
    const raw = localStorage.getItem('loja_tete_recently_viewed');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) recentlyViewedIds = parsed.map(String).slice(0, 10);
    }
  } catch {
    recentlyViewedIds = [];
  }
  renderRecentlyViewed();
}

function recordRecentlyViewed(productId) {
  const idStr = String(productId);
  recentlyViewedIds = [idStr, ...recentlyViewedIds.filter(id => id !== idStr)].slice(0, 10);
  try {
    localStorage.setItem('loja_tete_recently_viewed', JSON.stringify(recentlyViewedIds));
  } catch {
    // ignore
  }
  renderRecentlyViewed();
}

function renderRecentlyViewed() {
  if (!recentlyViewedSection || !recentlyViewedTrack || allProducts.length === 0) return;
  const hiddenSet = new Set(storeConfig.hiddenIds || []);
  const items = recentlyViewedIds
    .map(id => allProducts.find(p => String(p.id) === id))
    .filter(p => p && !hiddenSet.has(String(p.id)));

  if (items.length === 0) {
    recentlyViewedSection.hidden = true;
    return;
  }

  recentlyViewedSection.hidden = false;
  recentlyViewedTrack.innerHTML = items.map(prod => {
    const prodId = String(prod.id);
    const priceUSD = getBaseTypePriceUSD(prod.item_type || 'fan');
    const priceBRL = priceUSD * storeConfig.exchangeRate;
    const imgSrc = prod.image
      ? `/proxy-img?url=${encodeURIComponent(prod.image)}`
      : 'https://placehold.co/300x300?text=Camisa';
    const title = prod.model || prod.title || 'Camisa';
    return `
      <button type="button" class="featured-card" data-recent-id="${escapeHtml(prodId)}">
        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
             onerror="this.onerror=null; this.src='https://placehold.co/300x300?text=Sem+Foto';">
        <div class="featured-card-body">
          <div class="featured-card-title">${escapeHtml(title)}</div>
          <div class="featured-card-price">R$ ${priceBRL.toFixed(2).replace('.', ',')} • $${priceUSD.toFixed(2)}</div>
        </div>
      </button>
    `;
  }).join('');
}

// === Upsell Inteligente no Drawer do Carrinho ===
function renderCartUpsell(totalPieces) {
  if (!cartUpsellBox || !cartUpsellList || !cartUpsellTitle) return;
  const freeMin = getFreeShippingMinPieces();
  const remaining = freeMin - totalPieces;

  if (remaining <= 0 || remaining > 2 || allProducts.length === 0) {
    cartUpsellBox.hidden = true;
    return;
  }

  const inCartIds = new Set(cart.map(c => String(c.id)));
  const hiddenSet = new Set(storeConfig.hiddenIds || []);
  const pool = [];

  // Prioriza favoritos que ainda não estão no carrinho, depois vistos recentemente, depois catálogo
  for (const favId of favorites) {
    if (!inCartIds.has(favId) && !hiddenSet.has(favId)) {
      const p = allProducts.find(item => String(item.id) === favId);
      if (p) pool.push(p);
    }
  }
  for (const recId of recentlyViewedIds) {
    if (pool.length >= 2) break;
    if (!inCartIds.has(recId) && !hiddenSet.has(recId) && !pool.some(x => String(x.id) === recId)) {
      const p = allProducts.find(item => String(item.id) === recId);
      if (p) pool.push(p);
    }
  }
  for (const p of allProducts) {
    if (pool.length >= 2) break;
    const idStr = String(p.id);
    if (!inCartIds.has(idStr) && !hiddenSet.has(idStr) && !pool.some(x => String(x.id) === idStr)) {
      pool.push(p);
    }
  }

  if (pool.length === 0) {
    cartUpsellBox.hidden = true;
    return;
  }

  cartUpsellTitle.textContent = remaining === 1
    ? 'Adicione +1 peça e ganhe Frete Grátis!'
    : `Faltam só ${remaining} peças para Frete Grátis!`;

  cartUpsellList.innerHTML = pool.slice(0, 2).map(prod => {
    const idStr = String(prod.id);
    const usd = getBaseTypePriceUSD(prod.item_type || 'fan');
    const brl = (usd * storeConfig.exchangeRate).toFixed(2).replace('.', ',');
    const imgSrc = prod.image ? `/proxy-img?url=${encodeURIComponent(prod.image)}` : 'https://placehold.co/80x80?text=Camisa';
    const title = prod.model || prod.title || 'Camisa';
    return `
      <div class="upsell-item">
        <img src="${escapeHtml(imgSrc)}" alt="" referrerpolicy="no-referrer">
        <div class="upsell-info">
          <div class="upsell-title">${escapeHtml(title)}</div>
          <div class="upsell-price">R$ ${brl} ($${usd.toFixed(2)})</div>
        </div>
        <button type="button" class="btn-upsell-open" data-upsell-id="${escapeHtml(idStr)}">Escolher</button>
      </div>
    `;
  }).join('');
  cartUpsellBox.hidden = false;
}

// === Bottom Sheet de Produto (Experiência Mobile Estilo App) ===
function renderSheetGallery() {
  if (!sheetMainImg || sheetGalleryImages.length === 0) return;
  sheetMainImg.src = sheetGalleryImages[sheetGalleryIndex];
  if (sheetGalCounter) {
    sheetGalCounter.textContent = `${sheetGalleryIndex + 1} / ${sheetGalleryImages.length}`;
  }
  const hasMany = sheetGalleryImages.length > 1;
  if (sheetGalPrev) sheetGalPrev.hidden = !hasMany;
  if (sheetGalNext) sheetGalNext.hidden = !hasMany;

  if (sheetThumbs) {
    if (!hasMany) {
      sheetThumbs.hidden = true;
      sheetThumbs.innerHTML = '';
    } else {
      sheetThumbs.hidden = false;
      sheetThumbs.innerHTML = sheetGalleryImages.map((src, idx) => `
        <img src="${escapeHtml(src)}" alt="Foto ${idx + 1}" class="sheet-thumb ${idx === sheetGalleryIndex ? 'active' : ''}" data-sheet-thumb="${idx}" referrerpolicy="no-referrer">
      `).join('');
    }
  }
}

function stepSheetGallery(delta) {
  if (sheetGalleryImages.length <= 1) return;
  sheetGalleryIndex = (sheetGalleryIndex + delta + sheetGalleryImages.length) % sheetGalleryImages.length;
  renderSheetGallery();
}

function calculateSheetPrice() {
  const typeKey = sheetTypeSelect ? sheetTypeSelect.value : 'fan';
  const qty = Math.max(1, parseInt(sheetQtyInput?.value || '1', 10) || 1);

  let unitUSD = getBaseTypePriceUSD(typeKey);
  const sizeSurcharge = getSizeSurchargeUSD(sheetSelectedSize);
  unitUSD += sizeSurcharge;

  let addonsSum = 0;
  if (sheetAddonPerso?.checked) addonsSum += getAddonPriceUSD('personalization');
  if (sheetAddonPatch?.checked) addonsSum += getAddonPriceUSD('patch');
  if (sheetAddonSponsor?.checked) addonsSum += getAddonPriceUSD('full_sponsor');
  unitUSD += addonsSum;

  const totalUSD = unitUSD * qty;
  const totalBRL = totalUSD * storeConfig.exchangeRate;

  if (sheetPriceBrl) sheetPriceBrl.textContent = `R$ ${(unitUSD * storeConfig.exchangeRate).toFixed(2).replace('.', ',')}`;
  if (sheetPriceUsd) sheetPriceUsd.textContent = `$ ${unitUSD.toFixed(2)} USD`;
  if (sheetSurchargeBadge) {
    const extra = sizeSurcharge + addonsSum;
    if (extra > 0) {
      sheetSurchargeBadge.textContent = `(+$${formatUsdShort(extra)})`;
      sheetSurchargeBadge.style.display = 'inline-block';
    } else {
      sheetSurchargeBadge.style.display = 'none';
    }
  }
  if (sheetCtaText) {
    sheetCtaText.textContent = `${t('addToCart')} • R$ ${totalBRL.toFixed(2).replace('.', ',')}`;
  }
  return { unitUSD, unitBRL: unitUSD * storeConfig.exchangeRate, sizeSurcharge };
}

async function openProductSheet(productId, triggerEl = null) {
  const prod = allProducts.find(p => String(p.id) === String(productId));
  if (!prod || !modalProductSheet) return;

  activeSheetProduct = prod;
  sheetSelectedSize = 'P (S)';
  recordRecentlyViewed(prod.id);

  const title = prod.model || prod.title || 'Camisa';
  if (sheetProductTitle) sheetProductTitle.textContent = title;

  // Popula tipos
  if (sheetTypeSelect) {
    const defaultType = prod.item_type || 'fan';
    const typeKeys = Object.keys(storeConfig.prices);
    sheetTypeSelect.innerHTML = typeKeys.map(k =>
      `<option value="${k}" ${k === defaultType ? 'selected' : ''}>${escapeHtml(getTypeLabel(k))}</option>`
    ).join('');
  }

  // Popula pills de tamanho (fáceis de tocar no celular)
  if (sheetSizePills) {
    sheetSizePills.innerHTML = BASE_SIZES.map(s => `
      <button type="button" class="size-pill-btn ${s === sheetSelectedSize ? 'active' : ''}" role="radio" aria-checked="${s === sheetSelectedSize}" data-sheet-size="${escapeHtml(s)}">
        ${escapeHtml(getSizeLabel(s))}
      </button>
    `).join('');
  }

  // Atualiza rótulos de adicionais com preços dinâmicos
  const pLbl = document.getElementById('sheet-addon-perso-lbl');
  const ptLbl = document.getElementById('sheet-addon-patch-lbl');
  const spLbl = document.getElementById('sheet-addon-sponsor-lbl');
  if (pLbl) pLbl.textContent = t('optPersonalization').replace(/\(\+\d+(?:\.\d+)?\$\)/, `(+${formatUsdShort(getAddonPriceUSD('personalization'))}$)`);
  if (ptLbl) ptLbl.textContent = t('optPatch').replace(/\(\+\d+(?:\.\d+)?\$\)/, `(+${formatUsdShort(getAddonPriceUSD('patch'))}$)`);
  if (spLbl) spLbl.textContent = t('optFullSponsor').replace(/\(\+\d+(?:\.\d+)?\$\)/, `(+${formatUsdShort(getAddonPriceUSD('full_sponsor'))}$)`);

  // Reseta adicionais & quantidade
  if (sheetAddonPerso) sheetAddonPerso.checked = false;
  if (sheetAddonPatch) sheetAddonPatch.checked = false;
  if (sheetAddonSponsor) sheetAddonSponsor.checked = false;
  if (sheetPersoInputs) sheetPersoInputs.hidden = true;
  if (sheetPatchInputs) sheetPatchInputs.hidden = true;
  if (sheetCustomName) sheetCustomName.value = '';
  if (sheetCustomNumber) sheetCustomNumber.value = '';
  if (sheetCustomPatch) sheetCustomPatch.value = '';
  if (sheetAddonsBody) sheetAddonsBody.hidden = true;
  if (sheetAddonsToggle) sheetAddonsToggle.setAttribute('aria-expanded', 'false');
  if (sheetAddonsChevron) sheetAddonsChevron.className = 'fa-solid fa-chevron-down';
  if (sheetQtyInput) sheetQtyInput.value = '1';

  // Galeria inicial com capa
  const coverSrc = prod.image
    ? `/proxy-img?url=${encodeURIComponent(prod.image)}`
    : 'https://placehold.co/400x400?text=Camisa+Futebol';
  sheetGalleryImages = [coverSrc];
  sheetGalleryIndex = 0;
  renderSheetGallery();
  calculateSheetPrice();

  // Rola o corpo do sheet para o topo
  const bodyEl = modalProductSheet.querySelector('.sheet-body');
  if (bodyEl) bodyEl.scrollTop = 0;

  openModal(modalProductSheet, triggerEl);

  // Carrega fotos extras do álbum Yupoo em segundo plano
  if (prod.yupoo_url) {
    try {
      const res = await fetch(`/api/yupoo-album?url=${encodeURIComponent(prod.yupoo_url)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.images) && data.images.length > 0 && activeSheetProduct && String(activeSheetProduct.id) === String(prod.id)) {
          sheetGalleryImages = data.images.map(u => `/proxy-img?url=${encodeURIComponent(u)}`);
          sheetGalleryIndex = 0;
          if (modalProductSheet.classList.contains('active')) {
            renderSheetGallery();
          }
        }
      }
    } catch {
      // mantém capa
    }
  }
}

function addSheetProductToCart() {
  if (!activeSheetProduct) return;
  const prod = activeSheetProduct;
  const typeKey = sheetTypeSelect ? sheetTypeSelect.value : (prod.item_type || 'fan');
  const selectedSize = sheetSelectedSize || 'P (S)';
  const quantity = Math.max(1, parseInt(sheetQtyInput?.value || '1', 10) || 1);

  const hasPerso = Boolean(sheetAddonPerso?.checked);
  const hasPatch = Boolean(sheetAddonPatch?.checked);
  const hasSponsor = Boolean(sheetAddonSponsor?.checked);
  const customName = hasPerso ? (sheetCustomName?.value.trim() || '') : '';
  const customNumber = hasPerso ? (sheetCustomNumber?.value.trim() || '') : '';
  const customPatch = hasPatch ? (sheetCustomPatch?.value.trim() || 'Padrão') : '';

  const { unitUSD, unitBRL, sizeSurcharge } = calculateSheetPrice();
  const customKey = `${typeKey}|${selectedSize}|${hasPerso ? `${customName}:${customNumber}` : ''}|${hasPatch ? customPatch : ''}|${hasSponsor}`;

  const existingIndex = cart.findIndex(item =>
    String(item.id) === String(prod.id) && item.customKey === customKey
  );

  if (existingIndex > -1) {
    cart[existingIndex].quantity += quantity;
  } else {
    cart.push({
      id: prod.id,
      model: prod.model || prod.title,
      typeKey,
      size: selectedSize,
      sizeSurcharge,
      hasPerso,
      customName,
      customNumber,
      hasPatch,
      customPatch,
      hasSponsor,
      price_usd: unitUSD,
      price_brl: unitBRL,
      quantity,
      image: prod.image,
      yupoo_url: prod.yupoo_url,
      customKey
    });
  }

  saveCartToStorage();
  renderCart();
  pulseCartBadges();
  trackEvent('add_to_cart', { type: typeKey, quantity, via: 'mobile_sheet' });
  closeModal(modalProductSheet);
  showToast(`"${prod.model || prod.title} (${getSizeLabel(selectedSize)})" ${t('added')}`);
}

// === Autocomplete de Busca ===
function renderSearchSuggestions(query) {
  if (!searchSuggestions) return;
  const norm = normalizeText(query.trim());
  if (norm.length < 2 || allProducts.length === 0) {
    searchSuggestions.hidden = true;
    searchSuggestions.innerHTML = '';
    return;
  }

  const hiddenSet = new Set(storeConfig.hiddenIds || []);
  const matches = [];
  const seenTitles = new Set();
  for (const p of allProducts) {
    if (!isAdminMode && hiddenSet.has(String(p.id))) continue;
    const label = p.model || p.title || '';
    const normLabel = normalizeText(label);
    if (normLabel.includes(norm) && !seenTitles.has(normLabel)) {
      seenTitles.add(normLabel);
      matches.push(label);
      if (matches.length >= 6) break;
    }
  }

  if (matches.length === 0) {
    searchSuggestions.hidden = true;
    searchSuggestions.innerHTML = '';
    return;
  }

  searchSuggestions.innerHTML = matches.map(m => `
    <button type="button" class="suggestion-item" role="option" data-suggestion="${escapeHtml(m)}">
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true" style="color:var(--text-light); font-size:11px;"></i>
      <span>${escapeHtml(m)}</span>
    </button>
  `).join('');
  searchSuggestions.hidden = false;
}

// === Favoritos ===
function loadFavoritesFromStorage() {
  try {
    const raw = localStorage.getItem('loja_tete_favorites');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) favorites = new Set(parsed.map(String));
    }
  } catch {
    favorites = new Set();
  }
  updateFavoritesBadge();
}

function saveFavoritesToStorage() {
  try {
    localStorage.setItem('loja_tete_favorites', JSON.stringify(Array.from(favorites)));
  } catch {
    // ignore
  }
  updateFavoritesBadge();
}

function updateFavoritesBadge() {
  if (favCountBadge) favCountBadge.textContent = String(favorites.size);
}

function toggleFavorite(productId, btnEl) {
  const idStr = String(productId);
  const added = !favorites.has(idStr);
  if (added) {
    favorites.add(idStr);
    showToast(t('favAdded'));
  } else {
    favorites.delete(idStr);
    showToast(t('favRemoved'));
  }
  saveFavoritesToStorage();

  if (btnEl) {
    btnEl.classList.toggle('is-fav', added);
    btnEl.setAttribute('aria-pressed', String(added));
    const icon = btnEl.querySelector('i');
    if (icon) icon.className = added ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
  }
  if (activeCategory === 'favorites') applyFilters();
}

// === Compartilhar Produto (Deep Link) ===
async function shareProduct(productId) {
  const product = allProducts.find(p => String(p.id) === String(productId));
  const shareUrl = `${window.location.origin}/p/${encodeURIComponent(String(productId))}`;
  const title = product ? (product.model || product.title) : storeConfig.name;

  trackEvent('share_product', { productId: String(productId) });
  if (navigator.share) {
    try {
      await navigator.share({ title, url: shareUrl });
      return;
    } catch {
      // fallback
    }
  }
  if (await copyTextToClipboard(shareUrl)) showToast(t('linkCopied'));
}

function clearDeepLink() {
  deepLinkProductId = null;
  if (deeplinkBanner) deeplinkBanner.hidden = true;
  const url = new URL(window.location.href);
  url.searchParams.delete('produto');
  window.history.replaceState({}, '', url.toString());
  applyFilters();
}

// === Persistência dos dados do cliente ===
function loadCustomerFromStorage() {
  try {
    if (customerNameInput) {
      const savedName = localStorage.getItem('loja_tete_customer_name');
      if (savedName) customerNameInput.value = savedName;
    }
    if (customerAddressInput) {
      const savedAddr = localStorage.getItem('loja_tete_customer_address');
      if (savedAddr) customerAddressInput.value = savedAddr;
    }
  } catch {
    // ignore
  }
}

function saveCustomerToStorage() {
  try {
    if (customerNameInput) localStorage.setItem('loja_tete_customer_name', customerNameInput.value.trim());
    if (customerAddressInput) localStorage.setItem('loja_tete_customer_address', customerAddressInput.value.trim());
  } catch {
    // ignore
  }
}

// === Troca de Idioma ===
function applyLanguage(lang) {
  if (!i18n[lang]) lang = 'pt';
  currentLang = lang;
  localStorage.setItem('store_lang', currentLang);
  document.documentElement.lang = currentLang === 'pt' ? 'pt-BR' : (currentLang === 'zh' ? 'zh-CN' : 'en');

  document.querySelectorAll('.lang-btn').forEach(btn => {
    const isActive = btn.getAttribute('data-lang') === currentLang;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    el.setAttribute('placeholder', t(key));
  });

  updateDynamicPriceLabels();
  if (floatingWhatsappBtn) floatingWhatsappBtn.title = t('quickWaTooltip');
  if (closeLightboxModal) closeLightboxModal.setAttribute('aria-label', t('closeLightbox'));

  const titleEl = document.querySelector('title[data-i18n]');
  if (titleEl) titleEl.textContent = t('siteTitle');
  document.title = t('siteTitle');

  if (allProducts.length > 0) {
    renderFeaturedCarousel();
    renderProducts();
    updateProductsCount();
  }
  renderCart();
}

// === Buscar Produtos ===
async function fetchYupooProducts() {
  try {
    const response = await fetch('/api/yupoo');
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function getProductDedupKey(prod) {
  const url = String(prod?.yupoo_url || '');
  const albumMatch = url.match(/\/albums\/(\d+)/);
  if (albumMatch) return `album:${albumMatch[1]}`;
  if (url) return `url:${url.split('?')[0].toLowerCase()}`;
  return `model:${String(prod?.model || prod?.title || '').trim().toLowerCase()}`;
}

function mergeCatalogProducts(baseList, liveList) {
  if (!Array.isArray(liveList) || liveList.length === 0) return baseList;
  const seenKeys = new Set(baseList.map(getProductDedupKey));
  const newOnes = liveList.filter(p => {
    const key = getProductDedupKey(p);
    if (!key || seenKeys.has(key)) return false;
    seenKeys.add(key);
    return true;
  });
  return newOnes.length > 0 ? [...newOnes, ...baseList] : baseList;
}

async function fetchProducts() {
  let loadedFromJson = false;

  // 1) Carregamento instantâneo (featured-catalog.json ~20KB) para abertura imediata no 4G
  if (!deepLinkProductId) {
    try {
      const fastRes = await fetch('/featured-catalog.json');
      if (fastRes.ok) {
        const fastData = await fastRes.json();
        if (Array.isArray(fastData) && fastData.length > 0 && allProducts.length === 0) {
          allProducts = fastData;
          renderFeaturedCarousel();
          renderRecentlyViewed();
          applyFilters();
        }
      }
    } catch {
      // segue para catálogo completo
    }
  }

  // 2) Carrega catálogo completo (products.json) em segundo plano
  try {
    const localRes = await fetch('/products.json');
    if (localRes.ok) {
      const data = await localRes.json();
      if (Array.isArray(data) && data.length > 0) {
        allProducts = data;
        loadedFromJson = true;
        renderFeaturedCarousel();
        renderRecentlyViewed();
        applyFilters();
        setupCatalogStats();
        renderCart();
      }
    }
  } catch {
    // continua para Yupoo
  }

  const liveItems = await fetchYupooProducts();
  if (liveItems.length > 0) {
    if (!loadedFromJson) {
      allProducts = liveItems;
      renderFeaturedCarousel();
      applyFilters();
      setupCatalogStats();
      return;
    }
    const merged = mergeCatalogProducts(allProducts, liveItems);
    if (merged !== allProducts) {
      allProducts = merged;
      renderFeaturedCarousel();
      applyFilters();
      setupCatalogStats();
    }
    return;
  }

  if (loadedFromJson) return;

  if (productsCountEl) productsCountEl.textContent = `0 ${t('itemsFound')}`;
  if (productsGrid) {
    productsGrid.innerHTML = `
      <div class="error-msg">
        <i class="fa-solid fa-triangle-exclamation" style="font-size: 32px;"></i>
        <h3>${escapeHtml(t('catalogError'))}</h3>
      </div>
    `;
  }
}

function setupCatalogStats() {
  const statEl = document.getElementById('catalog-total-stat');
  if (statEl) statEl.textContent = allProducts.length.toLocaleString('pt-BR');
}

// === Filtros ===
function matchesCategory(prod, cat) {
  if (cat === 'all') return true;
  if (cat === 'favorites') return favorites.has(String(prod.id));
  const type = prod.item_type || 'fan';
  if (cat === 'long_sleeve') return type === 'long_sleeve' || type === 'fan_long_sleeve' || type === 'retro_long_sleeve';
  if (cat === 'training') return type === 'training_kit' || type === 'tracksuit_full_zip' || type === 'tracksuit_zip';
  if (cat === 'kids') return type === 'kids' || type === 'kids_retro';
  return type === cat;
}

function matchesLeague(prod, league) {
  if (league === 'all') return true;
  const keywords = LEAGUE_KEYWORDS[league];
  if (!keywords) return true;
  const hay = normalizeText(`${prod.model || ''} ${prod.title || ''}`);
  return keywords.some(kw => hay.includes(kw));
}

function applyFilters() {
  const query = searchInput ? normalizeText(searchInput.value.trim()) : '';
  const hiddenSet = new Set(storeConfig.hiddenIds || []);
  currentPage = 1;

  if (deepLinkProductId) {
    const matched = allProducts.filter(p => String(p.id) === String(deepLinkProductId));
    if (matched.length > 0) {
      filteredProducts = matched;
      if (deeplinkBanner) deeplinkBanner.hidden = false;
      renderProducts();
      updateProductsCount();
      return;
    }
    deepLinkProductId = null;
  }

  if (deeplinkBanner) deeplinkBanner.hidden = true;

  filteredProducts = allProducts.filter(p => {
    if (!isAdminMode && hiddenSet.has(String(p.id))) return false;
    if (!matchesCategory(p, activeCategory)) return false;
    if (!matchesLeague(p, activeLeague)) return false;
    if (!query) return true;
    return (
      (p.model && normalizeText(p.model).includes(query)) ||
      (p.title && normalizeText(p.title).includes(query))
    );
  });

  if (activeSort === 'price_asc') {
    filteredProducts.sort((a, b) => getBaseTypePriceUSD(a.item_type || 'fan') - getBaseTypePriceUSD(b.item_type || 'fan'));
  } else if (activeSort === 'price_desc') {
    filteredProducts.sort((a, b) => getBaseTypePriceUSD(b.item_type || 'fan') - getBaseTypePriceUSD(a.item_type || 'fan'));
  } else if (activeSort === 'alpha') {
    filteredProducts.sort((a, b) => String(a.model || a.title || '').localeCompare(String(b.model || b.title || '')));
  }

  renderProducts();
  updateProductsCount();
}

function updateProductsCount() {
  if (productsCountEl) {
    productsCountEl.textContent = `${filteredProducts.length.toLocaleString('pt-BR')} ${t('itemsFound')}`;
  }
}

// === Renderizar Produtos (com LCP otimizado e controles Admin opcionais) ===
function renderProducts() {
  productsGrid.innerHTML = '';
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const pageItems = filteredProducts.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  if (pageItems.length === 0) {
    const currentQuery = searchInput ? searchInput.value.trim() : '';
    const waPrompt = currentQuery
      ? `Olá ${storeConfig.name}! Procurei por "${currentQuery}" no catálogo e não encontrei. Vocês têm esse modelo?`
      : `Olá ${storeConfig.name}! Estou procurando um modelo específico de camisa, pode me ajudar?`;
    const waHref = `https://wa.me/${storeConfig.phone}?text=${encodeURIComponent(waPrompt)}`;
    productsGrid.innerHTML = `
      <div class="catalog-loading">
        <i class="fa-solid fa-magnifying-glass"></i>
        <h3>${escapeHtml(t('noProductsFound'))}</h3>
        <p>${escapeHtml(t('tryOtherSearch'))}</p>
        <div class="empty-search-actions">
          <button type="button" class="btn-empty-reset" id="btn-reset-all-filters">Limpar filtros</button>
          <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" class="btn-empty-wa">
            <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Não achou? Pergunte no WhatsApp
          </a>
        </div>
      </div>
    `;
    renderPagination(0);
    return;
  }

  const fragment = document.createDocumentFragment();
  const typeKeys = Object.keys(storeConfig.prices);
  const featuredSet = new Set(storeConfig.featuredIds || []);
  const hiddenSet = new Set(storeConfig.hiddenIds || []);

  const persoLabel = t('optPersonalization').replace(/\(\+\d+(?:\.\d+)?\$\)/, `(+${formatUsdShort(getAddonPriceUSD('personalization'))}$)`);
  const patchLabel = t('optPatch').replace(/\(\+\d+(?:\.\d+)?\$\)/, `(+${formatUsdShort(getAddonPriceUSD('patch'))}$)`);
  const sponsorLabel = t('optFullSponsor').replace(/\(\+\d+(?:\.\d+)?\$\)/, `(+${formatUsdShort(getAddonPriceUSD('full_sponsor'))}$)`);

  pageItems.forEach((prod, idx) => {
    const prodId = String(prod.id);
    const isFav = favorites.has(prodId);
    const isFeat = featuredSet.has(prodId);
    const isHid = hiddenSet.has(prodId);
    const isLcp = currentPage === 1 && idx < 4;

    const card = document.createElement('div');
    card.className = `product-card${isAdminMode && isHid ? ' is-admin-hidden' : ''}`;
    card.setAttribute('data-id', prodId);

    const defaultType = prod.item_type || 'fan';
    const baseTypePriceUSD = getBaseTypePriceUSD(defaultType);
    const baseTypePriceBRL = baseTypePriceUSD * storeConfig.exchangeRate;

    const imgSrc = prod.image
      ? `/proxy-img?url=${encodeURIComponent(prod.image)}`
      : 'https://placehold.co/400x400?text=Camisa+Futebol';

    const typeOptionsHtml = typeKeys.map(k =>
      `<option value="${k}" ${k === defaultType ? 'selected' : ''}>${escapeHtml(getTypeLabel(k))}</option>`
    ).join('');

    const sizeOptionsHtml = BASE_SIZES.map(s =>
      `<option value="${escapeHtml(s)}">${escapeHtml(getSizeLabel(s))}</option>`
    ).join('');

    const safeYupooHref = escapeHtml(safeExternalUrl(prod.yupoo_url));
    const safeModel = escapeHtml(prod.model || prod.title || 'Camisa');

    const adminCardButtons = isAdminMode ? `
      <button type="button" class="card-action-icon btn-admin-star ${isFeat ? 'is-featured' : ''}" data-id="${escapeHtml(prodId)}" title="Destacar na vitrine">
        <i class="${isFeat ? 'fa-solid' : 'fa-regular'} fa-star" aria-hidden="true"></i>
      </button>
      <button type="button" class="card-action-icon btn-admin-hide ${isHid ? 'is-hidden-prod' : ''}" data-id="${escapeHtml(prodId)}" title="${isHid ? 'Mostrar produto' : 'Ocultar produto'}">
        <i class="fa-solid ${isHid ? 'fa-eye-slash' : 'fa-eye'}" aria-hidden="true"></i>
      </button>
    ` : '';

    const shortTypeBadge = getTypeLabel(defaultType).replace(/\s*\([^)]*\)/g, '').trim();

    card.innerHTML = `
      <div class="product-image-container clean-card-media">
        <img
          src="${escapeHtml(imgSrc)}"
          alt="${safeModel}"
          class="product-img"
          data-id="${escapeHtml(prodId)}"
          data-zoom-src="${escapeHtml(imgSrc)}"
          data-zoom-title="${safeModel}"
          loading="${isLcp ? 'eager' : 'lazy'}"
          fetchpriority="${isLcp ? 'high' : 'auto'}"
          decoding="async"
          referrerpolicy="no-referrer"
          onerror="this.onerror=null; this.src='https://placehold.co/400x400?text=Sem+Foto';"
        >
      </div>

      <div class="product-body clean-card-body">
        <span class="card-type-kicker">${escapeHtml(shortTypeBadge)}</span>
        <h3 class="product-title clean-card-title" data-open-sheet="${escapeHtml(prodId)}" title="${safeModel}">${safeModel}</h3>

        <div class="clean-price-row">
          <strong class="clean-price-brl" id="card-price-brl-${escapeHtml(prodId)}">R$ ${baseTypePriceBRL.toFixed(2).replace('.', ',')}</strong>
          <span class="clean-price-usd" id="card-price-usd-${escapeHtml(prodId)}">$${baseTypePriceUSD.toFixed(2)}</span>
        </div>

        <div class="clean-card-footer">
          <button type="button" class="btn-open-product-sheet clean-card-cta" data-id="${escapeHtml(prodId)}">
            <span>${escapeHtml(t('chooseOptions'))}</span>
          </button>
          <button type="button" class="card-inline-icon btn-favorite ${isFav ? 'is-fav' : ''}" data-id="${escapeHtml(prodId)}" aria-pressed="${isFav}" aria-label="${escapeHtml(t('catFavorites'))}" title="${escapeHtml(t('catFavorites'))}">
            <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart" aria-hidden="true"></i>
          </button>
          <button type="button" class="card-inline-icon btn-share-product" data-id="${escapeHtml(prodId)}" aria-label="${escapeHtml(t('shareProduct'))}" title="${escapeHtml(t('shareProduct'))}">
            <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
          </button>
          ${adminCardButtons}
        </div>
      </div>
    `;

    fragment.appendChild(card);
  });

  productsGrid.appendChild(fragment);
  renderPagination(filteredProducts.length);
}

function calculateCardPrice(productId) {
  const typeSelect = document.getElementById(`type-select-${productId}`);
  const sizeSelect = document.getElementById(`size-select-${productId}`);
  const chkPerso = document.getElementById(`addon-perso-${productId}`);
  const chkPatch = document.getElementById(`addon-patch-${productId}`);
  const chkSponsor = document.getElementById(`addon-sponsor-${productId}`);

  const typeKey = typeSelect ? typeSelect.value : 'fan';
  const sizeVal = sizeSelect ? sizeSelect.value : 'P (S)';

  let priceUSD = getBaseTypePriceUSD(typeKey);
  const sizeSurcharge = getSizeSurchargeUSD(sizeVal);
  priceUSD += sizeSurcharge;

  let addonsSum = 0;
  if (chkPerso && chkPerso.checked) addonsSum += getAddonPriceUSD('personalization');
  if (chkPatch && chkPatch.checked) addonsSum += getAddonPriceUSD('patch');
  if (chkSponsor && chkSponsor.checked) addonsSum += getAddonPriceUSD('full_sponsor');
  priceUSD += addonsSum;

  const priceBRL = priceUSD * storeConfig.exchangeRate;

  const usdDisplay = document.getElementById(`card-price-usd-${productId}`);
  const brlDisplay = document.getElementById(`card-price-brl-${productId}`);
  const noticeDisplay = document.getElementById(`surcharge-notice-${productId}`);

  if (usdDisplay) usdDisplay.textContent = priceUSD.toFixed(2);
  if (brlDisplay) brlDisplay.textContent = `≈ R$ ${priceBRL.toFixed(2).replace('.', ',')}`;

  if (noticeDisplay) {
    const extraTotal = sizeSurcharge + addonsSum;
    if (extraTotal > 0) {
      noticeDisplay.textContent = `(+$${formatUsdShort(extraTotal)})`;
      noticeDisplay.style.display = 'inline-block';
    } else {
      noticeDisplay.style.display = 'none';
    }
  }

  return { priceUSD, priceBRL, sizeSurcharge, addonsSum };
}

// === Paginação ===
function renderPagination(totalItems) {
  paginationContainer.innerHTML = '';
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  if (totalPages <= 1) return;

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'page-btn';
  prevBtn.innerHTML = '<i class="fa-solid fa-chevron-left" aria-hidden="true"></i>';
  prevBtn.disabled = currentPage === 1;
  prevBtn.setAttribute('aria-label', 'Página anterior');
  prevBtn.onclick = () => goToPage(currentPage - 1);
  paginationContainer.appendChild(prevBtn);

  const startPage = Math.max(1, currentPage - 2);
  const endPage = Math.min(totalPages, currentPage + 2);

  if (startPage > 1) {
    const firstBtn = document.createElement('button');
    firstBtn.type = 'button';
    firstBtn.className = 'page-btn';
    firstBtn.textContent = '1';
    firstBtn.onclick = () => goToPage(1);
    paginationContainer.appendChild(firstBtn);
    if (startPage > 2) {
      const dots = document.createElement('span');
      dots.className = 'page-btn';
      dots.textContent = '...';
      dots.style.border = 'none';
      paginationContainer.appendChild(dots);
    }
  }

  for (let i = startPage; i <= endPage; i++) {
    const pageBtn = document.createElement('button');
    pageBtn.type = 'button';
    pageBtn.className = `page-btn ${i === currentPage ? 'active' : ''}`;
    pageBtn.textContent = i;
    pageBtn.onclick = () => goToPage(i);
    paginationContainer.appendChild(pageBtn);
  }

  if (endPage < totalPages) {
    if (endPage < totalPages - 1) {
      const dots = document.createElement('span');
      dots.className = 'page-btn';
      dots.textContent = '...';
      dots.style.border = 'none';
      paginationContainer.appendChild(dots);
    }
    const lastBtn = document.createElement('button');
    lastBtn.type = 'button';
    lastBtn.className = 'page-btn';
    lastBtn.textContent = totalPages;
    lastBtn.onclick = () => goToPage(totalPages);
    paginationContainer.appendChild(lastBtn);
  }

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'page-btn';
  nextBtn.innerHTML = '<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>';
  nextBtn.disabled = currentPage === totalPages;
  nextBtn.setAttribute('aria-label', 'Próxima página');
  nextBtn.onclick = () => goToPage(currentPage + 1);
  paginationContainer.appendChild(nextBtn);
}

function goToPage(page) {
  currentPage = page;
  renderProducts();
  window.scrollTo({ top: 180, behavior: 'smooth' });
}

// === Cupons no Carrinho ===
function applyCouponFromInput() {
  if (!couponInput || !couponFeedback) return;
  const code = couponInput.value.trim().toUpperCase();
  if (!code) {
    appliedCouponCode = '';
    couponFeedback.hidden = true;
    renderCart();
    return;
  }

  const coupon = (storeConfig.coupons || []).find(c => c.active && c.code.toUpperCase() === code);
  if (!coupon) {
    appliedCouponCode = '';
    couponFeedback.className = 'coupon-feedback err';
    couponFeedback.textContent = t('couponInvalid');
    couponFeedback.hidden = false;
    renderCart();
    return;
  }

  const totalPieces = cart.reduce((sum, item) => sum + item.quantity, 0);
  if (totalPieces < (coupon.minPieces || 1)) {
    appliedCouponCode = '';
    couponFeedback.className = 'coupon-feedback err';
    couponFeedback.textContent = t('couponMinPieces', String(coupon.minPieces || 1));
    couponFeedback.hidden = false;
    renderCart();
    return;
  }

  appliedCouponCode = coupon.code;
  couponFeedback.className = 'coupon-feedback ok';
  couponFeedback.innerHTML = `<span><i class="fa-solid fa-check" aria-hidden="true"></i> ${escapeHtml(t('couponApplied', coupon.code))}</span><button type="button" id="btn-remove-coupon" style="background:none;border:none;color:inherit;cursor:pointer;text-decoration:underline;font-weight:700;">Remover</button>`;
  couponFeedback.hidden = false;
  showToast(t('couponApplied', coupon.code));
  renderCart();
}

// === Carrinho ===
function addToCart(productId) {
  const product = allProducts.find(p => String(p.id) === String(productId));
  if (!product) return;

  const typeSelect = document.getElementById(`type-select-${productId}`);
  const sizeSelect = document.getElementById(`size-select-${productId}`);
  const qtyInput = document.getElementById(`qty-input-${productId}`);
  const chkPerso = document.getElementById(`addon-perso-${productId}`);
  const chkPatch = document.getElementById(`addon-patch-${productId}`);
  const chkSponsor = document.getElementById(`addon-sponsor-${productId}`);

  const typeKey = typeSelect ? typeSelect.value : (product.item_type || 'fan');
  const selectedSize = sizeSelect ? sizeSelect.value : 'P (S)';
  const quantity = parseInt(qtyInput ? qtyInput.value : 1, 10) || 1;

  const hasPerso = Boolean(chkPerso && chkPerso.checked);
  const hasPatch = Boolean(chkPatch && chkPatch.checked);
  const hasSponsor = Boolean(chkSponsor && chkSponsor.checked);

  const customName = hasPerso ? (document.getElementById(`custom-name-${productId}`)?.value.trim() || '') : '';
  const customNumber = hasPerso ? (document.getElementById(`custom-number-${productId}`)?.value.trim() || '') : '';
  const customPatch = hasPatch ? (document.getElementById(`custom-patch-${productId}`)?.value.trim() || 'Padrão') : '';

  const { priceUSD, priceBRL, sizeSurcharge } = calculateCardPrice(productId);
  const customKey = `${typeKey}|${selectedSize}|${hasPerso ? `${customName}:${customNumber}` : ''}|${hasPatch ? customPatch : ''}|${hasSponsor}`;

  const existingIndex = cart.findIndex(item =>
    String(item.id) === String(productId) && item.customKey === customKey
  );

  if (existingIndex > -1) {
    cart[existingIndex].quantity += quantity;
  } else {
    cart.push({
      id: product.id,
      model: product.model || product.title,
      typeKey,
      size: selectedSize,
      sizeSurcharge,
      hasPerso,
      customName,
      customNumber,
      hasPatch,
      customPatch,
      hasSponsor,
      price_usd: priceUSD,
      price_brl: priceBRL,
      quantity,
      image: product.image,
      yupoo_url: product.yupoo_url,
      customKey
    });
  }

  saveCartToStorage();
  renderCart();
  trackEvent('add_to_cart', { type: typeKey, quantity });

  const addBtn = document.querySelector(`.btn-add-to-cart[data-id="${productId}"]`);
  if (addBtn) {
    addBtn.classList.add('added');
    addBtn.innerHTML = `<i class="fa-solid fa-check" aria-hidden="true"></i> ${escapeHtml(t('added'))}`;
    setTimeout(() => {
      addBtn.classList.remove('added');
      addBtn.innerHTML = `<i class="fa-solid fa-cart-plus" aria-hidden="true"></i> ${escapeHtml(t('addToCart'))}`;
    }, 1200);
  }

  showToast(`"${product.model || product.title} (${getSizeLabel(selectedSize)})" ${t('added')}`);
}

function updateCartItemQty(index, delta) {
  if (index < 0 || index >= cart.length) return;
  const nextQty = cart[index].quantity + delta;
  if (nextQty <= 0) {
    removeFromCart(index);
    return;
  }
  cart[index].quantity = nextQty;
  saveCartToStorage();
  renderCart();
}

function updateShippingProgressUI(totalPieces) {
  const freeMin = getFreeShippingMinPieces();
  const pct = Math.min(100, Math.round((totalPieces / freeMin) * 100));
  if (progressBarFill) progressBarFill.style.width = `${pct}%`;
  if (progressTargetText) {
    if (totalPieces >= freeMin) {
      progressTargetText.textContent = t('shippingFreeDone');
    } else {
      progressTargetText.textContent = t('shippingRemaining', String(freeMin - totalPieces));
    }
  }
}

function getDynamicShippingRulesText() {
  const s = storeConfig.shipping;
  const freeMin = getFreeShippingMinPieces();
  return `Frete: 1 un = ${formatUsdShort(s['1'])}$ | 2 un = ${formatUsdShort(s['2'])}$ | 3 un = ${formatUsdShort(s['3'])}$ | 4 un = ${formatUsdShort(s['4'])}$ | ${freeMin}+ un = GRÁTIS!`;
}

function renderCart() {
  updateHeaderRate();
  const freeMin = getFreeShippingMinPieces();

  if (cart.length === 0) {
    appliedCouponCode = '';
    if (couponFeedback) couponFeedback.hidden = true;
    if (discountDisplayRow) discountDisplayRow.hidden = true;
    if (cartSavingsBanner) cartSavingsBanner.hidden = true;
    if (cartUpsellBox) cartUpsellBox.hidden = true;
    cartItemsContainer.innerHTML = `
      <div class="empty-cart-state">
        <i class="fa-solid fa-basket-shopping" aria-hidden="true"></i>
        <p>${escapeHtml(t('emptyCartTitle'))}</p>
        <span>${escapeHtml(t('emptyCartDesc'))}</span>
      </div>
    `;
    cartBadge.textContent = '0';
    if (mobileBadge) mobileBadge.textContent = '0';
    if (subtotalUsdVal) subtotalUsdVal.textContent = '$ 0.00';
    subtotalVal.textContent = 'R$ 0,00';
    if (shippingUsdVal) shippingUsdVal.textContent = '$ 0.00';
    if (shippingInfoBadge) {
      shippingInfoBadge.innerHTML = `<i class="fa-solid fa-truck-fast" aria-hidden="true"></i> <span id="shipping-info-text">${escapeHtml(currentLang === 'pt' ? getDynamicShippingRulesText() : t('shippingRulesInfo'))}</span>`;
      shippingInfoBadge.classList.remove('free');
    }
    if (totalUsdVal) totalUsdVal.textContent = '$ 0.00 USD';
    totalVal.textContent = 'R$ 0,00';
    if (mobileTotalVal) mobileTotalVal.textContent = 'R$ 0,00';
    updateShippingProgressUI(0);
    btnSendWhatsapp.disabled = true;
    if (btnCopyOrder) btnCopyOrder.disabled = true;
    return;
  }

  btnSendWhatsapp.disabled = false;
  if (btnCopyOrder) btnCopyOrder.disabled = false;
  let totalPieces = 0;
  let itemsTotalUSD = 0;
  const fragment = document.createDocumentFragment();

  cart.forEach((item, index) => {
    totalPieces += item.quantity;
    const unitUSD = getCartItemUnitPriceUSD(item);
    const itemTotalUSD = unitUSD * item.quantity;
    const itemTotalBRL = itemTotalUSD * storeConfig.exchangeRate;
    itemsTotalUSD += itemTotalUSD;

    const typeLabel = getTypeLabel(item.typeKey || 'fan');
    const sizeLabel = getSizeLabel(item.size);
    const surcharge = getSizeSurchargeUSD(item.size);

    const row = document.createElement('div');
    row.className = 'cart-item-row';
    const imgSrc = item.image
      ? `/proxy-img?url=${encodeURIComponent(item.image)}`
      : 'https://placehold.co/100x100?text=Camisa';

    let badgesHtml = '';
    if (item.hasPerso) {
      badgesHtml += `<span class="cart-addon-pill"><i class="fa-solid fa-font" aria-hidden="true"></i> ${escapeHtml(item.customName || 'Sem Nome')} #${escapeHtml(item.customNumber || '0')} (+${formatUsdShort(getAddonPriceUSD('personalization'))}$)</span>`;
    }
    if (item.hasPatch) {
      badgesHtml += `<span class="cart-addon-pill"><i class="fa-solid fa-shield" aria-hidden="true"></i> Patch: ${escapeHtml(item.customPatch || 'Sim')} (+${formatUsdShort(getAddonPriceUSD('patch'))}$)</span>`;
    }
    if (item.hasSponsor) {
      badgesHtml += `<span class="cart-addon-pill"><i class="fa-solid fa-star" aria-hidden="true"></i> Patrocínio (+${formatUsdShort(getAddonPriceUSD('full_sponsor'))}$)</span>`;
    }
    if (surcharge > 0) {
      badgesHtml += `<span class="cart-surcharge-tag">${escapeHtml(t('tamSpecialTag', formatUsdShort(surcharge)))}</span>`;
    }

    row.innerHTML = `
      <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.model)}" class="cart-item-thumb" referrerpolicy="no-referrer"
           onerror="this.onerror=null; this.src='https://placehold.co/100x100?text=Camisa';">
      <div class="cart-item-details">
        <div class="cart-item-model" title="${escapeHtml(item.model)}">${escapeHtml(item.model)}</div>
        <div class="cart-item-meta">
          <span class="cart-item-tag"><strong>${escapeHtml(typeLabel)}</strong></span>
          <span class="cart-item-tag">${escapeHtml(t('waSize'))} <strong>${escapeHtml(sizeLabel)}</strong></span>
        </div>
        ${badgesHtml ? `<div class="cart-badges-wrapper">${badgesHtml}</div>` : ''}
        <div class="cart-item-price">
          <strong>$ ${itemTotalUSD.toFixed(2)} USD</strong>
          <span class="cart-item-brl-sub">(≈ R$ ${itemTotalBRL.toFixed(2).replace('.', ',')})</span>
        </div>
      </div>
      <div class="cart-item-actions">
        <div class="cart-qty-control">
          <button type="button" class="cart-qty-btn btn-cart-minus" data-index="${index}" aria-label="Diminuir quantidade de ${escapeHtml(item.model)}">-</button>
          <span class="cart-qty-num">${item.quantity}</span>
          <button type="button" class="cart-qty-btn btn-cart-plus" data-index="${index}" aria-label="Aumentar quantidade de ${escapeHtml(item.model)}">+</button>
        </div>
        <button type="button" class="btn-remove-item" data-index="${index}" title="Remover item" aria-label="Remover ${escapeHtml(item.model)}">
          <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
        </button>
      </div>
    `;
    fragment.appendChild(row);
  });

  cartItemsContainer.innerHTML = '';
  cartItemsContainer.appendChild(fragment);

  const { discountUSD, coupon } = getCouponDiscount(itemsTotalUSD, totalPieces);
  if (discountDisplayRow && discountVal && discountLabelText) {
    if (discountUSD > 0 && coupon) {
      discountLabelText.textContent = t('discountLabel', coupon.code);
      discountVal.textContent = `- $ ${discountUSD.toFixed(2)} (R$ ${(discountUSD * storeConfig.exchangeRate).toFixed(2).replace('.', ',')})`;
      discountDisplayRow.hidden = false;
    } else {
      discountDisplayRow.hidden = true;
    }
  }

  const shippingUSD = calculateShipping(totalPieces);
  const shippingBRL = shippingUSD * storeConfig.exchangeRate;
  const grandTotalUSD = Math.max(0, itemsTotalUSD - discountUSD) + shippingUSD;
  const grandTotalBRL = grandTotalUSD * storeConfig.exchangeRate;
  const grandTotalBRLText = `R$ ${grandTotalBRL.toFixed(2).replace('.', ',')}`;

  cartBadge.textContent = String(totalPieces);
  if (mobileBadge) mobileBadge.textContent = String(totalPieces);
  if (subtotalUsdVal) subtotalUsdVal.textContent = `$ ${itemsTotalUSD.toFixed(2)}`;
  subtotalVal.textContent = `R$ ${(itemsTotalUSD * storeConfig.exchangeRate).toFixed(2).replace('.', ',')}`;

  if (shippingUsdVal) {
    if (shippingUSD === 0) {
      shippingUsdVal.innerHTML = `<strong style="color: #16a34a;">$ 0.00 (${escapeHtml(t('shippingFree'))})</strong>`;
    } else {
      shippingUsdVal.textContent = `$ ${shippingUSD.toFixed(2)} USD (≈ R$ ${shippingBRL.toFixed(2).replace('.', ',')})`;
    }
  }

  if (shippingInfoBadge) {
    if (totalPieces >= freeMin) {
      shippingInfoBadge.innerHTML = `<i class="fa-solid fa-truck-fast" aria-hidden="true"></i> <strong style="color: #16a34a;">${escapeHtml(t('shippingFree'))}</strong>`;
      shippingInfoBadge.classList.add('free');
    } else {
      const remaining = freeMin - totalPieces;
      shippingInfoBadge.innerHTML = `<i class="fa-solid fa-truck-fast" aria-hidden="true"></i> <span>${escapeHtml(t('shippingPiecesProgress', String(totalPieces), String(remaining)))}</span>`;
      shippingInfoBadge.classList.remove('free');
    }
  }

  if (totalUsdVal) totalUsdVal.textContent = `$ ${grandTotalUSD.toFixed(2)} USD`;
  totalVal.textContent = grandTotalBRLText;
  if (mobileTotalVal) mobileTotalVal.textContent = grandTotalBRLText;
  updateShippingProgressUI(totalPieces);

  // Resumo de Economia (Frete Grátis + Cupom)
  if (cartSavingsBanner && cartSavingsText) {
    const freeShippingSavedUSD = shippingUSD === 0 ? Number(storeConfig.shipping?.['1'] || 5.00) : 0;
    const totalSavedUSD = discountUSD + freeShippingSavedUSD;
    if (totalSavedUSD > 0) {
      const savedBRL = (totalSavedUSD * storeConfig.exchangeRate).toFixed(2).replace('.', ',');
      const parts = [];
      if (shippingUSD === 0) parts.push('Frete Grátis');
      if (discountUSD > 0 && coupon) parts.push(`Cupom ${coupon.code}`);
      cartSavingsText.textContent = `Você está economizando R$ ${savedBRL} (${parts.join(' + ')})`;
      cartSavingsBanner.hidden = false;
    } else {
      cartSavingsBanner.hidden = true;
    }
  }

  renderCartUpsell(totalPieces);
}

function removeFromCart(index) {
  if (index >= 0 && index < cart.length) {
    const removed = cart.splice(index, 1)[0];
    saveCartToStorage();
    renderCart();
    showToast(`"${removed.model}" ${t('itemRemoved')}`);
  }
}

function clearCart() {
  if (cart.length === 0) return;
  if (confirm(t('confirmClearCart'))) {
    cart = [];
    appliedCouponCode = '';
    saveCartToStorage();
    renderCart();
    showToast(t('cartCleared'));
  }
}

function saveCartToStorage() {
  localStorage.setItem('loja_tete_cart', JSON.stringify(cart));
}

function loadCartFromStorage() {
  try {
    const saved = localStorage.getItem('loja_tete_cart');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) cart = parsed;
      renderCart();
    }
  } catch {
    // ignore
  }
}

// === Checkout WhatsApp & Copiar Pedido + Registro Automático ===
function buildWhatsAppOrderMessage() {
  if (cart.length === 0) {
    alert(t('alertEmptyCart'));
    return null;
  }

  const customerName = customerNameInput ? customerNameInput.value.trim() : '';
  const customerAddress = customerAddressInput ? customerAddressInput.value.trim() : '';
  const orderNotes = orderNotesInput ? orderNotesInput.value.trim() : '';

  if (!customerName) {
    alert(t('alertNameRequired'));
    if (customerNameInput) customerNameInput.focus();
    return null;
  }

  saveCustomerToStorage();

  let totalPieces = 0;
  let itemsTotalUSD = 0;
  let itemsText = '';
  const summaryLines = [];

  cart.forEach((item, idx) => {
    totalPieces += item.quantity;
    const unitUSD = getCartItemUnitPriceUSD(item);
    const itemTotalUSD = unitUSD * item.quantity;
    const itemTotalBRL = itemTotalUSD * storeConfig.exchangeRate;
    itemsTotalUSD += itemTotalUSD;

    const shortType = getTypeLabel(item.typeKey || 'fan').replace(/\s*\([^)]*\)/g, '').trim();
    const shortSize = getSizeLabel(item.size).replace(/\s*\(\+\$[^)]*\)/g, '').trim();
    summaryLines.push(`${item.quantity}x ${item.model} (${item.size})`);

    const extras = [];
    if (item.hasPerso) extras.push(`Perso: ${item.customName || '-'} #${item.customNumber || '-'}`);
    if (item.hasPatch) extras.push(`Patch: ${item.customPatch || 'Padrão'}`);
    if (item.hasSponsor) extras.push('Patrocinador Completo');

    itemsText += `${idx + 1}. *${item.model}*\n`;
    itemsText += `   ${shortType} • Tam: ${shortSize} • Qtd: ${item.quantity}\n`;
    if (extras.length > 0) {
      itemsText += `   ${extras.join(' | ')}\n`;
    }
    itemsText += `   R$ ${itemTotalBRL.toFixed(2).replace('.', ',')} ($${itemTotalUSD.toFixed(2)})\n`;
    if (item.yupoo_url) {
      itemsText += `   ${item.yupoo_url}\n`;
    }
    itemsText += `\n`;
  });

  const { discountUSD, coupon } = getCouponDiscount(itemsTotalUSD, totalPieces);
  const shippingUSD = calculateShipping(totalPieces);
  const shippingBRL = shippingUSD * storeConfig.exchangeRate;
  const grandTotalUSD = Math.max(0, itemsTotalUSD - discountUSD) + shippingUSD;
  const grandTotalBRL = grandTotalUSD * storeConfig.exchangeRate;
  const orderCode = generateOrderCode();

  const now = new Date();
  const locale = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'en' ? 'en-US' : 'pt-BR');
  const dateStr = `${now.toLocaleDateString(locale)} às ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  const subtotalBRLStr = (itemsTotalUSD * storeConfig.exchangeRate).toFixed(2).replace('.', ',');
  const discountLine = discountUSD > 0 && coupon
    ? `• Cupom (${coupon.code}): -R$ ${(discountUSD * storeConfig.exchangeRate).toFixed(2).replace('.', ',')} (-$${discountUSD.toFixed(2)})\n`
    : '';
  const shippingLine = shippingUSD === 0
    ? `• Frete: *GRÁTIS*`
    : `• Frete: R$ ${shippingBRL.toFixed(2).replace('.', ',')} ($${shippingUSD.toFixed(2)})`;

  const message =
    `*NOVO PEDIDO — ${storeConfig.name.toUpperCase()}* (${orderCode})\n` +
    `${dateStr}\n\n` +
    `*Cliente:* ${customerName}\n` +
    `*Entrega:* ${customerAddress || 'A combinar / Retirada'}\n` +
    (orderNotes ? `*Obs:* ${orderNotes}\n` : '') +
    `\n*ITENS (${totalPieces} ${totalPieces === 1 ? 'peça' : 'peças'})*\n` +
    `${itemsText}` +
    `*RESUMO*\n` +
    `• Subtotal: R$ ${subtotalBRLStr} ($${itemsTotalUSD.toFixed(2)})\n` +
    discountLine +
    `${shippingLine}\n` +
    `• *TOTAL: R$ ${grandTotalBRL.toFixed(2).replace('.', ',')}* ($${grandTotalUSD.toFixed(2)} USD | Câmbio R$ ${storeConfig.exchangeRate.toFixed(2).replace('.', ',')})\n\n` +
    `Aguardo confirmação e dados para pagamento.`;

  return {
    message,
    record: {
      orderCode,
      createdAt: now.toISOString(),
      customerName,
      customerAddress,
      pieces: totalPieces,
      subtotalUSD: Number(itemsTotalUSD.toFixed(2)),
      discountUSD: Number(discountUSD.toFixed(2)),
      couponCode: coupon ? coupon.code : '',
      shippingUSD: Number(shippingUSD.toFixed(2)),
      totalUSD: Number(grandTotalUSD.toFixed(2)),
      totalBRL: Number(grandTotalBRL.toFixed(2)),
      exchangeRate: storeConfig.exchangeRate,
      itemsSummary: summaryLines.join(' | ')
    }
  };
}

function sendOrderToWhatsApp() {
  const order = buildWhatsAppOrderMessage();
  if (!order) return;

  logOrderToServer({ ...order.record, channel: 'whatsapp' });
  trackEvent('checkout_whatsapp', {
    orderCode: order.record.orderCode,
    pieces: order.record.pieces,
    totalUSD: order.record.totalUSD
  });

  const whatsappUrl = `https://wa.me/${storeConfig.phone}?text=${encodeURIComponent(order.message)}`;
  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  showToast(t('openingWhatsApp'));
}

async function copyOrderToClipboard() {
  const order = buildWhatsAppOrderMessage();
  if (!order) return;

  const ok = await copyTextToClipboard(order.message);
  if (ok) {
    logOrderToServer({ ...order.record, channel: 'copy' });
    trackEvent('checkout_copy', {
      orderCode: order.record.orderCode,
      pieces: order.record.pieces
    });
    showToast(t('orderCopied'));
  }
}

// === Modais Institucionais (Trocas & Privacidade) ===
function openPolicyModal(type, triggerEl) {
  if (!modalPolicy || !policyModalTitle || !policyModalBody) return;
  if (type === 'returns') {
    policyModalTitle.textContent = t('returnsPolicyLink');
    policyModalBody.innerHTML = `
      <p class="policy-text"><strong>Defeito de fabricação:</strong> trocamos ou reembolsamos sem custo adicional mediante envio de foto/vídeo em até 7 dias após o recebimento.</p>
      <p class="policy-text" style="margin-top:8px;"><strong>Camisas personalizadas (Nome/Número/Patches):</strong> por serem produzidas sob encomenda, não possuem troca por erro de tamanho — consulte sempre o <strong>Guia de Tamanhos</strong> antes de finalizar.</p>
      <p class="policy-text" style="margin-top:8px;"><strong>Extravio ou atraso:</strong> todos os pedidos contam com código de rastreio e acompanhamento direto via WhatsApp.</p>
    `;
  } else {
    policyModalTitle.textContent = t('privacyPolicyLink');
    policyModalBody.innerHTML = `
      <p class="policy-text"><strong>Uso dos dados (LGPD):</strong> seu nome, endereço e itens do carrinho são usados exclusivamente para montar e atender o seu pedido via WhatsApp.</p>
      <p class="policy-text" style="margin-top:8px;"><strong>Armazenamento local:</strong> salvamos favoritos, carrinho e dados preenchidos apenas no navegador do seu dispositivo (<code>localStorage</code>) para sua comodidade.</p>
      <p class="policy-text" style="margin-top:8px;"><strong>Sem venda de dados:</strong> nunca compartilhamos ou vendemos suas informações para terceiros.</p>
    `;
  }
  openModal(modalPolicy, triggerEl);
}

// === Drawer & Modais ===
function setCartDrawerOpen(isOpen) {
  if (!cartSidebar) return;
  cartSidebar.classList.toggle('open', isOpen);
  if (cartBackdrop) cartBackdrop.classList.toggle('active', isOpen);
  if (cartFloatingBtn) cartFloatingBtn.setAttribute('aria-expanded', String(isOpen));
}

function getFocusableElements(container) {
  return Array.from(
    container.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')
  );
}

function openModal(modal, triggerEl = null) {
  if (!modal) return;
  lastModalTrigger = triggerEl || document.activeElement;
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  const focusables = getFocusableElements(modal);
  if (focusables.length > 0) focusables[0].focus();
}

function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  if (lastModalTrigger && typeof lastModalTrigger.focus === 'function') {
    lastModalTrigger.focus();
    lastModalTrigger = null;
  }
}

// === Event Listeners ===
function setupEventListeners() {
  let debounceTimeout;
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      if (clearSearchBtn) clearSearchBtn.style.display = searchInput.value ? 'flex' : 'none';
      renderSearchSuggestions(searchInput.value);
      clearTimeout(debounceTimeout);
      debounceTimeout = setTimeout(() => {
        if (deepLinkProductId) clearDeepLink();
        else applyFilters();
        const q = searchInput.value.trim();
        if (q.length >= 3) trackEvent('search', { query: q.slice(0, 40) });
      }, 250);
    });
  }

  if (searchSuggestions) {
    searchSuggestions.addEventListener('click', (e) => {
      const btn = e.target.closest('.suggestion-item');
      if (!btn || !searchInput) return;
      searchInput.value = btn.getAttribute('data-suggestion') || '';
      if (clearSearchBtn) clearSearchBtn.style.display = 'flex';
      searchSuggestions.hidden = true;
      applyFilters();
    });
  }

  document.addEventListener('click', (e) => {
    if (searchSuggestions && !e.target.closest('.search-box')) {
      searchSuggestions.hidden = true;
    }
  });

  if (popularSearches && searchInput) {
    popularSearches.addEventListener('click', (e) => {
      const btn = e.target.closest('.pop-term');
      if (!btn) return;
      searchInput.value = btn.getAttribute('data-term') || '';
      if (clearSearchBtn) clearSearchBtn.style.display = 'flex';
      if (searchSuggestions) searchSuggestions.hidden = true;
      if (deepLinkProductId) clearDeepLink();
      else applyFilters();
    });
  }

  if (clearSearchBtn && searchInput) {
    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearSearchBtn.style.display = 'none';
      if (searchSuggestions) searchSuggestions.hidden = true;
      applyFilters();
      searchInput.focus();
    });
  }

  // Destaques Carrossel
  if (featuredTrack) {
    featuredTrack.addEventListener('click', (e) => {
      const card = e.target.closest('.featured-card');
      if (!card) return;
      const prodId = card.getAttribute('data-featured-id');
      if (!prodId) return;
      openProductSheet(prodId, card);
    });
  }
  if (featuredPrevBtn && featuredTrack) {
    featuredPrevBtn.addEventListener('click', () => featuredTrack.scrollBy({ left: -380, behavior: 'smooth' }));
  }
  if (featuredNextBtn && featuredTrack) {
    featuredNextBtn.addEventListener('click', () => featuredTrack.scrollBy({ left: 380, behavior: 'smooth' }));
  }

  if (categoryChips) {
    categoryChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      if (deepLinkProductId) deepLinkProductId = null;
      categoryChips.querySelectorAll('.chip').forEach(c => {
        c.classList.remove('active');
        c.setAttribute('aria-selected', 'false');
      });
      chip.classList.add('active');
      chip.setAttribute('aria-selected', 'true');
      activeCategory = chip.getAttribute('data-filter') || 'all';
      applyFilters();
    });
  }

  if (leagueChips) {
    leagueChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.league-chip');
      if (!chip) return;
      if (deepLinkProductId) deepLinkProductId = null;
      leagueChips.querySelectorAll('.league-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeLeague = chip.getAttribute('data-league') || 'all';
      applyFilters();
    });
  }

  if (btnClearDeeplink) btnClearDeeplink.addEventListener('click', clearDeepLink);

  if (leagueSelect) {
    leagueSelect.addEventListener('change', () => {
      if (deepLinkProductId) deepLinkProductId = null;
      activeLeague = leagueSelect.value || 'all';
      applyFilters();
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      activeSort = sortSelect.value || 'default';
      applyFilters();
    });
  }

  if (customerNameInput) customerNameInput.addEventListener('blur', saveCustomerToStorage);
  if (customerAddressInput) customerAddressInput.addEventListener('blur', saveCustomerToStorage);

  // Cupom
  if (btnApplyCoupon) btnApplyCoupon.addEventListener('click', applyCouponFromInput);
  if (couponInput) {
    couponInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCouponFromInput();
      }
    });
  }
  if (couponFeedback) {
    couponFeedback.addEventListener('click', (e) => {
      if (e.target.id === 'btn-remove-coupon') {
        appliedCouponCode = '';
        if (couponInput) couponInput.value = '';
        couponFeedback.hidden = true;
        renderCart();
      }
    });
  }

  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => applyLanguage(btn.getAttribute('data-lang')));
  });

  // Abas do Painel Admin
  if (modalSettings) {
    modalSettings.addEventListener('click', (e) => {
      const tab = e.target.closest('.admin-tab');
      if (tab) {
        const target = tab.getAttribute('data-admin-tab');
        modalSettings.querySelectorAll('.admin-tab').forEach(tb => {
          const isAct = tb === tab;
          tb.classList.toggle('active', isAct);
          tb.setAttribute('aria-selected', String(isAct));
        });
        modalSettings.querySelectorAll('.admin-tab-panel').forEach(panel => {
          panel.classList.toggle('active', panel.id === `admin-panel-${target}`);
        });
        if (target === 'orders') renderAdminOrders();
        return;
      }

      const toggleCouponBtn = e.target.closest('.btn-toggle-coupon');
      if (toggleCouponBtn) {
        const idx = parseInt(toggleCouponBtn.getAttribute('data-idx'), 10);
        if (storeConfig.coupons[idx]) {
          storeConfig.coupons[idx].active = !storeConfig.coupons[idx].active;
          renderAdminCouponsList();
        }
        return;
      }

      const delCouponBtn = e.target.closest('.btn-delete-coupon');
      if (delCouponBtn) {
        const idx = parseInt(delCouponBtn.getAttribute('data-idx'), 10);
        storeConfig.coupons.splice(idx, 1);
        renderAdminCouponsList();
      }
    });
  }

  if (btnAddCoupon) {
    btnAddCoupon.addEventListener('click', () => {
      const code = (document.getElementById('new-coupon-code')?.value || '').trim().toUpperCase();
      const type = document.getElementById('new-coupon-type')?.value || 'percent';
      const value = parseFloat(document.getElementById('new-coupon-value')?.value) || 0;
      const minPieces = Math.max(1, parseInt(document.getElementById('new-coupon-min')?.value, 10) || 1);
      if (!code || value <= 0) {
        showToast('Informe um código e valor válidos para o cupom.');
        return;
      }
      storeConfig.coupons = (storeConfig.coupons || []).filter(c => c.code !== code);
      storeConfig.coupons.push({ code, type, value, minPieces, active: true, label: '' });
      const codeInput = document.getElementById('new-coupon-code');
      if (codeInput) codeInput.value = '';
      renderAdminCouponsList();
      showToast(`Cupom ${code} adicionado! Clique em Salvar ou Publicar.`);
    });
  }

  [simCostUsd, simSellUsd, simQty].forEach(el => {
    if (el) el.addEventListener('input', updateProfitSimulator);
  });

  if (btnRefreshOrders) btnRefreshOrders.addEventListener('click', fetchCloudOrders);
  if (btnExportOrdersCsv) btnExportOrdersCsv.addEventListener('click', exportOrdersCsv);
  if (btnPublishCloud) btnPublishCloud.addEventListener('click', publishConfigToCloud);

  // Abas do Guia de Tamanhos
  if (modalSizeGuide) {
    modalSizeGuide.addEventListener('click', (e) => {
      const tab = e.target.closest('.size-tab');
      if (!tab) return;
      const target = tab.getAttribute('data-size-tab');
      modalSizeGuide.querySelectorAll('.size-tab').forEach(tb => {
        const isAct = tb === tab;
        tb.classList.toggle('active', isAct);
        tb.setAttribute('aria-selected', String(isAct));
      });
      modalSizeGuide.querySelectorAll('.size-table-panel').forEach(panel => {
        panel.classList.toggle('active', panel.id === `size-panel-${target}`);
      });
    });
  }

  // Atalho secreto no rodapé (5 cliques)
  if (footerAdminTrigger) {
    let secretClicks = 0;
    let secretTimer = null;
    footerAdminTrigger.addEventListener('click', () => {
      secretClicks += 1;
      clearTimeout(secretTimer);
      secretTimer = setTimeout(() => { secretClicks = 0; }, 2000);
      if (secretClicks >= 5) {
        secretClicks = 0;
        window.location.href = '/admin';
      }
    });
  }

  productsGrid.addEventListener('change', (e) => {
    const prodId = e.target.getAttribute('data-id');
    if (!prodId) return;

    if (e.target.classList.contains('type-select') || e.target.classList.contains('size-select')) {
      calculateCardPrice(prodId);
      return;
    }

    if (e.target.classList.contains('addon-checkbox')) {
      if (e.target.id === `addon-perso-${prodId}`) {
        const inputs = document.getElementById(`perso-inputs-${prodId}`);
        if (inputs) inputs.style.display = e.target.checked ? 'flex' : 'none';
      }
      if (e.target.id === `addon-patch-${prodId}`) {
        const inputs = document.getElementById(`patch-inputs-${prodId}`);
        if (inputs) inputs.style.display = e.target.checked ? 'block' : 'none';
      }
      calculateCardPrice(prodId);
    }
  });

  productsGrid.addEventListener('click', (e) => {
    const starBtn = e.target.closest('.btn-admin-star');
    if (starBtn) {
      toggleFeaturedProduct(starBtn.getAttribute('data-id'));
      return;
    }

    const hideBtn = e.target.closest('.btn-admin-hide');
    if (hideBtn) {
      toggleHiddenProduct(hideBtn.getAttribute('data-id'));
      return;
    }

    const favBtn = e.target.closest('.btn-favorite');
    if (favBtn) {
      toggleFavorite(favBtn.getAttribute('data-id'), favBtn);
      return;
    }

    const shareBtn = e.target.closest('.btn-share-product');
    if (shareBtn) {
      shareProduct(shareBtn.getAttribute('data-id'));
      return;
    }

    const inlineGuideBtn = e.target.closest('[data-open-size-guide]');
    if (inlineGuideBtn) {
      openModal(modalSizeGuide, inlineGuideBtn);
      return;
    }

    const sheetTrigger = e.target.closest('.btn-open-product-sheet, [data-open-sheet], .product-img');
    if (sheetTrigger) {
      const prodId = sheetTrigger.getAttribute('data-id') || sheetTrigger.getAttribute('data-open-sheet');
      openProductSheet(prodId, sheetTrigger);
      return;
    }

    const addonHeader = e.target.closest('.card-addons-header');
    if (addonHeader) {
      const prodId = addonHeader.getAttribute('data-id');
      const body = document.getElementById(`addons-body-${prodId}`);
      const icon = document.getElementById(`addon-icon-${prodId}`);
      if (body) {
        const isHidden = body.style.display === 'none';
        body.style.display = isHidden ? 'flex' : 'none';
        addonHeader.setAttribute('aria-expanded', String(isHidden));
        if (icon) {
          icon.className = isHidden
            ? 'fa-solid fa-chevron-up addon-toggle-icon'
            : 'fa-solid fa-chevron-down addon-toggle-icon';
        }
      }
      return;
    }

    const addBtn = e.target.closest('.btn-add-to-cart');
    if (addBtn) {
      addToCart(addBtn.getAttribute('data-id'));
      return;
    }

    const plusBtn = e.target.closest('.btn-plus');
    if (plusBtn) {
      const prodId = plusBtn.getAttribute('data-id');
      const input = document.getElementById(`qty-input-${prodId}`);
      if (input) input.value = Math.max(1, parseInt(input.value || '1', 10) + 1);
      return;
    }

    const minusBtn = e.target.closest('.btn-minus');
    if (minusBtn) {
      const prodId = minusBtn.getAttribute('data-id');
      const input = document.getElementById(`qty-input-${prodId}`);
      if (input) input.value = Math.max(1, parseInt(input.value || '1', 10) - 1);
    }
  });

  cartItemsContainer.addEventListener('click', (e) => {
    const plusBtn = e.target.closest('.btn-cart-plus');
    if (plusBtn) {
      updateCartItemQty(parseInt(plusBtn.getAttribute('data-index'), 10), 1);
      return;
    }
    const minusBtn = e.target.closest('.btn-cart-minus');
    if (minusBtn) {
      updateCartItemQty(parseInt(minusBtn.getAttribute('data-index'), 10), -1);
      return;
    }
    const removeBtn = e.target.closest('.btn-remove-item');
    if (removeBtn) {
      removeFromCart(parseInt(removeBtn.getAttribute('data-index'), 10));
    }
  });

  clearCartBtn.addEventListener('click', clearCart);
  btnSendWhatsapp.addEventListener('click', sendOrderToWhatsApp);
  if (btnCopyOrder) btnCopyOrder.addEventListener('click', copyOrderToClipboard);

  // Botão Flutuante Atendimento Rápido WhatsApp
  if (floatingWhatsappBtn) {
    floatingWhatsappBtn.addEventListener('click', () => {
      const msg = `Olá ${storeConfig.name}! Vim pelo catálogo online e gostaria de tirar uma dúvida.`;
      window.open(`https://wa.me/${storeConfig.phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    });
  }

  // Galeria navegação
  if (lightboxPrevBtn) lightboxPrevBtn.addEventListener('click', () => stepGallery(-1));
  if (lightboxNextBtn) lightboxNextBtn.addEventListener('click', () => stepGallery(1));
  if (lightboxThumbs) {
    lightboxThumbs.addEventListener('click', (e) => {
      const th = e.target.closest('.lightbox-thumb');
      if (!th) return;
      galleryIndex = parseInt(th.getAttribute('data-thumb-idx'), 10) || 0;
      renderLightboxCurrent();
    });
  }

  // Modais Institucionais (Rastreio & Políticas)
  if (openTrackingBtn) openTrackingBtn.addEventListener('click', () => openModal(modalTracking, openTrackingBtn));
  if (closeTrackingModal) closeTrackingModal.addEventListener('click', () => closeModal(modalTracking));
  if (backdropTracking) backdropTracking.addEventListener('click', () => closeModal(modalTracking));

  if (btnTrackCorreios) {
    btnTrackCorreios.addEventListener('click', () => {
      const code = (trackingCodeInput?.value || '').trim().toUpperCase();
      const url = code
        ? `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(code)}`
        : 'https://rastreamento.correios.com.br/app/index.php';
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }
  if (btnTrack17) {
    btnTrack17.addEventListener('click', () => {
      const code = (trackingCodeInput?.value || '').trim().toUpperCase();
      const url = code
        ? `https://t.17track.net/pt#nums=${encodeURIComponent(code)}`
        : 'https://t.17track.net/pt';
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  document.querySelectorAll('[data-policy]').forEach(btn => {
    btn.addEventListener('click', () => openPolicyModal(btn.getAttribute('data-policy'), btn));
  });
  if (closePolicyModal) closePolicyModal.addEventListener('click', () => closeModal(modalPolicy));
  if (backdropPolicy) backdropPolicy.addEventListener('click', () => closeModal(modalPolicy));

  // Drawer & Back to Top
  if (cartFloatingBtn) {
    cartFloatingBtn.addEventListener('click', () => setCartDrawerOpen(!cartSidebar.classList.contains('open')));
  }
  if (mobileCartScrollBtn) mobileCartScrollBtn.addEventListener('click', () => setCartDrawerOpen(true));
  if (closeCartDrawerBtn) closeCartDrawerBtn.addEventListener('click', () => setCartDrawerOpen(false));
  if (cartBackdrop) cartBackdrop.addEventListener('click', () => setCartDrawerOpen(false));

  if (btnBackToTop) {
    window.addEventListener('scroll', () => {
      btnBackToTop.classList.toggle('visible', window.scrollY > 400);
    }, { passive: true });
    btnBackToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  // Modal Admin Settings & Toolbar
  if (rateBadgePill) {
    rateBadgePill.addEventListener('click', () => {
      if (isAdminMode) {
        populateAdminForm();
        openModal(modalSettings, rateBadgePill);
      }
    });
  }
  if (openSettingsBtn) openSettingsBtn.addEventListener('click', () => { populateAdminForm(); openModal(modalSettings, openSettingsBtn); });
  if (adminBarOpenBtn) adminBarOpenBtn.addEventListener('click', () => { populateAdminForm(); openModal(modalSettings, adminBarOpenBtn); });
  if (adminBarExportBtn) adminBarExportBtn.addEventListener('click', exportStoreConfigJson);
  if (adminBarExitBtn) adminBarExitBtn.addEventListener('click', exitAdminMode);
  if (closeSettingsModal) closeSettingsModal.addEventListener('click', () => closeModal(modalSettings));
  if (cancelSettingsModal) cancelSettingsModal.addEventListener('click', () => closeModal(modalSettings));
  document.getElementById('backdrop-settings')?.addEventListener('click', () => closeModal(modalSettings));
  if (formSettings) formSettings.addEventListener('submit', saveStoreConfig);

  if (btnFetchRateNow) {
    btnFetchRateNow.addEventListener('click', () => {
      const spreadVal = parseFloat(storeRateSpreadInput?.value);
      if (Number.isFinite(spreadVal) && spreadVal >= 0) storeConfig.rateSpread = spreadVal;
      fetchLiveExchangeRate(true);
    });
  }
  if (btnExportStoreConfig) btnExportStoreConfig.addEventListener('click', exportStoreConfigJson);
  if (btnCopyAdminLink) {
    btnCopyAdminLink.addEventListener('click', async () => {
      const adminUrl = `${window.location.origin}${window.location.pathname}?admin=1`;
      if (await copyTextToClipboard(adminUrl)) showToast('Link do Modo Admin copiado!');
    });
  }
  if (btnResetStoreConfig) btnResetStoreConfig.addEventListener('click', resetStoreConfigToServer);
  if (btnExitAdminMode) btnExitAdminMode.addEventListener('click', exitAdminMode);

  // Bottom Sheet de Produto (Mobile)
  if (closeProductSheetBtn) closeProductSheetBtn.addEventListener('click', () => closeModal(modalProductSheet));
  if (backdropProductSheet) backdropProductSheet.addEventListener('click', () => closeModal(modalProductSheet));
  if (sheetGalPrev) sheetGalPrev.addEventListener('click', () => stepSheetGallery(-1));
  if (sheetGalNext) sheetGalNext.addEventListener('click', () => stepSheetGallery(1));

  if (sheetThumbs) {
    sheetThumbs.addEventListener('click', (e) => {
      const th = e.target.closest('.sheet-thumb');
      if (!th) return;
      sheetGalleryIndex = parseInt(th.getAttribute('data-sheet-thumb'), 10) || 0;
      renderSheetGallery();
    });
  }

  // Swipe horizontal nas fotos do Bottom Sheet
  if (sheetMainImg) {
    let touchStartX = 0;
    sheetMainImg.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0]?.clientX || 0;
    }, { passive: true });
    sheetMainImg.addEventListener('touchend', (e) => {
      const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
      if (Math.abs(dx) > 40) stepSheetGallery(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  if (sheetTypeSelect) sheetTypeSelect.addEventListener('change', calculateSheetPrice);

  if (sheetSizePills) {
    sheetSizePills.addEventListener('click', (e) => {
      const pill = e.target.closest('.size-pill-btn');
      if (!pill) return;
      sheetSelectedSize = pill.getAttribute('data-sheet-size') || 'P (S)';
      sheetSizePills.querySelectorAll('.size-pill-btn').forEach(p => {
        const active = p === pill;
        p.classList.toggle('active', active);
        p.setAttribute('aria-checked', String(active));
      });
      calculateSheetPrice();
    });
  }

  if (sheetSizeGuideBtn) {
    sheetSizeGuideBtn.addEventListener('click', () => openModal(modalSizeGuide, sheetSizeGuideBtn));
  }

  if (sheetAddonsToggle && sheetAddonsBody) {
    sheetAddonsToggle.addEventListener('click', () => {
      const willOpen = sheetAddonsBody.hidden;
      sheetAddonsBody.hidden = !willOpen;
      sheetAddonsToggle.setAttribute('aria-expanded', String(willOpen));
      if (sheetAddonsChevron) {
        sheetAddonsChevron.className = willOpen ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
      }
    });
  }

  if (sheetAddonPerso) {
    sheetAddonPerso.addEventListener('change', () => {
      if (sheetPersoInputs) sheetPersoInputs.hidden = !sheetAddonPerso.checked;
      calculateSheetPrice();
    });
  }
  if (sheetAddonPatch) {
    sheetAddonPatch.addEventListener('change', () => {
      if (sheetPatchInputs) sheetPatchInputs.hidden = !sheetAddonPatch.checked;
      calculateSheetPrice();
    });
  }
  if (sheetAddonSponsor) sheetAddonSponsor.addEventListener('change', calculateSheetPrice);

  if (sheetQtyPlus && sheetQtyInput) {
    sheetQtyPlus.addEventListener('click', () => {
      sheetQtyInput.value = String(Math.max(1, parseInt(sheetQtyInput.value || '1', 10) + 1));
      calculateSheetPrice();
    });
  }
  if (sheetQtyMinus && sheetQtyInput) {
    sheetQtyMinus.addEventListener('click', () => {
      sheetQtyInput.value = String(Math.max(1, parseInt(sheetQtyInput.value || '1', 10) - 1));
      calculateSheetPrice();
    });
  }
  if (sheetAddToCartBtn) sheetAddToCartBtn.addEventListener('click', addSheetProductToCart);

  // Zoom em tela cheia a partir do Quick View / Bottom Sheet
  const openSheetZoom = (trigger) => {
    if (!sheetGalleryImages.length || !modalLightbox) return;
    galleryImages = [...sheetGalleryImages];
    galleryIndex = sheetGalleryIndex;
    if (lightboxCaption) lightboxCaption.textContent = sheetProductTitle?.textContent || '';
    renderLightboxCurrent();
    openModal(modalLightbox, trigger);
  };
  if (sheetMainImg) sheetMainImg.addEventListener('click', () => openSheetZoom(sheetMainImg));
  if (sheetFullscreenBtn) sheetFullscreenBtn.addEventListener('click', () => openSheetZoom(sheetFullscreenBtn));

  // Cliques no carrossel Vistos Recentemente
  if (recentlyViewedTrack) {
    recentlyViewedTrack.addEventListener('click', (e) => {
      const card = e.target.closest('[data-recent-id]');
      if (!card) return;
      openProductSheet(card.getAttribute('data-recent-id'), card);
    });
  }

  // Cliques no Upsell do Carrinho
  if (cartUpsellList) {
    cartUpsellList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-upsell-id]');
      if (!btn) return;
      setCartDrawerOpen(false);
      openProductSheet(btn.getAttribute('data-upsell-id'), btn);
    });
  }

  // Botão "Limpar filtros" no estado vazio da busca
  productsGrid.addEventListener('click', (e) => {
    if (e.target.closest('#btn-reset-all-filters')) {
      if (searchInput) searchInput.value = '';
      if (clearSearchBtn) clearSearchBtn.style.display = 'none';
      activeCategory = 'all';
      activeLeague = 'all';
      if (leagueSelect) leagueSelect.value = 'all';
      if (categoryChips) {
        categoryChips.querySelectorAll('.chip').forEach(c => {
          const isAll = c.getAttribute('data-filter') === 'all';
          c.classList.toggle('active', isAll);
          c.setAttribute('aria-selected', String(isAll));
        });
      }
      applyFilters();
    }
  });

  // Modal Size Guide & Lightbox
  if (openSizeGuideBtn) openSizeGuideBtn.addEventListener('click', () => openModal(modalSizeGuide, openSizeGuideBtn));
  if (closeSizeGuideModal) closeSizeGuideModal.addEventListener('click', () => closeModal(modalSizeGuide));
  if (backdropSizeGuide) backdropSizeGuide.addEventListener('click', () => closeModal(modalSizeGuide));
  if (closeLightboxModal) closeLightboxModal.addEventListener('click', () => closeModal(modalLightbox));
  if (backdropLightbox) backdropLightbox.addEventListener('click', () => closeModal(modalLightbox));

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && searchInput && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      searchInput.focus();
      return;
    }

    if (modalLightbox && modalLightbox.classList.contains('active')) {
      if (e.key === 'ArrowRight') { stepGallery(1); return; }
      if (e.key === 'ArrowLeft') { stepGallery(-1); return; }
    }

    if (e.key === 'Escape') {
      for (const m of [modalLightbox, modalTracking, modalPolicy, modalSizeGuide, modalProductSheet, modalSettings]) {
        if (m && m.classList.contains('active')) {
          closeModal(m);
          return;
        }
      }
      if (cartSidebar && cartSidebar.classList.contains('open')) {
        setCartDrawerOpen(false);
        return;
      }
    }

    const activeModal = [modalSettings, modalSizeGuide, modalTracking, modalPolicy].find(m => m && m.classList.contains('active'));
    if (e.key === 'Tab' && activeModal) {
      const focusables = getFocusableElements(activeModal);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

function showToast(message) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = `<i class="fa-solid fa-circle-check" style="color:#25d366;" aria-hidden="true"></i> <span>${escapeHtml(message)}</span>`;
  toastEl.classList.add('show');
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 3500);
}
