/* KalaSetu – application logic (vanilla JS, no dependencies).
   Data: products.js (seed) + localStorage (cart, orders, profile, listings) + IndexedDB (uploaded images). */
(() => {
  'use strict';

  const D = window.KS_DATA;
  const app = document.getElementById('app');

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = n => '₹' + Number(n).toLocaleString('en-IN');
  const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const catById = id => D.categories.find(c => c.id === id);
  const catLabel = id => (catById(id) || {}).label || id;

  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Browser storage is full or blocked. Your changes may not be saved.', 'error'); return false; } }
  };

  function toast(msg, type) {
    const wrap = $('#toastWrap');
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' error' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  /* ---------- state ---------- */
  const S = {
    userProducts: LS.get('ks_userProducts', []),
    stock: LS.get('ks_stock', {}),
    profile: LS.get('ks_profile', null),
    cart: LS.get('ks_cart', []),
    orders: LS.get('ks_orders', []),
    wish: LS.get('ks_wish', []),
    lang: LS.get('ks_lang', 'en'),
    filters: { q: '', cat: 'all', price: 'all', sort: 'featured' },
    draft: { editId: null, images: [], main: 0 },
    profilePhoto: null
  };
  S.profilePhoto = S.profile ? S.profile.photo || null : null;

  const save = {
    products: () => LS.set('ks_userProducts', S.userProducts),
    stock: () => LS.set('ks_stock', S.stock),
    profile: () => LS.set('ks_profile', S.profile),
    cart: () => LS.set('ks_cart', S.cart),
    orders: () => LS.set('ks_orders', S.orders),
    wish: () => LS.set('ks_wish', S.wish)
  };

  /* ---------- i18n (English / Hindi for navigation and seller instructions) ---------- */
  const I18N = {
    en: {
      nav_home: 'Home', nav_explore: 'Explore Crafts', nav_stories: 'Artisan Stories', nav_studio: 'Seller Studio', nav_orders: 'My Orders', nav_cart: 'Cart',
      hero_explore: 'Explore Crafts', hero_sell: 'Start Selling',
      studio_title: 'Seller Studio',
      studio_intro: 'Follow the three simple steps below. You can use your phone camera to take photos.',
      glance: 'Your shop at a glance',
      step1: 'Step 1 · Your shop profile', step1_help: 'Tell buyers who you are and where you work.',
      step2: 'Step 2 · Add a product', step2_help: 'Write in simple words. Add 1 to 3 clear photos taken in daylight.',
      step3: 'Step 3 · Your listings',
      photos_help: 'Choose up to 3 photos (each under 5 MB). They are resized automatically to save mobile data.',
      preview_title: 'Live preview',
      btn_save_profile: 'Save profile', btn_publish: 'Publish product', btn_update: 'Update product'
    },
    hi: {
      nav_home: 'होम', nav_explore: 'शिल्प खोजें', nav_stories: 'कारीगर कहानियाँ', nav_studio: 'विक्रेता स्टूडियो', nav_orders: 'मेरे ऑर्डर', nav_cart: 'कार्ट',
      hero_explore: 'शिल्प खोजें', hero_sell: 'बेचना शुरू करें',
      studio_title: 'विक्रेता स्टूडियो',
      studio_intro: 'नीचे दिए तीन आसान चरण पूरे करें। फ़ोटो के लिए आप अपने फ़ोन का कैमरा इस्तेमाल कर सकते हैं।',
      glance: 'आपकी दुकान एक नज़र में',
      step1: 'चरण 1 · आपकी दुकान की जानकारी', step1_help: 'ख़रीदारों को बताएँ कि आप कौन हैं और कहाँ काम करते हैं।',
      step2: 'चरण 2 · उत्पाद जोड़ें', step2_help: 'सरल भाषा में लिखें। दिन की रोशनी में खींची 1 से 3 साफ़ फ़ोटो जोड़ें।',
      step3: 'चरण 3 · आपके उत्पाद',
      photos_help: 'अधिकतम 3 फ़ोटो चुनें (हर एक 5 MB से कम)। मोबाइल डेटा बचाने के लिए वे अपने आप छोटी कर दी जाती हैं।',
      preview_title: 'लाइव प्रीव्यू',
      btn_save_profile: 'प्रोफ़ाइल सहेजें', btn_publish: 'उत्पाद प्रकाशित करें', btn_update: 'उत्पाद अपडेट करें'
    }
  };
  const t = k => (I18N[S.lang] && I18N[S.lang][k]) || I18N.en[k] || k;
  function applyLang() {
    document.documentElement.lang = S.lang;
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    $('#langSelect').value = S.lang;
  }

  /* ---------- IndexedDB for uploaded images ---------- */
  const imgCache = new Map(); // key -> data URL
  let idbWarned = false;
  function idb() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      const r = indexedDB.open('kalasetu', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('images');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbPut(key, val) {
    imgCache.set(key, val);
    try {
      const db = await idb();
      await new Promise((res, rej) => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').put(val, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    } catch (e) {
      if (!idbWarned) { idbWarned = true; toast('Image storage is unavailable in this browser. Photos will be lost on refresh.', 'error'); }
    }
  }
  async function idbDel(key) {
    imgCache.delete(key);
    try {
      const db = await idb();
      await new Promise((res, rej) => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').delete(key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    } catch (e) { /* ignore */ }
  }
  async function idbLoadAll() {
    try {
      const db = await idb();
      await new Promise((res, rej) => {
        const tx = db.transaction('images', 'readonly');
        const req = tx.objectStore('images').openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { imgCache.set(c.key, c.value); c.continue(); } };
        tx.oncomplete = res; tx.onerror = () => rej(tx.error);
      });
    } catch (e) { /* ignore */ }
  }
  const srcOf = ref => (ref && ref.startsWith('idb:')) ? (imgCache.get(ref.slice(4)) || '') : (ref || '');

  function compress(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = () => rej(new Error('read'));
      fr.onload = () => {
        const im = new Image();
        im.onerror = () => rej(new Error('decode'));
        im.onload = () => {
          const max = 900;
          const sc = Math.min(1, max / Math.max(im.width, im.height));
          const w = Math.round(im.width * sc), h = Math.round(im.height * sc);
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(im, 0, 0, w, h);
          res(c.toDataURL('image/jpeg', 0.75));
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  /* ---------- placeholders for missing images ---------- */
  const CAT_COL = { jewellery: ['#B5536B', '#F0C4C0'], textiles: ['#2B3A8C', '#B9C4F0'], pottery: ['#C0562F', '#F3C3A0'], art: ['#D9A21B', '#F8E6B0'], decor: ['#1F7A5A', '#B5E0CB'], wood: ['#7A4A2A', '#DDB88C'] };
  function placeholder(cat, name) {
    const [c1, c2] = CAT_COL[cat] || ['#1F2A5C', '#C9CEEE'];
    const label = esc(String(name || catLabel(cat)).slice(0, 26));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${c2}"/><g fill="none" stroke="${c1}" stroke-opacity=".35" stroke-width="3"><circle cx="200" cy="170" r="40"/><circle cx="200" cy="170" r="75"/><circle cx="200" cy="170" r="110"/><circle cx="200" cy="170" r="145"/></g><path d="M130 190c0-40 30-66 70-66s70 26 70 66z" fill="${c1}" fill-opacity=".85"/><text x="200" y="330" text-anchor="middle" font-family="Georgia,serif" font-size="22" fill="${c1}">${label}</text><text x="200" y="360" text-anchor="middle" font-family="sans-serif" font-size="13" fill="${c1}" fill-opacity=".8">photo coming soon</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  window.KS_fb = el => { el.onerror = null; el.src = placeholder(el.dataset.cat, el.dataset.name); };
  window.KS_av = el => {
    const span = document.createElement('div');
    span.className = 'avatar'; span.textContent = initials(el.dataset.name);
    el.replaceWith(span);
  };
  const imgTag = (ref, cat, name, alt, extra = '') => {
    const s = srcOf(ref) || placeholder(cat, name);
    return `<img src="${esc(s)}" alt="${esc(alt || name)}" data-cat="${esc(cat)}" data-name="${esc(name)}" loading="lazy" onerror="KS_fb(this)" ${extra}>`;
  };
  const avatarTag = (s, alt) => s.photo && srcOf(s.photo)
    ? `<img src="${esc(srcOf(s.photo))}" alt="${esc(alt || s.name)}" data-name="${esc(s.name)}" loading="lazy" onerror="KS_av(this)">`
    : `<div class="avatar" aria-hidden="true">${esc(initials(s.name))}</div>`;

  /* ---------- data access ---------- */
  function getSellers() {
    const list = [...D.sellers];
    if (S.profile) list.push(meSeller());
    return list;
  }
  const meSeller = () => ({ id: 'me', name: S.profile.name, shop: S.profile.shop, town: S.profile.town, state: S.profile.state, craft: S.profile.craft, category: S.profile.category, photo: S.profile.photo, bio: S.profile.bio, mine: true });
  const getSeller = id => id === 'me' ? (S.profile ? meSeller() : { id: 'me', name: 'You', shop: 'Your shop', town: '', state: '' }) : D.sellers.find(s => s.id === id);
  function getProducts() {
    const seeds = D.products.map(p => ({ ...p, stock: S.stock[p.id] !== undefined ? S.stock[p.id] : p.stock }));
    return [...seeds, ...S.userProducts];
  }
  const byId = id => getProducts().find(p => p.id === id);
  const sellerLine = s => `${s.shop}${s.town ? ' · ' + s.town + (s.state ? ', ' + s.state : '') : ''}`;

  /* ---------- UI pieces ---------- */
  const heartSvg = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.1C1 8.600 2.800 5 6.200 5c2 0 3.200 1.100 3.800 2 .6-.9 1.800-2 3.800-2 3.400 0 5.200 3.600 3.800 6.900C19.500 16.400 12 21 12 21z" stroke-linejoin="round"/></svg>';

  function card(p, opts = {}) {
    const s = getSeller(p.sellerId) || {};
    const out = p.stock <= 0;
    const wished = S.wish.includes(p.id);
    const media = imgTag(p.images && p.images[0], p.category, p.name, p.name);
    const title = opts.preview ? esc(p.name || 'Product name') : `<a href="#/product/${esc(p.id)}">${esc(p.name)}</a>`;
    return `<article class="card product-card ${opts.preview ? 'preview-card' : ''}">
      ${opts.preview ? `<div class="card-media">${media}</div>` : `<a class="card-media" href="#/product/${esc(p.id)}" tabindex="-1" aria-hidden="true">${media}</a>`}
      ${opts.preview ? '' : `<button class="wish" data-wish="${esc(p.id)}" aria-pressed="${wished}" aria-label="${wished ? 'Remove from' : 'Add to'} favourites: ${esc(p.name)}">${heartSvg}</button>`}
      <div class="card-body">
        <span class="chip ${out ? 'chip-out' : ''}">${out ? 'Out of stock' : esc((catById(p.category) || {}).short || p.category)}</span>
        <h3>${title}</h3>
        <p class="by">${esc(sellerLine(s))}</p>
        <div class="card-foot">
          <div><span class="price">${inr(p.price || 0)}</span>${!out && p.stock <= 5 ? `<div class="stock-note">Only ${p.stock} left</div>` : ''}</div>
          ${opts.preview
            ? '<button class="btn btn-primary btn-sm" type="button" disabled title="Preview only">Add to Cart</button>'
            : `<button class="btn btn-primary btn-sm" data-add="${esc(p.id)}" ${out ? 'disabled' : ''}>${out ? 'Sold out' : 'Add to Cart'}</button>`}
        </div>
      </div>
    </article>`;
  }

  function artisanCard(s) {
    const n = getProducts().filter(p => p.sellerId === s.id).length;
    return `<a class="card artisan-card" href="#/artisan/${esc(s.id)}">
      <div class="portrait">${avatarTag(s, s.name + ' – ' + s.craft)}</div>
      <div class="card-body">
        ${s.mine ? '<span class="demo-tag">Your shop</span>' : '<span class="demo-tag">Demo profile</span>'}
        <h3>${esc(s.name)}</h3>
        <p class="craft-line">${esc(s.craft)}</p>
        <p>${esc(s.town)}, ${esc(s.state)} · ${n} product${n === 1 ? '' : 's'}</p>
      </div>
    </a>`;
  }

  function updateBadges() {
    const n = S.cart.reduce((a, l) => a + l.qty, 0);
    const cb = $('#cartBadge'); cb.textContent = n; cb.hidden = n === 0;
    const wb = $('#wishBadge'); wb.textContent = S.wish.length; wb.hidden = S.wish.length === 0;
  }

  /* ---------- views ---------- */
  function viewHome() {
    const all = getProducts();
    const featured = all.filter(p => p.featured).slice(0, 8);
    const newest = [...all].sort((a, b) => b.added - a.added).slice(0, 4);
    const arts = D.sellers.slice(0, 4);
    return `
    <section class="hero">
      <img class="hero-bg" src="assets/images/hero.jpg" alt="" onerror="this.remove()">
      <div class="container hero-inner">
        <span class="eyebrow">Connecting Craft, Culture and Commerce</span>
        <h1>Handmade in India, straight from the maker’s hands</h1>
        <p class="lead">Discover pottery, textiles, jewellery and art from artisans in small towns and villages, and read the story behind every piece.</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#/explore" data-i18n="hero_explore">${t('hero_explore')}</a>
          <a class="btn btn-ghost-light" href="#/studio" data-i18n="hero_sell">${t('hero_sell')}</a>
        </div>
        <p class="hero-note">Demo marketplace · sample artisans are fictional</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head"><div><span class="eyebrow">Shop by craft</span><h2>Six traditions to explore</h2></div><p>From lac bangles to Madhubani paintings, browse by the craft you love.</p></div>
        <div class="grid grid-cats">
          ${D.categories.map(c => `<a class="cat-tile" href="#/explore/${c.id}"><img src="assets/images/cat-${c.id}.jpg" alt="${esc(c.label)}" data-cat="${c.id}" data-name="${esc(c.short)}" loading="lazy" onerror="KS_fb(this)"><span><strong>${esc(c.label)}</strong><small>${esc(c.blurb)}</small></span></a>`).join('')}
        </div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="container">
        <div class="section-head"><div><span class="eyebrow">Meet the artisans</span><h2>The hands behind the craft</h2></div><a class="btn btn-outline btn-sm" href="#/stories">All artisan stories</a></div>
        <div class="grid grid-artisans">${arts.map(artisanCard).join('')}</div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head"><div><span class="eyebrow">Featured</span><h2>Handpicked for you</h2></div><a class="btn btn-outline btn-sm" href="#/explore">View all products</a></div>
        <div class="grid grid-products">${featured.map(p => card(p)).join('')}</div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="container">
        <div class="section-head"><div><span class="eyebrow">Just in</span><h2>New arrivals</h2></div></div>
        <div class="grid grid-products">${newest.map(p => card(p)).join('')}</div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head"><div><span class="eyebrow">Why it matters</span><h2>How you support local artisans</h2></div></div>
        <div class="steps">
          <div class="step"><span class="num">1</span><h3>Buy directly from makers</h3><p>Every listing shows the artisan, their town and how the piece was made, so you know whose work you are buying.</p></div>
          <div class="step"><span class="num">2</span><h3>Keep traditions alive</h3><p>Steady orders help families continue crafts like ikat, Madhubani and terracotta and pass them to the next generation.</p></div>
          <div class="step"><span class="num">3</span><h3>Share the story</h3><p>Save favourites and tell friends. Craft stories travel further when people share them.</p></div>
        </div>
      </div>
    </section>

    <section class="section" style="padding-top:0">
      <div class="container">
        <div class="cta-band">
          <div>
            <span class="eyebrow" style="color:#FFE7A8">For artisans</span>
            <h2>Open your digital storefront in minutes</h2>
            <p>No technical skills needed. Add your profile, upload photos from your phone, write your craft story and publish.</p>
            <div class="hero-actions"><a class="btn btn-light" href="#/studio">Open Seller Studio</a></div>
          </div>
          <ul class="cta-list"><li>Simple three-step guided setup</li><li>2–3 photos per product with live preview</li><li>English and Hindi instructions</li><li>Works on slow mobile connections</li></ul>
        </div>
      </div>
    </section>`;
  }

  /* Explore */
  const PRICE_RANGES = { all: [0, Infinity, 'Any price'], u500: [0, 499, 'Under ₹500'], r1: [500, 1000, '₹500 – ₹1,000'], r2: [1001, 2000, '₹1,001 – ₹2,000'], r3: [2001, 3500, '₹2,001 – ₹3,500'], o35: [3501, Infinity, 'Above ₹3,500'] };

  function filterProducts() {
    const { q, cat, price, sort } = S.filters;
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const [lo, hi] = PRICE_RANGES[price] || PRICE_RANGES.all;
    const list = getProducts().filter(p => {
      if (cat !== 'all' && p.category !== cat) return false;
      if (p.price < lo || p.price > hi) return false;
      if (terms.length) {
        const s = getSeller(p.sellerId) || {};
        const hay = [p.name, catLabel(p.category), p.material, p.craft, s.name, s.shop, s.town, s.state].join(' ').toLowerCase();
        return terms.every(w => hay.includes(w));
      }
      return true;
    });
    const sorters = {
      featured: (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.added - a.added,
      newest: (a, b) => b.added - a.added,
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price
    };
    return list.sort(sorters[sort] || sorters.featured);
  }

  function viewExplore(arg) {
    if (arg && (arg === 'all' || catById(arg))) { S.filters.cat = arg; }
    const f = S.filters;
    return `
    <div class="container">
      <div class="page-head"><h1>Explore Crafts</h1><p>Search by product, craft, artisan name or town. Every item is made by hand.</p></div>
      <form class="toolbar" id="filterForm" role="search" onsubmit="return false">
        <div class="field"><label for="fQ">Search</label><input id="fQ" type="search" placeholder="e.g. ikat, Jaipur, Radha…" value="${esc(f.q)}"></div>
        <div class="field"><label for="fCat">Category</label><select id="fCat"><option value="all">All categories</option>${D.categories.map(c => `<option value="${c.id}" ${f.cat === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div>
        <div class="field"><label for="fPrice">Price</label><select id="fPrice">${Object.entries(PRICE_RANGES).map(([k, v]) => `<option value="${k}" ${f.price === k ? 'selected' : ''}>${v[2]}</option>`).join('')}</select></div>
        <div class="field"><label for="fSort">Sort by</label><select id="fSort">
          <option value="featured" ${f.sort === 'featured' ? 'selected' : ''}>Featured</option>
          <option value="newest" ${f.sort === 'newest' ? 'selected' : ''}>Newest</option>
          <option value="low" ${f.sort === 'low' ? 'selected' : ''}>Price: low to high</option>
          <option value="high" ${f.sort === 'high' ? 'selected' : ''}>Price: high to low</option></select></div>
        <button class="btn btn-outline btn-sm" type="button" id="fReset">Clear filters</button>
      </form>
      <div id="results" aria-live="polite"></div>
    </div>`;
  }
  let resultTimer = null;
  function renderResults(delay) {
    const box = $('#results');
    if (!box) return;
    clearTimeout(resultTimer);
    const paint = () => {
      const list = filterProducts();
      if (!$('#results')) return;
      box.innerHTML = list.length
        ? `<p class="result-meta">${list.length} product${list.length === 1 ? '' : 's'} found</p><div class="grid grid-products">${list.map(p => card(p)).join('')}</div>`
        : `<div class="empty"><h3>No crafts match your search</h3><p>Try a different word, choose another category or clear the filters.</p><button class="btn btn-primary" id="fReset2">Clear filters</button></div>`;
    };
    if (delay) {
      box.innerHTML = `<div class="grid grid-products">${'<div class="skeleton" aria-hidden="true"></div>'.repeat(6)}</div><span class="sr-only">Loading products…</span>`;
      resultTimer = setTimeout(paint, delay);
    } else paint();
  }

  /* Product detail */
  function viewProduct(id) {
    const p = byId(id);
    if (!p) return notFound('This product is no longer available.');
    const s = getSeller(p.sellerId) || {};
    const out = p.stock <= 0;
    const imgs = (p.images && p.images.length) ? p.images : [''];
    const wished = S.wish.includes(p.id);
    const related = getProducts().filter(x => x.category === p.category && x.id !== p.id).slice(0, 4);
    return `
    <div class="container section" style="padding-top:28px">
      <nav class="breadcrumb" aria-label="Breadcrumb"><a href="#/home">Home</a> / <a href="#/explore/${esc(p.category)}">${esc(catLabel(p.category))}</a> / ${esc(p.name)}</nav>
      <div class="detail">
        <div>
          <div class="gallery-main" id="galleryMain">${imgTag(imgs[0], p.category, p.name, p.name, 'loading="eager"')}</div>
          ${imgs.length > 1 ? `<div class="thumbs" role="list">${imgs.map((r, i) => `<button class="thumb" role="listitem" data-thumb="${i}" aria-label="Show photo ${i + 1}" aria-current="${i === 0}">${imgTag(r, p.category, p.name, 'Photo ' + (i + 1) + ' of ' + p.name)}</button>`).join('')}</div>` : ''}
        </div>
        <div class="detail-info">
          <span class="chip ${out ? 'chip-out' : ''}">${out ? 'Out of stock' : esc(catLabel(p.category))}</span>
          <h1 style="margin-top:10px;font-size:clamp(1.6rem,3vw,2.3rem)">${esc(p.name)}</h1>
          <div class="price">${inr(p.price)}</div>
          <p>${esc(p.desc)}</p>
          <ul class="spec">
            <li><b>Material</b><span>${esc(p.material)}</span></li>
            <li><b>Craftsmanship</b><span>${esc(p.craft)}</span></li>
            <li><b>Availability</b><span>${out ? 'Currently out of stock' : p.stock + ' in stock'}</span></li>
          </ul>
          <div class="buy-row">
            <div class="qty" role="group" aria-label="Quantity">
              <button type="button" data-pq="-1" aria-label="Decrease quantity">−</button>
              <input id="pQty" type="number" min="1" max="${Math.max(1, p.stock)}" value="1" inputmode="numeric" aria-label="Quantity" ${out ? 'disabled' : ''}>
              <button type="button" data-pq="1" aria-label="Increase quantity">+</button>
            </div>
            <button class="btn btn-primary" id="pAdd" data-id="${esc(p.id)}" ${out ? 'disabled' : ''}>${out ? 'Sold out' : 'Add to Cart'}</button>
            <button class="btn btn-outline" data-wish="${esc(p.id)}" aria-pressed="${wished}">${wished ? '♥ Saved' : '♡ Save'}</button>
          </div>
          <div class="story-box"><h3>The story behind this piece</h3><p>${esc(p.story)}</p></div>
          <a class="artisan-box" href="#/artisan/${esc(p.sellerId)}">
            <div class="mini">${avatarTag(s)}</div>
            <div><strong>${esc(s.name)}</strong><p>${esc(s.shop)} · ${esc(s.town)}${s.state ? ', ' + esc(s.state) : ''}</p><p>${s.mine ? 'Your shop' : 'Demo profile'} · view all work →</p></div>
          </a>
        </div>
      </div>
      ${related.length ? `<h2 style="margin-top:48px">More from ${esc(catLabel(p.category))}</h2><div class="grid grid-products">${related.map(x => card(x)).join('')}</div>` : ''}
    </div>`;
  }

  /* Artisans */
  function viewStories() {
    return `<div class="container section" style="padding-top:28px">
      <div class="page-head"><h1>Artisan Stories</h1><p>Meet the makers behind the products. These are <strong>fictional demo profiles</strong> that show how real artisans could present their craft on KalaSetu.</p></div>
      <div class="grid grid-artisans">${getSellers().map(artisanCard).join('')}</div>
    </div>`;
  }
  function viewArtisan(id) {
    const s = getSeller(id);
    if (!s || (id === 'me' && !S.profile)) return notFound('We could not find this artisan.');
    const list = getProducts().filter(p => p.sellerId === id);
    return `<div class="container section" style="padding-top:28px">
      <nav class="breadcrumb"><a href="#/stories">Artisan Stories</a> / ${esc(s.name)}</nav>
      <div class="artisan-hero">
        <div class="big">${avatarTag(s)}</div>
        <div>
          <span class="demo-tag">${s.mine ? 'Your shop' : 'Demo profile'}</span>
          <h1 style="margin-top:8px">${esc(s.name)}</h1>
          <p class="craft-line" style="font-weight:600;color:var(--terracotta)">${esc(s.shop)} · ${esc(s.craft)}</p>
          <p>${esc(s.town)}, ${esc(s.state)}</p>
          <p>${esc(s.bio)}</p>
        </div>
      </div>
      <h2>Products by ${esc(s.name)}</h2>
      ${list.length ? `<div class="grid grid-products">${list.map(p => card(p)).join('')}</div>` : `<div class="empty"><h3>No products yet</h3><p>${s.mine ? 'Add your first product in Seller Studio.' : 'Check back soon.'}</p>${s.mine ? '<a class="btn btn-primary" href="#/studio">Go to Seller Studio</a>' : ''}</div>`}
    </div>`;
  }

  /* Wishlist */
  function viewWishlist() {
    const list = S.wish.map(byId).filter(Boolean);
    return `<div class="container section" style="padding-top:28px">
      <div class="page-head"><h1>Your Favourites</h1><p>Products you have saved. They stay here on this device.</p></div>
      ${list.length ? `<div class="grid grid-products">${list.map(p => card(p)).join('')}</div>` : `<div class="empty"><h3>No favourites yet</h3><p>Tap the heart on any product to save it here.</p><a class="btn btn-primary" href="#/explore">Explore crafts</a></div>`}
    </div>`;
  }

  /* Cart */
  function cartLines() {
    const lines = [];
    let dirty = false;
    S.cart = S.cart.filter(l => {
      const p = byId(l.id);
      if (!p) { dirty = true; return false; }
      if (l.qty > p.stock) { l.qty = Math.max(0, p.stock); dirty = true; }
      if (l.qty < 1) { dirty = true; return false; }
      lines.push({ p, qty: l.qty });
      return true;
    });
    if (dirty) save.cart();
    return lines;
  }
  const cartTotal = lines => lines.reduce((a, l) => a + l.p.price * l.qty, 0);

  function viewCart() {
    const lines = cartLines();
    updateBadges();
    if (!lines.length) return `<div class="container section" style="padding-top:28px"><div class="page-head"><h1>Your Cart</h1></div><div class="empty"><h3>Your cart is empty</h3><p>Browse handmade crafts and add your favourites here.</p><a class="btn btn-primary" href="#/explore">Explore crafts</a></div></div>`;
    return `<div class="container section" style="padding-top:28px">
      <div class="page-head"><h1>Your Cart</h1></div>
      <div class="two-col">
        <div class="panel">${lines.map(({ p, qty }) => {
          const s = getSeller(p.sellerId) || {};
          return `<div class="cart-line">
            <a class="thumbimg" href="#/product/${esc(p.id)}">${imgTag(p.images && p.images[0], p.category, p.name, p.name)}</a>
            <div><h3><a href="#/product/${esc(p.id)}" style="text-decoration:none">${esc(p.name)}</a></h3><p class="by">${esc(s.shop)}</p>
              <div class="qty" role="group" aria-label="Quantity for ${esc(p.name)}">
                <button type="button" data-cq="${esc(p.id)}" data-d="-1" aria-label="Decrease quantity">−</button>
                <input type="number" min="1" max="${p.stock}" value="${qty}" data-cqin="${esc(p.id)}" aria-label="Quantity">
                <button type="button" data-cq="${esc(p.id)}" data-d="1" aria-label="Increase quantity">+</button>
              </div></div>
            <div class="line-total"><strong class="price">${inr(p.price * qty)}</strong><button class="link-btn" data-rm="${esc(p.id)}">Remove</button></div>
          </div>`;
        }).join('')}</div>
        <aside class="panel sticky"><h3>Order summary</h3>
          <div class="sum-row"><span>Items (${lines.reduce((a, l) => a + l.qty, 0)})</span><span>${inr(cartTotal(lines))}</span></div>
          <div class="sum-row"><span>Delivery (demo)</span><span>Free</span></div>
          <div class="sum-row total"><span>Total</span><span>${inr(cartTotal(lines))}</span></div>
          <a class="btn btn-primary" style="width:100%;margin-top:14px" href="#/checkout">Proceed to checkout</a>
          <p class="stock-note" style="margin-top:10px">Checkout is a demo. No payment is taken.</p>
        </aside>
      </div></div>`;
  }

  /* Checkout */
  const STATES = ['Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Other'];
  function viewCheckout() {
    const lines = cartLines();
    if (!lines.length) { location.hash = '#/cart'; return ''; }
    return `<div class="container section" style="padding-top:28px">
      <div class="page-head"><h1>Checkout</h1></div>
      <div class="two-col">
        <form class="panel" id="checkoutForm" novalidate>
          <div class="notice"><strong>Demo checkout.</strong> No payment is processed and no card details are collected. Your delivery details are saved only in this browser.</div>
          <div class="form-grid">
            <div class="field"><label for="cName">Full name *</label><input id="cName" name="name" type="text" autocomplete="name"><p class="err" data-err="name"></p></div>
            <div class="field"><label for="cPhone">Mobile number *</label><input id="cPhone" name="phone" type="tel" inputmode="numeric" maxlength="10" placeholder="10-digit number" autocomplete="tel"><p class="err" data-err="phone"></p></div>
            <div class="field full"><label for="cAddr">Delivery address *</label><textarea id="cAddr" name="address" autocomplete="street-address"></textarea><p class="err" data-err="address"></p></div>
            <div class="field"><label for="cCity">Town / City *</label><input id="cCity" name="city" type="text" autocomplete="address-level2"><p class="err" data-err="city"></p></div>
            <div class="field"><label for="cState">State *</label><select id="cState" name="state"><option value="">Select state</option>${STATES.map(s => `<option>${s}</option>`).join('')}</select><p class="err" data-err="state"></p></div>
            <div class="field"><label for="cPin">PIN code *</label><input id="cPin" name="pin" type="text" inputmode="numeric" maxlength="6" autocomplete="postal-code"><p class="err" data-err="pin"></p></div>
            <div class="field"><span class="label">Payment</span><label style="display:flex;gap:8px;align-items:center;padding:10px 12px;border:1.5px solid var(--line);border-radius:10px;background:#fff"><input type="radio" checked disabled> Pay on delivery (demo)</label><p class="hint" style="font-size:.8rem;color:var(--muted);margin:0">Real payments are not part of this demo.</p></div>
          </div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">Place demo order</button><a class="btn btn-outline" href="#/cart">Back to cart</a></div>
        </form>
        <aside class="panel sticky"><h3>Your order</h3>
          ${lines.map(({ p, qty }) => `<div class="order-item"><span>${esc(p.name)} × ${qty}</span><span>${inr(p.price * qty)}</span></div>`).join('')}
          <div class="sum-row total"><span>Total</span><span>${inr(cartTotal(lines))}</span></div>
        </aside>
      </div></div>`;
  }
  function submitCheckout(form) {
    const v = Object.fromEntries(new FormData(form).entries());
    const errs = {};
    if (!v.name || v.name.trim().length < 2) errs.name = 'Please enter your full name.';
    if (!/^[6-9]\d{9}$/.test((v.phone || '').trim())) errs.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (!v.address || v.address.trim().length < 8) errs.address = 'Please enter your full delivery address.';
    if (!v.city || v.city.trim().length < 2) errs.city = 'Please enter your town or city.';
    if (!v.state) errs.state = 'Please select your state.';
    if (!/^\d{6}$/.test((v.pin || '').trim())) errs.pin = 'PIN code must be 6 digits.';
    showErrors(form, errs);
    if (Object.keys(errs).length) { toast('Please fix the highlighted fields.', 'error'); return; }

    const lines = cartLines();
    if (!lines.length) { toast('Your cart is empty.', 'error'); location.hash = '#/cart'; return; }
    for (const { p, qty } of lines) if (qty > p.stock) { toast(`Not enough stock for “${p.name}”.`, 'error'); location.hash = '#/cart'; return; }

    const order = {
      id: 'KS-' + Date.now().toString(36).toUpperCase(),
      date: new Date().toISOString(),
      status: 'Demo order placed',
      customer: { name: v.name.trim(), phone: v.phone.trim(), address: v.address.trim(), city: v.city.trim(), state: v.state, pin: v.pin.trim() },
      items: lines.map(({ p, qty }) => ({ id: p.id, name: p.name, price: p.price, qty, sellerId: p.sellerId, image: p.images && p.images[0] || '' })),
      total: cartTotal(lines)
    };
    lines.forEach(({ p, qty }) => {
      if (p.sellerId === 'me' || String(p.id).startsWith('u')) {
        const up = S.userProducts.find(x => x.id === p.id); if (up) up.stock = Math.max(0, up.stock - qty);
      } else S.stock[p.id] = Math.max(0, p.stock - qty);
    });
    S.orders.unshift(order);
    S.cart = [];
    save.orders(); save.cart(); save.stock(); save.products();
    updateBadges();
    location.hash = '#/confirmation/' + order.id;
  }
  function viewConfirmation(id) {
    const o = S.orders.find(x => x.id === id);
    if (!o) return notFound('We could not find this order.');
    return `<div class="container section" style="padding-top:36px"><div class="success panel">
      <div class="tick" aria-hidden="true">✓</div>
      <h1>Thank you, ${esc(o.customer.name.split(' ')[0])}!</h1>
      <p>Your <strong>demo order</strong> <strong>${esc(o.id)}</strong> has been placed. Nothing was charged and nothing will be shipped.</p>
      <div style="text-align:left;margin:18px 0">${o.items.map(i => `<div class="order-item"><span>${esc(i.name)} × ${i.qty}</span><span>${inr(i.price * i.qty)}</span></div>`).join('')}
        <div class="sum-row total"><span>Total</span><span>${inr(o.total)}</span></div></div>
      <p class="by">Deliver to: ${esc(o.customer.address)}, ${esc(o.customer.city)}, ${esc(o.customer.state)} – ${esc(o.customer.pin)}</p>
      <div class="hero-actions" style="justify-content:center"><a class="btn btn-primary" href="#/orders">View my orders</a><a class="btn btn-outline" href="#/explore">Keep exploring</a></div>
    </div></div>`;
  }

  /* Orders */
  const fmtDate = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  function viewOrders() {
    return `<div class="container section" style="padding-top:28px">
      <div class="page-head"><h1>My Orders</h1><p>Your demo order history, saved on this device.</p></div>
      ${S.orders.length ? S.orders.map(o => `<div class="order">
        <div class="order-head"><div><strong>${esc(o.id)}</strong><small>${fmtDate(o.date)}</small></div><div><small>Items</small>${o.items.reduce((a, i) => a + i.qty, 0)}</div><div><small>Total</small><strong class="price">${inr(o.total)}</strong></div><div><span class="chip">${esc(o.status)}</span></div><button class="btn btn-outline btn-sm" data-otoggle="${esc(o.id)}" aria-expanded="false">Details</button></div>
        <div class="order-body" id="od-${esc(o.id)}" hidden>
          ${o.items.map(i => `<div class="order-item"><span>${esc(i.name)} × ${i.qty}</span><span>${inr(i.price * i.qty)}</span></div>`).join('')}
          <p class="by" style="margin-top:10px">Deliver to ${esc(o.customer.name)}, ${esc(o.customer.address)}, ${esc(o.customer.city)}, ${esc(o.customer.state)} – ${esc(o.customer.pin)} · ${esc(o.customer.phone)}</p>
        </div></div>`).join('')
        : `<div class="empty"><h3>No orders yet</h3><p>When you place a demo order, it will appear here.</p><a class="btn btn-primary" href="#/explore">Explore crafts</a></div>`}
    </div>`;
  }

  /* Seller Studio */
  function myOrderStats() {
    const mine = S.orders.filter(o => o.items.some(i => i.sellerId === 'me'));
    const sales = S.orders.reduce((a, o) => a + o.items.filter(i => i.sellerId === 'me').reduce((b, i) => b + i.price * i.qty, 0), 0);
    return { mine, sales };
  }
  function viewStudio() {
    const pr = S.profile || {};
    return `<div class="container section" style="padding-top:28px">
      <div class="page-head"><h1 data-i18n="studio_title">${t('studio_title')}</h1><p data-i18n="studio_intro">${t('studio_intro')}</p></div>
      <div class="studio-grid">
        <section aria-labelledby="glanceT"><h2 id="glanceT" style="font-size:1.2rem" data-i18n="glance">${t('glance')}</h2><div class="stats" id="stats"></div></section>

        <section class="box" aria-labelledby="s1t">
          <div class="box-title"><h2 id="s1t" data-i18n="step1">${t('step1')}</h2></div>
          <p class="box-help" data-i18n="step1_help">${t('step1_help')}</p>
          <form id="profileForm" novalidate>
            <div class="form-grid">
              <div class="subbox full"><div class="sub-title">Profile photo (optional)</div>
                <div class="profile-photo"><div class="pp" id="ppPrev"></div>
                  <div class="field"><label for="ppFile" class="btn btn-outline btn-sm" style="cursor:pointer">Choose photo</label><input id="ppFile" class="sr-only" type="file" accept="image/*"><span class="hint" style="font-size:.8rem;color:var(--muted)">A clear face or workshop photo, under 5 MB.</span></div></div></div>
              <div class="field"><label for="pfName">Your name *</label><input id="pfName" name="name" type="text" value="${esc(pr.name)}" placeholder="e.g. Sita Devi"><p class="err" data-err="name"></p></div>
              <div class="field"><label for="pfShop">Shop / business name *</label><input id="pfShop" name="shop" type="text" value="${esc(pr.shop)}" placeholder="e.g. Sita Handicrafts"><p class="err" data-err="shop"></p></div>
              <div class="field"><label for="pfTown">Town / village *</label><input id="pfTown" name="town" type="text" value="${esc(pr.town)}"><p class="err" data-err="town"></p></div>
              <div class="field"><label for="pfState">State *</label><select id="pfState" name="state"><option value="">Select state</option>${STATES.map(s => `<option ${pr.state === s ? 'selected' : ''}>${s}</option>`).join('')}</select><p class="err" data-err="state"></p></div>
              <div class="field"><label for="pfCat">Main craft category *</label><select id="pfCat" name="category"><option value="">Select category</option>${D.categories.map(c => `<option value="${c.id}" ${pr.category === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select><p class="err" data-err="category"></p></div>
              <div class="field"><label for="pfCraft">Your craft *</label><input id="pfCraft" name="craft" type="text" value="${esc(pr.craft)}" placeholder="e.g. Hand block printing"><p class="err" data-err="craft"></p></div>
              <div class="field full"><label for="pfBio">About your shop *</label><textarea id="pfBio" name="bio" placeholder="Tell buyers about your work and your family’s craft.">${esc(pr.bio)}</textarea><p class="err" data-err="bio"></p></div>
            </div>
            <div class="form-actions"><button class="btn btn-indigo" type="submit" data-i18n="btn_save_profile">${t('btn_save_profile')}</button></div>
          </form>
        </section>

        <section class="box b2" aria-labelledby="s2t">
          <div class="box-title"><h2 id="s2t" data-i18n="step2">${t('step2')}</h2></div>
          <p class="box-help" data-i18n="step2_help">${t('step2_help')}</p>
          <div class="notice info" id="lockNote" ${S.profile ? 'hidden' : ''}>Please save your shop profile in Step 1 first.</div>
          <div class="product-split">
            <form id="productForm" novalidate>
              <fieldset id="productFields" ${S.profile ? '' : 'disabled'}>
                <div class="form-grid">
                  <div class="field full"><label for="pTitle">Product name *</label><input id="pTitle" name="name" type="text" maxlength="80" placeholder="e.g. Hand-painted clay diya set"><p class="err" data-err="name"></p></div>
                  <div class="field"><label for="pCat">Category *</label><select id="pCat" name="category"><option value="">Select category</option>${D.categories.map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}</select><p class="err" data-err="category"></p></div>
                  <div class="field"><label for="pPrice">Price in ₹ *</label><input id="pPrice" name="price" type="number" min="1" max="1000000" step="1" inputmode="numeric" placeholder="e.g. 499"><p class="err" data-err="price"></p></div>
                  <div class="field"><label for="pStock">Stock (how many?) *</label><input id="pStock" name="stock" type="number" min="0" max="9999" step="1" inputmode="numeric" placeholder="e.g. 10"><p class="err" data-err="stock"></p></div>
                  <div class="field"><label for="pMat">Material *</label><input id="pMat" name="material" type="text" maxlength="80" placeholder="e.g. Cotton, natural dyes"><p class="err" data-err="material"></p></div>
                  <div class="field full"><label for="pCraft">How is it made? (craft technique) *</label><input id="pCraft" name="craft" type="text" maxlength="100" placeholder="e.g. Hand block printing"><p class="err" data-err="craft"></p></div>
                  <div class="field full"><label for="pDesc">Short description *</label><textarea id="pDesc" name="desc" maxlength="300" placeholder="Size, colour, and how it can be used."></textarea><p class="err" data-err="desc"></p></div>
                  <div class="field full"><label for="pStory">Craft story *</label><textarea id="pStory" name="story" maxlength="500" placeholder="Who made it, how long it takes, and why it is special."></textarea><p class="err" data-err="story"></p></div>
                  <div class="subbox full"><div class="sub-title">Product photos (1 to 3) *</div>
                    <label class="upload-zone" for="pFiles"><strong>Tap to add photos</strong><span style="font-size:.85rem;color:var(--muted)" data-i18n="photos_help">${t('photos_help')}</span><input id="pFiles" type="file" accept="image/*" multiple></label>
                    <p class="err" data-err="images"></p>
                    <div class="img-previews" id="imgPrevs"></div></div>
                </div>
                <div class="form-actions"><button class="btn btn-primary" type="submit" id="publishBtn" data-i18n="btn_publish">${t('btn_publish')}</button><button class="btn btn-outline" type="button" id="cancelEdit" hidden>Cancel editing</button></div>
              </fieldset>
            </form>
            <aside class="sticky"><div class="subbox"><div class="sub-title" data-i18n="preview_title">${t('preview_title')}</div><div id="preview"></div><p class="stock-note" style="margin-top:8px">This is how buyers will see your product card.</p></div></aside>
          </div>
        </section>

        <section class="box b3" aria-labelledby="s3t">
          <div class="box-title"><h2 id="s3t" data-i18n="step3">${t('step3')}</h2></div>
          <p class="box-help">Edit or delete your products. Changes appear in the marketplace straight away.</p>
          <div id="listings"></div>
        </section>

        <section class="box" style="border-top-color:var(--mustard)" aria-labelledby="ordT">
          <h2 id="ordT" style="font-size:1.3rem">Recent demo orders for your products</h2>
          <div id="sellerOrders"></div>
          <div class="form-actions"><button class="btn btn-danger btn-sm" type="button" id="resetDemo">Reset all demo data on this device</button></div>
        </section>
      </div>
    </div>`;
  }

  function studioAfter() {
    renderPPPrev(); renderStats(); renderListings(); renderDraftImages(); renderPreview(); renderSellerOrders();
    if (S.draft.editId) fillProductForm();
  }
  function renderPPPrev() {
    const box = $('#ppPrev'); if (!box) return;
    const name = ($('#pfName') && $('#pfName').value) || (S.profile && S.profile.name) || 'You';
    box.innerHTML = S.profilePhoto && srcOf(S.profilePhoto) ? `<img src="${esc(srcOf(S.profilePhoto))}" alt="Your profile photo">` : `<div class="avatar">${esc(initials(name))}</div>`;
  }
  function renderStats() {
    const box = $('#stats'); if (!box) return;
    const mine = S.userProducts.filter(p => p.sellerId === 'me');
    const units = mine.reduce((a, p) => a + p.stock, 0);
    const { mine: orders, sales } = myOrderStats();
    box.innerHTML = [['Products listed', mine.length], ['Units in stock', units], ['Demo orders', orders.length], ['Estimated sales (demo)', inr(sales)]].map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  }
  function renderListings() {
    const box = $('#listings'); if (!box) return;
    const mine = S.userProducts.filter(p => p.sellerId === 'me');
    box.innerHTML = mine.length ? mine.map(p => `<div class="listing">
      <div class="thumbimg">${imgTag(p.images[0], p.category, p.name, p.name)}</div>
      <div><h3>${esc(p.name)}</h3><p>${esc(catLabel(p.category))} · ${inr(p.price)} · ${p.stock} in stock</p></div>
      <div class="acts"><a class="btn btn-outline btn-sm" href="#/product/${esc(p.id)}">View</a><button class="btn btn-indigo btn-sm" data-edit="${esc(p.id)}">Edit</button><button class="btn btn-danger btn-sm" data-del="${esc(p.id)}">Delete</button></div></div>`).join('')
      : `<div class="empty" style="box-shadow:none;border:1.5px dashed var(--line)"><h3>No products yet</h3><p>Your published products will appear here.</p></div>`;
  }
  function renderSellerOrders() {
    const box = $('#sellerOrders'); if (!box) return;
    const { mine } = myOrderStats();
    box.innerHTML = mine.length ? `<table class="mini-table"><thead><tr><th>Order</th><th>Date</th><th>Your items</th><th>Amount</th></tr></thead><tbody>${mine.slice(0, 6).map(o => {
      const its = o.items.filter(i => i.sellerId === 'me');
      return `<tr><td>${esc(o.id)}</td><td>${fmtDate(o.date)}</td><td>${its.map(i => esc(i.name) + ' × ' + i.qty).join(', ')}</td><td>${inr(its.reduce((a, i) => a + i.price * i.qty, 0))}</td></tr>`;
    }).join('')}</tbody></table>` : `<p class="box-help">No orders yet. Place a demo order for one of your products from the marketplace to see it here.</p>`;
  }
  function renderDraftImages() {
    const box = $('#imgPrevs'); if (!box) return;
    const d = S.draft;
    box.innerHTML = d.images.map((im, i) => `<div class="img-prev ${i === d.main ? 'is-main' : ''}"><img src="${esc(im.url)}" alt="Photo ${i + 1} preview">${i === d.main ? '<span class="tag">Main photo</span>' : ''}
      <div class="acts">${i === d.main ? '' : `<button type="button" data-mainimg="${i}">Make main</button>`}<button type="button" class="del" data-rmimg="${i}">Remove</button></div></div>`).join('');
  }
  function collectProduct() {
    const g = id => { const el = $(id); return el ? el.value : ''; };
    const d = S.draft;
    const imgs = d.images.length ? [d.images[d.main], ...d.images.filter((_, i) => i !== d.main)] : [];
    return { name: g('#pTitle').trim(), category: g('#pCat'), price: g('#pPrice'), stock: g('#pStock'), material: g('#pMat').trim(), craft: g('#pCraft').trim(), desc: g('#pDesc').trim(), story: g('#pStory').trim(), imgs };
  }
  function renderPreview() {
    const box = $('#preview'); if (!box) return;
    const v = collectProduct();
    const p = { id: 'preview', name: v.name || 'Your product name', category: v.category || 'art', price: Number(v.price) || 0, stock: v.stock === '' ? 1 : Number(v.stock), sellerId: 'me', images: v.imgs.map(i => i.url) };
    box.innerHTML = card(p, { preview: true });
  }
  function fillProductForm() {
    const p = S.userProducts.find(x => x.id === S.draft.editId);
    if (!p) return;
    const set = (id, v) => { const el = $(id); if (el) el.value = v; };
    set('#pTitle', p.name); set('#pCat', p.category); set('#pPrice', p.price); set('#pStock', p.stock); set('#pMat', p.material); set('#pCraft', p.craft); set('#pDesc', p.desc); set('#pStory', p.story);
    $('#publishBtn').textContent = t('btn_update'); $('#publishBtn').dataset.i18n = 'btn_update';
    $('#cancelEdit').hidden = false;
  }
  function resetDraft() {
    S.draft = { editId: null, images: [], main: 0 };
    const f = $('#productForm'); if (f) f.reset();
    const b = $('#publishBtn'); if (b) { b.textContent = t('btn_publish'); b.dataset.i18n = 'btn_publish'; }
    const c = $('#cancelEdit'); if (c) c.hidden = true;
    showErrors($('#productForm'), {});
    renderDraftImages(); renderPreview();
  }

  const MAX_BYTES = 5 * 1024 * 1024;
  async function addDraftFiles(files) {
    const d = S.draft;
    const room = 3 - d.images.length;
    if (room <= 0) { toast('You can add up to 3 photos. Remove one first.', 'error'); return; }
    const list = [...files].slice(0, room);
    if (files.length > room) toast(`Only ${room} more photo${room === 1 ? '' : 's'} can be added.`, 'error');
    for (const f of list) {
      if (!f.type.startsWith('image/')) { toast(`“${f.name}” is not an image.`, 'error'); continue; }
      if (f.size > MAX_BYTES) { toast(`“${f.name}” is larger than 5 MB. Please choose a smaller photo.`, 'error'); continue; }
      try { d.images.push({ ref: null, url: await compress(f) }); }
      catch (e) { toast(`Could not read “${f.name}”. Try another photo.`, 'error'); }
    }
    renderDraftImages(); renderPreview();
    const er = $('[data-err="images"]'); if (er) er.textContent = '';
  }

  function showErrors(form, errs) {
    if (!form) return;
    $$('[data-err]', form).forEach(el => { el.textContent = errs[el.dataset.err] || ''; });
    $$('input, select, textarea', form).forEach(el => el.classList.toggle('invalid', !!errs[el.name]));
    const first = Object.keys(errs)[0];
    if (first) { const el = form.querySelector(`[name="${first}"]`) || form.querySelector(`[data-err="${first}"]`); if (el && el.focus) el.focus(); }
  }

  function submitProfile(form) {
    const v = Object.fromEntries(new FormData(form).entries());
    const errs = {};
    if (!v.name || v.name.trim().length < 2) errs.name = 'Please enter your name.';
    if (!v.shop || v.shop.trim().length < 2) errs.shop = 'Please enter your shop name.';
    if (!v.town || v.town.trim().length < 2) errs.town = 'Please enter your town or village.';
    if (!v.state) errs.state = 'Please choose your state.';
    if (!v.category) errs.category = 'Please choose a craft category.';
    if (!v.craft || v.craft.trim().length < 3) errs.craft = 'Please describe your craft in a few words.';
    if (!v.bio || v.bio.trim().length < 15) errs.bio = 'Please write at least a short sentence (15 letters or more).';
    showErrors(form, errs);
    if (Object.keys(errs).length) { toast('Please fix the highlighted fields.', 'error'); return; }
    S.profile = { name: v.name.trim(), shop: v.shop.trim(), town: v.town.trim(), state: v.state, category: v.category, craft: v.craft.trim(), bio: v.bio.trim(), photo: S.profilePhoto };
    save.profile();
    $('#lockNote').hidden = true; $('#productFields').disabled = false;
    renderPPPrev(); renderStats(); renderListings(); renderPreview();
    toast('Profile saved. Now add your first product below.');
    $('#s2t').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function submitProduct(form) {
    if (!S.profile) { toast('Please save your shop profile first.', 'error'); return; }
    const v = collectProduct();
    const errs = {};
    const price = Number(v.price), stock = Number(v.stock);
    if (v.name.length < 3) errs.name = 'Product name needs at least 3 letters.';
    if (!v.category) errs.category = 'Please choose a category.';
    if (v.price === '' || !Number.isFinite(price) || price < 1 || price > 1000000 || !Number.isInteger(price)) errs.price = 'Enter a whole-number price between ₹1 and ₹10,00,000.';
    if (v.stock === '' || !Number.isInteger(stock) || stock < 0 || stock > 9999) errs.stock = 'Enter stock as a whole number from 0 to 9999.';
    if (v.material.length < 2) errs.material = 'Please tell buyers what it is made of.';
    if (v.craft.length < 3) errs.craft = 'Please describe how it is made.';
    if (v.desc.length < 10) errs.desc = 'Description needs at least 10 letters.';
    if (v.story.length < 15) errs.story = 'Please write a short craft story (15 letters or more).';
    if (!v.imgs.length) errs.images = 'Please add at least one product photo.';
    showErrors(form, errs);
    if (Object.keys(errs).length) { toast('Please fix the highlighted fields.', 'error'); return; }

    const btn = $('#publishBtn'); btn.disabled = true;
    const existing = S.draft.editId ? S.userProducts.find(x => x.id === S.draft.editId) : null;
    const id = existing ? existing.id : 'u' + Date.now().toString(36);
    const refs = [];
    for (const im of v.imgs) {
      if (im.ref) { refs.push(im.ref); continue; }
      const key = id + '-' + Math.random().toString(36).slice(2, 8);
      await idbPut(key, im.url);
      refs.push('idb:' + key);
    }
    if (existing) for (const old of existing.images) if (old.startsWith('idb:') && !refs.includes(old)) await idbDel(old.slice(4));
    const prod = { id, name: v.name, category: v.category, price, stock, sellerId: 'me', featured: false, added: existing ? existing.added : Date.now(), images: refs, desc: v.desc, material: v.material, craft: v.craft, story: v.story };
    if (existing) S.userProducts[S.userProducts.indexOf(existing)] = prod; else S.userProducts.push(prod);
    save.products();
    btn.disabled = false;
    toast(existing ? 'Product updated.' : 'Product published! Buyers can see it now.');
    resetDraft(); renderStats(); renderListings();
    $('#s3t').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteProduct(id) {
    const p = S.userProducts.find(x => x.id === id);
    if (!p || !confirm(`Delete “${p.name}”? This cannot be undone.`)) return;
    for (const r of p.images) if (r.startsWith('idb:')) await idbDel(r.slice(4));
    S.userProducts = S.userProducts.filter(x => x.id !== id);
    S.cart = S.cart.filter(l => l.id !== id);
    S.wish = S.wish.filter(w => w !== id);
    if (S.draft.editId === id) resetDraft();
    save.products(); save.cart(); save.wish(); updateBadges();
    renderStats(); renderListings();
    toast('Product deleted.');
  }
  function startEdit(id) {
    const p = S.userProducts.find(x => x.id === id);
    if (!p) return;
    S.draft = { editId: id, images: p.images.map(r => ({ ref: r, url: srcOf(r) })), main: 0 };
    fillProductForm(); renderDraftImages(); renderPreview();
    $('#s2t').scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('Editing “' + p.name + '”. Change what you need and tap Update.');
  }

  /* Not found */
  function notFound(msg) {
    return `<div class="container section"><div class="empty"><h3>Page not found</h3><p>${esc(msg || 'This page does not exist.')}</p><a class="btn btn-primary" href="#/home">Back to home</a></div></div>`;
  }

  /* ---------- router ---------- */
  const TITLES = { home: 'KalaSetu – Connecting Craft, Culture and Commerce', explore: 'Explore Crafts', stories: 'Artisan Stories', studio: 'Seller Studio', cart: 'Your Cart', checkout: 'Checkout', orders: 'My Orders', wishlist: 'Favourites', product: 'Product', artisan: 'Artisan', confirmation: 'Order placed' };
  function render() {
    const raw = location.hash.replace(/^#\/?/, '') || 'home';
    const [name, ...rest] = raw.split('/');
    const arg = decodeURIComponent(rest.join('/'));
    let html;
    switch (name) {
      case 'home': html = viewHome(); break;
      case 'explore': html = viewExplore(arg); break;
      case 'stories': html = viewStories(); break;
      case 'artisan': html = viewArtisan(arg); break;
      case 'product': html = viewProduct(arg); break;
      case 'wishlist': html = viewWishlist(); break;
      case 'cart': html = viewCart(); break;
      case 'checkout': html = viewCheckout(); break;
      case 'confirmation': html = viewConfirmation(arg); break;
      case 'orders': html = viewOrders(); break;
      case 'studio': html = viewStudio(); break;
      default: html = notFound();
    }
    if (html === '') return;
    app.innerHTML = html;
    document.title = (name === 'home' ? '' : (TITLES[name] || 'KalaSetu') + ' · ') + (name === 'home' ? TITLES.home : 'KalaSetu');
    $$('.main-nav a[data-route]').forEach(a => a.removeAttribute('aria-current'));
    const navKey = ({ product: 'explore', artisan: 'stories', confirmation: 'orders', checkout: 'cart' })[name] || name;
    const active = $(`.main-nav a[data-route="${navKey}"]`); if (active) active.setAttribute('aria-current', 'page');
    $('#mainNav').classList.remove('open'); $('#navToggle').setAttribute('aria-expanded', 'false');
    if (name === 'explore') renderResults(280);
    if (name === 'studio') studioAfter();
    updateBadges();
    window.scrollTo(0, 0);
  }

  /* ---------- events ---------- */
  function cartAdd(id, qty = 1) {
    const p = byId(id);
    if (!p) return;
    if (p.stock <= 0) { toast('Sorry, this item is out of stock.', 'error'); return; }
    const line = S.cart.find(l => l.id === id);
    const cur = line ? line.qty : 0;
    const want = cur + qty;
    const n = Math.min(p.stock, want);
    if (want > p.stock) toast(`Only ${p.stock} in stock. Cart updated.`, 'error'); else toast(`Added “${p.name}” to your cart.`);
    if (line) line.qty = n; else S.cart.push({ id, qty: n });
    save.cart(); updateBadges();
  }
  function setCartQty(id, q) {
    const p = byId(id); const line = S.cart.find(l => l.id === id);
    if (!p || !line) return;
    q = Math.floor(Number(q));
    if (!Number.isFinite(q) || q < 1) q = 1;
    if (q > p.stock) { q = p.stock; toast(`Only ${p.stock} in stock.`, 'error'); }
    line.qty = q; save.cart(); app.innerHTML = viewCart(); updateBadges();
  }
  function toggleWish(id) {
    const i = S.wish.indexOf(id);
    if (i >= 0) { S.wish.splice(i, 1); toast('Removed from favourites.'); } else { S.wish.push(id); toast('Saved to favourites.'); }
    save.wish(); updateBadges();
    if (location.hash.startsWith('#/wishlist')) { app.innerHTML = viewWishlist(); return; }
    $$(`[data-wish="${CSS.escape(id)}"]`).forEach(b => {
      const on = S.wish.includes(id);
      b.setAttribute('aria-pressed', on);
      if (b.classList.contains('btn')) b.textContent = on ? '♥ Saved' : '♡ Save';
    });
  }

  document.addEventListener('click', e => {
    const q = sel => e.target.closest(sel);
    let el;
    if ((el = q('[data-add]'))) return cartAdd(el.dataset.add, 1);
    if ((el = q('[data-wish]'))) return toggleWish(el.dataset.wish);
    if ((el = q('#pAdd'))) { const n = Math.max(1, Math.floor(Number($('#pQty').value)) || 1); return cartAdd(el.dataset.id, n); }
    if ((el = q('[data-pq]'))) { const i = $('#pQty'); const max = Number(i.max) || 1; i.value = Math.min(max, Math.max(1, (Number(i.value) || 1) + Number(el.dataset.pq))); return; }
    if ((el = q('[data-thumb]'))) {
      const p = byId(location.hash.split('/')[2] ? decodeURIComponent(location.hash.split('/')[2]) : '');
      if (!p) return;
      const i = Number(el.dataset.thumb);
      $('#galleryMain').innerHTML = imgTag(p.images[i], p.category, p.name, p.name, 'loading="eager"');
      $$('[data-thumb]').forEach(b => b.setAttribute('aria-current', b === el));
      return;
    }
    if ((el = q('[data-cq]'))) { const l = S.cart.find(x => x.id === el.dataset.cq); return l && setCartQty(el.dataset.cq, l.qty + Number(el.dataset.d)); }
    if ((el = q('[data-rm]'))) { S.cart = S.cart.filter(l => l.id !== el.dataset.rm); save.cart(); app.innerHTML = viewCart(); updateBadges(); return toast('Removed from cart.'); }
    if ((el = q('[data-otoggle]'))) { const b = $('#od-' + CSS.escape(el.dataset.otoggle)); b.hidden = !b.hidden; el.setAttribute('aria-expanded', !b.hidden); el.textContent = b.hidden ? 'Details' : 'Hide'; return; }
    if ((el = q('[data-edit]'))) return startEdit(el.dataset.edit);
    if ((el = q('[data-del]'))) return deleteProduct(el.dataset.del);
    if ((el = q('[data-rmimg]'))) { const i = Number(el.dataset.rmimg); S.draft.images.splice(i, 1); if (S.draft.main >= S.draft.images.length) S.draft.main = 0; else if (i < S.draft.main) S.draft.main--; renderDraftImages(); return renderPreview(); }
    if ((el = q('[data-mainimg]'))) { S.draft.main = Number(el.dataset.mainimg); renderDraftImages(); return renderPreview(); }
    if (q('#cancelEdit')) { resetDraft(); return toast('Editing cancelled.'); }
    if (q('#fReset') || q('#fReset2')) { S.filters = { q: '', cat: 'all', price: 'all', sort: 'featured' }; location.hash.startsWith('#/explore/') ? (location.hash = '#/explore') : render(); return; }
    if (q('#resetDemo')) {
      if (!confirm('This clears your profile, products, cart, orders and favourites on this device. Continue?')) return;
      ['ks_userProducts', 'ks_stock', 'ks_profile', 'ks_cart', 'ks_orders', 'ks_wish'].forEach(k => localStorage.removeItem(k));
      try { indexedDB.deleteDatabase('kalasetu'); } catch (err) { /* ignore */ }
      imgCache.clear();
      Object.assign(S, { userProducts: [], stock: {}, profile: null, cart: [], orders: [], wish: [], profilePhoto: null, draft: { editId: null, images: [], main: 0 } });
      toast('Demo data cleared.'); render(); return;
    }
    if (q('#navToggle')) { const n = $('#mainNav'); const open = n.classList.toggle('open'); $('#navToggle').setAttribute('aria-expanded', open); $('#navToggle').setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); }
  });

  document.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'fQ') { S.filters.q = e.target.value; clearTimeout(resultTimer); resultTimer = setTimeout(() => renderResults(0), 200); }
    if (e.target.closest('#productForm')) renderPreview();
    if (id === 'pfName') renderPPPrev();
  });
  document.addEventListener('change', async e => {
    const el = e.target, id = el.id;
    if (id === 'fCat') { S.filters.cat = el.value; renderResults(0); }
    else if (id === 'fPrice') { S.filters.price = el.value; renderResults(0); }
    else if (id === 'fSort') { S.filters.sort = el.value; renderResults(0); }
    else if (id === 'langSelect') { S.lang = el.value; LS.set('ks_lang', S.lang); applyLang(); if (location.hash.startsWith('#/studio')) { const keep = S.draft; render(); S.draft = keep; } }
    else if (el.dataset && el.dataset.cqin) setCartQty(el.dataset.cqin, el.value);
    else if (id === 'pQty') { const max = Number(el.max) || 1; let n = Math.floor(Number(el.value)); if (!Number.isFinite(n) || n < 1) n = 1; el.value = Math.min(max, n); }
    else if (id === 'pFiles') { await addDraftFiles(el.files); el.value = ''; }
    else if (id === 'ppFile') {
      const f = el.files[0]; el.value = '';
      if (!f) return;
      if (!f.type.startsWith('image/')) return toast('Please choose an image file.', 'error');
      if (f.size > MAX_BYTES) return toast('That photo is larger than 5 MB.', 'error');
      try { await idbPut('profile', await compress(f)); S.profilePhoto = 'idb:profile'; renderPPPrev(); toast('Photo added. Remember to save your profile.'); }
      catch (err) { toast('Could not read that photo.', 'error'); }
    }
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'checkoutForm') { e.preventDefault(); submitCheckout(f); }
    else if (f.id === 'profileForm') { e.preventDefault(); submitProfile(f); }
    else if (f.id === 'productForm') { e.preventDefault(); submitProduct(f); }
  });
  window.addEventListener('hashchange', render);

  /* ---------- boot ---------- */
  (async function init() {
    applyLang();
    await idbLoadAll();
    render();
  })();
})();