// =============================================================
// Логика страницы одного товара «АСТ ШИНА» (product.html)
// =============================================================

// Справочники расшифровки индексов нагрузки и скорости
const LOAD_INDEX_KG = {
  "75": 387, "82": 475, "84": 500, "86": 530, "87": 545, "88": 560, "89": 580,
  "90": 600, "91": 615, "92": 630, "93": 650, "94": 670, "95": 690, "96": 710,
  "97": 730, "98": 750, "99": 775, "100": 800, "101": 825, "102": 850, "103": 875,
  "104": 900, "105": 925, "106": 950, "107": 975, "108": 1000, "109": 1030,
  "110": 1060, "111": 1090, "112": 1120, "113": 1150, "114": 1180, "115": 1215,
};

const SPEED_INDEX_KMH = {
  N: 140, P: 150, Q: 160, R: 170, S: 180, T: 190, U: 200,
  H: 210, V: 240, W: 270, Y: 300, ZR: 240,
};

let currentTire = null;
let allProducts = [];
let activePhotoIndex = 0;
let selectedQty = 1;

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPrice(value) {
  return new Intl.NumberFormat("ru-RU").format(Number(value) || 0) + " ₽";
}

function formatDiameter(d) {
  if (!d) return "—";
  return d.toUpperCase().startsWith("R") ? d : "R" + d;
}

function formatSize(tire) {
  const wh = [tire.width, tire.height].filter(Boolean).join("/");
  const d = tire.diameter ? formatDiameter(tire.diameter) : "";
  return [wh, d].filter(Boolean).join(" ") || "Размер не указан";
}

function parsePackCount(sellPack) {
  const match = String(sellPack || "").match(/(\d+)/);
  if (!match) return 1;
  const count = Number(match[1]);
  return count >= 1 && count <= 20 ? count : 1;
}

function describeLoadIndex(index) {
  if (!index) return "—";
  const clean = String(index).trim().split("/")[0];
  const kg = LOAD_INDEX_KG[clean];
  return kg ? `${index} (до ${kg} кг)` : index;
}

function describeSpeedIndex(index) {
  if (!index) return "—";
  const clean = String(index).trim().toUpperCase();
  const kmh = SPEED_INDEX_KMH[clean];
  return kmh ? `${clean} (до ${kmh} км/ч)` : index;
}

function createTireFallbackSvg(tire) {
  const sizeText = escapeHtml(formatSize(tire));
  const titleText = escapeHtml([tire.brand, tire.model].filter(Boolean).join(" ") || "Автошина");
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
      <rect width="600" height="450" fill="#f1f5f9"/>
      <circle cx="300" cy="195" r="88" fill="none" stroke="#cbd5e1" stroke-width="26"/>
      <circle cx="300" cy="195" r="38" fill="none" stroke="#94a3b8" stroke-width="5"/>
      <circle cx="300" cy="195" r="10" fill="#c81e1e"/>
      <text x="300" y="338" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="#0f172a">${sizeText}</text>
      <text x="300" y="372" text-anchor="middle" font-family="Arial,sans-serif" font-size="18" fill="#475569">${titleText}</text>
    </svg>`;
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

// Инициализация темы
function initTheme() {
  const saved = localStorage.getItem("ast-simple-theme") || "light";
  applyTheme(saved);
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = document.body.classList.contains("dark") ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem("ast-simple-theme", next);
  });
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.body.classList.toggle("dark", isDark);
  const icon = document.getElementById("theme-icon");
  if (icon) {
    icon.innerHTML = isDark
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'
      : '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>';
  }
}

// Загрузка товара по параметру ?id=... из адресной строки
async function loadProductPage() {
  const root = document.getElementById("product-root");
  const params = new URLSearchParams(window.location.search);
  const targetId = Number(params.get("id"));

  try {
    const res = await fetch("./data/products.json");
    if (!res.ok) throw new Error("HTTP " + res.status);
    allProducts = await res.json();

    currentTire = allProducts.find((item) => item.id === targetId);
    if (!currentTire) {
      root.innerHTML = `
        <div class="empty-state">
          <h2>Шина не найдена</h2>
          <p>Товар с таким идентификатором отсутствует в выгруженном списке.</p>
          <a href="./index.html" class="btn-primary" style="margin-top:12px;">Вернуться в каталог</a>
        </div>`;
      return;
    }

    document.title = `${currentTire.title} — АСТ ШИНА`;
    selectedQty = parsePackCount(currentTire.sell_pack);
    renderProduct(currentTire);
  } catch (err) {
    root.innerHTML = `
      <div class="empty-state">
        <h2>Не удалось загрузить данные</h2>
        <p>Откройте папку simple-site через локальный HTTP-сервер (например, Live Server или python -m http.server).</p>
      </div>`;
    console.error(err);
  }
}

// Отрисовка карточки товара и похожих предложений
function renderProduct(tire) {
  const root = document.getElementById("product-root");
  const sizeLabel = formatSize(tire);
  const isNew = tire.condition_group === "new";
  const isRunFlat = tire.run_flat.toLowerCase() === "да";
  const fallbackSvg = createTireFallbackSvg(tire);
  const photos =
    tire.images && tire.images.length > 0 ? tire.images.map((p) => `./${p}`) : [fallbackSvg];

  const mainSpecs = [
    ["Производитель", tire.brand || "—"],
    ["Модель", tire.model || "—"],
    ["Ширина профиля", tire.width ? `${tire.width} мм` : "—"],
    ["Высота профиля", tire.height || "—"],
    ["Диаметр", formatDiameter(tire.diameter)],
    ["Сезонность", tire.season || "—"],
    ["Состояние", tire.condition || "—"],
    ["Индекс нагрузки", describeLoadIndex(tire.load_index)],
    ["Индекс скорости", describeSpeedIndex(tire.speed_index)],
    ["Run Flat", tire.run_flat || "—"],
    ["Год выпуска", tire.year ? `${tire.year} г.` : "—"],
    ["Комплектность", tire.sell_pack || tire.quantity_unit || "за шт."],
  ];

  const hasUsedInfo =
    !isNew || Boolean(tire.tread_depth || tire.bulges || tire.side_repairs || tire.other_defects);
  const treadMm = parseFloat(tire.tread_depth);
  const treadPercent = Number.isFinite(treadMm)
    ? Math.max(10, Math.min(100, Math.round((treadMm / 9) * 100)))
    : null;

  // Похожие шины в таком же размере
  const similar = allProducts
    .filter(
      (p) =>
        p.id !== tire.id &&
        p.width === tire.width &&
        p.height === tire.height &&
        p.diameter === tire.diameter
    )
    .slice(0, 4);

  root.innerHTML = `
    <nav class="breadcrumbs" aria-label="Хлебные крошки">
      <a href="./index.html">← Каталог</a>
      <span>/</span>
      <span>${escapeHtml(tire.brand || "Шины")}</span>
      <span>/</span>
      <strong>${escapeHtml(tire.title)}</strong>
    </nav>

    <div class="product-hero">
      <div>
        <div id="gallery-main" class="gallery-main">
          <img id="main-photo-img" src="${escapeHtml(photos[0])}" alt="${escapeHtml(tire.title)}">
          ${
            photos.length > 1
              ? '<button type="button" id="photo-prev" class="gallery-nav prev" aria-label="Предыдущее фото">‹</button><button type="button" id="photo-next" class="gallery-nav next" aria-label="Следующее фото">›</button>'
              : ""
          }
        </div>
        ${
          photos.length > 1
            ? `<div class="gallery-thumbs">
                ${photos
                  .map(
                    (url, idx) =>
                      `<button type="button" class="thumb-btn ${idx === 0 ? "active" : ""}" data-thumb-idx="${idx}"><img src="${escapeHtml(url)}" alt="Фото ${idx + 1}"></button>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>

      <div class="product-panel">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
          <span class="badge ${isNew ? "badge-new" : "badge-used"}">${escapeHtml(tire.condition || (isNew ? "Новое" : "Б/у"))}</span>
          ${tire.season ? `<span class="badge badge-allseason">${escapeHtml(tire.season)}</span>` : ""}
          ${isRunFlat ? '<span class="badge badge-runflat">Run Flat</span>' : ""}
          <span style="margin-left:auto;font-family:var(--font-mono);font-size:12px;color:var(--text-muted);">Арт. ${escapeHtml(tire.external_id)}</span>
        </div>

        <h1 class="product-title">${escapeHtml(tire.title)}</h1>
        <div class="product-size-big tabular-nums">${escapeHtml(sizeLabel)}</div>

        <div class="price-box">
          <div class="price-box-top">
            <div>
              <div class="price-big tabular-nums">${formatPrice(tire.price)} <small style="font-size:14px;font-weight:500;color:var(--text-muted)">${escapeHtml(tire.quantity_unit || "за шт.")}</small></div>
              ${tire.sell_pack ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">Продажа: ${escapeHtml(tire.sell_pack)}</div>` : ""}
            </div>
            <div style="text-align:right;">
              <div style="font-size:12px;color:var(--text-muted);">Итого за <span id="total-qty-label">${selectedQty}</span> шт.</div>
              <div id="total-sum-label" style="font-size:20px;font-weight:800;" class="tabular-nums">${formatPrice(tire.price * selectedQty)}</div>
            </div>
          </div>

          <div class="qty-presets">
            <div class="qty-box">
              <button type="button" id="qty-minus" class="qty-btn" style="width:36px;height:36px;">−</button>
              <span id="qty-val" class="qty-val tabular-nums" style="min-width:34px;">${selectedQty}</span>
              <button type="button" id="qty-plus" class="qty-btn" style="width:36px;height:36px;">+</button>
            </div>
            ${[1, 2, 4]
              .map(
                (q) =>
                  `<button type="button" class="preset-btn tabular-nums ${selectedQty === q ? "active" : ""}" data-preset="${q}">${q} шт.</button>`
              )
              .join("")}
          </div>

          <div class="product-cta-row">
            <button type="button" id="open-order-btn" class="btn-primary">Оформить демо-заявку</button>
            <a href="./index.html" class="btn-details">Назад в каталог</a>
          </div>
        </div>

        <div class="guarantees-grid">
          <div class="guarantee-card">
            <strong>Самовывоз сегодня</strong><br>
            <span style="color:var(--text-secondary)">Астрахань, ул. Рождественского, 35</span>
          </div>
          <div class="guarantee-card">
            <strong>Консультация и шиномонтаж</strong><br>
            <a href="tel:+79276643340" style="font-weight:600">+7 (927) 664-33-40</a>
          </div>
        </div>
      </div>
    </div>

    <div class="product-details-grid">
      <div>
        <section class="info-card">
          <h2>Технические характеристики</h2>
          ${mainSpecs
            .map(
              ([k, v]) =>
                `<div class="spec-row"><span class="spec-label">${escapeHtml(k)}</span><span class="spec-value tabular-nums">${escapeHtml(v)}</span></div>`
            )
            .join("")}
        </section>

        ${
          hasUsedInfo
            ? `<section class="used-card">
                <h2 style="margin:0 0 12px;font-size:18px;font-weight:800;">Оценка состояния и износа</h2>
                ${
                  treadPercent !== null
                    ? `<div class="tread-box">
                        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;">
                          <span>Остаток протектора</span>
                          <span class="tabular-nums">${escapeHtml(tire.tread_depth)} мм</span>
                        </div>
                        <div class="tread-bar-bg"><div class="tread-bar-fill" style="width:${treadPercent}%"></div></div>
                      </div>`
                    : ""
                }
                <div class="spec-row"><span class="spec-label">Шины с грыжами</span><span class="spec-value">${escapeHtml(tire.bulges || "Не указано")}</span></div>
                <div class="spec-row"><span class="spec-label">Боковые ремонты</span><span class="spec-value">${escapeHtml(tire.side_repairs || "Не указано")}</span></div>
                <div class="spec-row"><span class="spec-label">Прочие дефекты</span><span class="spec-value">${escapeHtml(tire.other_defects || "Не указано")}</span></div>
              </section>`
            : ""
        }
      </div>

      <section class="info-card">
        <h2>Описание от магазина</h2>
        <div style="font-size:14px;line-height:1.6;color:var(--text-secondary);">
          ${tire.description_html || "<p>Подробное описание не заполнено.</p>"}
        </div>
      </section>
    </div>

    ${
      similar.length > 0
        ? `<section class="similar-section">
            <h2>Похожие шины в размере ${escapeHtml(sizeLabel)}</h2>
            <div class="catalog-grid">
              ${similar
                .map((sim) => {
                  const sImg =
                    sim.images && sim.images.length > 0
                      ? `./${sim.images[0]}`
                      : createTireFallbackSvg(sim);
                  return `
                    <article class="tire-card">
                      <a href="./product.html?id=${sim.id}" class="card-photo-wrap">
                        <img class="card-photo" src="${escapeHtml(sImg)}" alt="${escapeHtml(sim.title)}" loading="lazy">
                      </a>
                      <div class="card-body">
                        <a href="./product.html?id=${sim.id}" class="card-size tabular-nums">${escapeHtml(formatSize(sim))}</a>
                        <a href="./product.html?id=${sim.id}" class="card-title">${escapeHtml(sim.title)}</a>
                        <div class="card-footer">
                          <div class="card-price-box">
                            <div class="card-price tabular-nums">${formatPrice(sim.price)} <small>/ шт.</small></div>
                            <div class="card-actions"><a href="./product.html?id=${sim.id}" class="btn-details" style="width:100%;">Открыть</a></div>
                          </div>
                        </div>
                      </div>
                    </article>`;
                })
                .join("")}
            </div>
          </section>`
        : ""
    }
  `;

  bindProductEvents(photos, fallbackSvg, tire);
}

function bindProductEvents(photos, fallbackSvg, tire) {
  const mainImg = document.getElementById("main-photo-img");
  mainImg.addEventListener("error", () => {
    mainImg.src = fallbackSvg;
  });

  function showPhoto(index) {
    activePhotoIndex = (index + photos.length) % photos.length;
    mainImg.src = photos[activePhotoIndex];
    document.querySelectorAll(".thumb-btn").forEach((btn, i) => {
      btn.classList.toggle("active", i === activePhotoIndex);
    });
  }

  document.querySelectorAll(".thumb-btn").forEach((btn) => {
    btn.addEventListener("click", () => showPhoto(Number(btn.dataset.thumbIdx)));
  });

  const prevBtn = document.getElementById("photo-prev");
  const nextBtn = document.getElementById("photo-next");
  if (prevBtn) prevBtn.addEventListener("click", (e) => { e.stopPropagation(); showPhoto(activePhotoIndex - 1); });
  if (nextBtn) nextBtn.addEventListener("click", (e) => { e.stopPropagation(); showPhoto(activePhotoIndex + 1); });

  // Лайтбокс
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  document.getElementById("gallery-main").addEventListener("click", () => {
    lightboxImg.src = photos[activePhotoIndex];
    lightbox.classList.add("open");
  });
  document.getElementById("lightbox-close").addEventListener("click", () => lightbox.classList.remove("open"));
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) lightbox.classList.remove("open");
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") lightbox.classList.remove("open");
  });

  // Выбор количества
  function updateQty(next) {
    selectedQty = Math.max(1, Math.min(20, next));
    document.getElementById("qty-val").textContent = String(selectedQty);
    document.getElementById("total-qty-label").textContent = String(selectedQty);
    document.getElementById("total-sum-label").textContent = formatPrice(tire.price * selectedQty);
    document.querySelectorAll(".preset-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.preset) === selectedQty);
    });
  }

  document.getElementById("qty-minus").addEventListener("click", () => updateQty(selectedQty - 1));
  document.getElementById("qty-plus").addEventListener("click", () => updateQty(selectedQty + 1));
  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => updateQty(Number(btn.dataset.preset)));
  });

  // Демо-заявка со страницы товара
  const drawer = document.getElementById("order-drawer");
  const drawerBody = document.getElementById("order-drawer-body");
  document.getElementById("open-order-btn").addEventListener("click", () => {
    drawerBody.innerHTML = `
      <div class="cart-item">
        <img class="cart-item-img" src="${escapeHtml(photos[0])}" alt="${escapeHtml(tire.title)}">
        <div class="cart-item-body">
          <div class="cart-item-title">${escapeHtml(tire.title)}</div>
          <div class="cart-item-sub">${escapeHtml(formatSize(tire))} • ${selectedQty} шт.</div>
          <strong class="tabular-nums">${formatPrice(tire.price * selectedQty)}</strong>
        </div>
      </div>
      <form id="single-order-form" class="order-form">
        <input type="text" class="form-input" required placeholder="Ваше имя *">
        <input type="tel" class="form-input" required placeholder="Телефон * (+7 927 000-00-00)">
        <textarea rows="2" class="form-textarea" placeholder="Комментарий (самовывоз ул. Рождественского, 35 / доставка)"></textarea>
        <button type="submit" class="btn-primary">Отправить заявку</button>
      </form>`;
    drawer.classList.add("open");

    document.getElementById("single-order-form").addEventListener("submit", (e) => {
      e.preventDefault();
      drawerBody.innerHTML = `
        <div class="order-success">
          <h3>Заявка оформлена</h3>
          <p>Шина <strong>${escapeHtml(tire.title)}</strong> (${selectedQty} шт.) — <strong>${formatPrice(tire.price * selectedQty)}</strong>.</p>
          <p style="font-size:12px;margin-top:8px;">Демо-режим: для уточнения наличия звоните +7 (927) 664-33-40.</p>
          <button type="button" id="close-success-btn" class="btn-primary" style="margin-top:12px;width:100%;">Закрыть</button>
        </div>`;
      document.getElementById("close-success-btn").addEventListener("click", () => drawer.classList.remove("open"));
    });
  });

  document.getElementById("order-close-btn").addEventListener("click", () => drawer.classList.remove("open"));
  drawer.addEventListener("click", (e) => {
    if (e.target === drawer) drawer.classList.remove("open");
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();

  // Поиск со страницы товара переводит обратно в каталог с параметром ?search=
  document.getElementById("product-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = document.getElementById("product-search-input").value.trim();
    window.location.href = val ? `./index.html?search=${encodeURIComponent(val)}` : "./index.html";
  });

  loadProductPage();
});
