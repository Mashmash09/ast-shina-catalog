// =============================================================
// Логика главной страницы каталога «АСТ ШИНА» (чистый JS ES6+)
// =============================================================

// Популярные типоразмеры для быстрого выбора в боковом фильтре
const POPULAR_SIZES = [
  { width: "185", height: "65", diameter: "15", label: "185/65 R15" },
  { width: "205", height: "55", diameter: "16", label: "205/55 R16" },
  { width: "225", height: "45", diameter: "17", label: "225/45 R17" },
  { width: "225", height: "40", diameter: "18", label: "225/40 R18" },
  { width: "235", height: "55", diameter: "19", label: "235/55 R19" },
];

// Состояние приложения (хранится в памяти текущей страницы)
const state = {
  allProducts: [],
  filteredProducts: [],
  page: 1,
  pageSize: 48,
  viewMode: "grid", // "grid" или "list"
  selectorCollapsed: false,
  filters: {
    search: "",
    brand: "",
    model: "",
    width: "",
    height: "",
    diameter: "",
    season: "",
    condition: "",
    runFlat: false,
    minPrice: null,
    maxPrice: null,
    sort: "default",
  },
};

// Корзина в обычном JS-массиве (без базы данных и без отправки на сервер)
let cart = [];
let deliveryMethod = "pickup";
let orderCompleted = null;

// --- Вспомогательные функции ---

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

function shortSeason(season) {
  const s = String(season || "").toLowerCase();
  if (s.includes("нешипов")) return "Зимние нешип.";
  if (s.includes("шипов")) return "Зимние шип.";
  if (s.includes("лет")) return "Летние";
  if (s.includes("всесез")) return "Всесезонные";
  return season || "";
}

function getSeasonBadgeClass(season) {
  const s = String(season || "").toLowerCase();
  if (s.includes("лет")) return "badge-summer";
  if (s.includes("зим")) return "badge-winter";
  return "badge-allseason";
}

// Числовая сортировка размеров (поддерживает 14C, 10.5 и текст)
function sortNumericValues(values) {
  return [...values].sort((a, b) => {
    const na = parseFloat(a);
    const nb = parseFloat(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) {
      return na !== nb ? na - nb : a.localeCompare(b, "ru");
    }
    if (!Number.isNaN(na)) return -1;
    if (!Number.isNaN(nb)) return 1;
    return a.localeCompare(b, "ru");
  });
}

// Аккуратная SVG-заглушка на случай ошибки загрузки фотографии
function createTireFallbackSvg(tire) {
  const sizeText = escapeHtml(formatSize(tire));
  const titleText = escapeHtml([tire.brand, tire.model].filter(Boolean).join(" ") || "Автошина");
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="400" height="260" viewBox="0 0 400 260">
      <rect width="400" height="260" fill="#f1f5f9"/>
      <circle cx="200" cy="110" r="56" fill="none" stroke="#cbd5e1" stroke-width="18"/>
      <circle cx="200" cy="110" r="24" fill="none" stroke="#94a3b8" stroke-width="4"/>
      <circle cx="200" cy="110" r="6" fill="#c81e1e"/>
      <text x="200" y="198" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#0f172a">${sizeText}</text>
      <text x="200" y="224" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#475569">${titleText}</text>
    </svg>`;
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

// --- Переключение Светлой / Тёмной темы ---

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
    // Луна для светлой темы, солнце для тёмной
    icon.innerHTML = isDark
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'
      : '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>';
  }
}

// --- Загрузка товаров из JSON ---

async function loadProducts() {
  const countEl = document.getElementById("results-count");
  try {
    const response = await fetch("./data/products.json");
    if (!response.ok) {
      throw new Error("Ошибка HTTP " + response.status);
    }
    state.allProducts = await response.json();

    // Подхватываем поисковый запрос из URL, если перешли со страницы товара
    const urlParams = new URLSearchParams(window.location.search);
    const searchFromUrl = urlParams.get("search");
    if (searchFromUrl) {
      state.filters.search = searchFromUrl;
      state.selectorCollapsed = true;
      document.getElementById("search-input").value = searchFromUrl;
      updateSearchClearBtn();
    }

    populateSelectOptions();
    renderSidebarOptions();
    applyFiltersAndRender();
  } catch (error) {
    countEl.textContent = "Ошибка загрузки каталога";
    document.getElementById("catalog-container").innerHTML = `
      <div class="empty-state">
        <h2>Не удалось загрузить ./data/products.json</h2>
        <p>Если вы открыли HTML двойным кликом по file://, запустите сайт через локальный сервер (например, Live Server в VS Code или python -m http.server).</p>
      </div>`;
    console.error("Ошибка чтения products.json:", error);
  }
}

// --- Заполнение выпадающих списков и боковых фильтров ---

function getUniqueValues(list, key) {
  const set = new Set();
  for (const item of list) {
    if (item[key]) set.add(String(item[key]));
  }
  return Array.from(set);
}

function populateSelectOptions() {
  const brands = getUniqueValues(state.allProducts, "brand").sort((a, b) => a.localeCompare(b, "ru"));
  const widths = sortNumericValues(getUniqueValues(state.allProducts, "width"));
  const heights = sortNumericValues(getUniqueValues(state.allProducts, "height"));
  const diameters = sortNumericValues(getUniqueValues(state.allProducts, "diameter"));

  fillSelect("select-brand", brands, "Производитель");
  updateModelSelect("");
  fillSelect("select-width", widths, "Ширина");
  fillSelect("select-height", heights, "Высота");
  fillSelect(
    "select-diameter",
    diameters.map((d) => ({ value: d, label: formatDiameter(d) })),
    "Радиус"
  );
}

// Синхронизирует видимую подпись select-face с выбранным option (убирает двойные нативные стрелки)
function syncSelectFaces() {
  document.querySelectorAll(".select-wrap").forEach((wrap) => {
    const select = wrap.querySelector("select");
    const faceText = wrap.querySelector(".select-face-text");
    if (!select || !faceText) return;
    const selectedOption = select.options[select.selectedIndex];
    faceText.textContent = selectedOption ? selectedOption.textContent : "";
  });
}

function fillSelect(selectId, items, defaultLabel) {
  const el = document.getElementById(selectId);
  const current = el.value;
  el.innerHTML = `<option value="">${escapeHtml(defaultLabel)}</option>`;

  for (const item of items) {
    const val = typeof item === "string" ? item : item.value;
    const label = typeof item === "string" ? item : item.label;
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    el.appendChild(opt);
  }
  el.value = current;
  syncSelectFaces();
}

// Зависимый список моделей под выбранного производителя
function updateModelSelect(selectedBrand) {
  const source = selectedBrand
    ? state.allProducts.filter((p) => p.brand === selectedBrand)
    : state.allProducts;
  const models = getUniqueValues(source, "model").sort((a, b) => a.localeCompare(b, "ru"));
  const defaultLabel = selectedBrand ? `Модели ${selectedBrand}` : "Все модели";
  fillSelect("select-model", models, defaultLabel);
}

function renderSidebarOptions() {
  // Сезонность
  const seasons = [
    { value: "", label: "Все сезоны" },
    { value: "Летние", label: "Летние" },
    { value: "Зимние нешипованные", label: "Зимние нешипованные" },
    { value: "Зимние шипованные", label: "Зимние шипованные" },
    { value: "Всесезонные", label: "Всесезонные" },
  ];
  const seasonBox = document.getElementById("season-list");
  seasonBox.innerHTML = seasons
    .map(
      (s) => `
      <label class="radio-label ${state.filters.season === s.value ? "active" : ""}">
        <input type="radio" name="season" value="${escapeHtml(s.value)}" ${state.filters.season === s.value ? "checked" : ""}>
        <span>${escapeHtml(s.label)}</span>
      </label>`
    )
    .join("");

  seasonBox.querySelectorAll('input[name="season"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      state.filters.season = e.target.value;
      state.page = 1;
      applyFiltersAndRender();
      renderSidebarOptions();
    });
  });

  // Состояние: Новое, Б/у (все) и конкретные оценки из данных
  const rawConditions = getUniqueValues(state.allProducts, "condition")
    .filter((c) => c !== "Новое")
    .sort((a, b) => a.localeCompare(b, "ru"));
  const conditions = [
    { value: "", label: "Любое" },
    { value: "Новое", label: "Новое" },
    { value: "used_all", label: "Б/у (все)" },
    ...rawConditions.map((c) => ({ value: c, label: c })),
  ];

  const condBox = document.getElementById("condition-list");
  condBox.innerHTML = conditions
    .map(
      (c) => `
      <label class="radio-label ${state.filters.condition === c.value ? "active" : ""}">
        <input type="radio" name="condition" value="${escapeHtml(c.value)}" ${state.filters.condition === c.value ? "checked" : ""}>
        <span>${escapeHtml(c.label)}</span>
      </label>`
    )
    .join("");

  condBox.querySelectorAll('input[name="condition"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      state.filters.condition = e.target.value;
      state.page = 1;
      applyFiltersAndRender();
      renderSidebarOptions();
    });
  });

  // Популярные размеры
  const popBox = document.getElementById("popular-sizes");
  popBox.innerHTML = POPULAR_SIZES.map((sz) => {
    const active =
      state.filters.width === sz.width &&
      state.filters.height === sz.height &&
      state.filters.diameter === sz.diameter;
    return `<button type="button" class="size-chip tabular-nums ${active ? "active" : ""}" data-w="${sz.width}" data-h="${sz.height}" data-d="${sz.diameter}">${sz.label}</button>`;
  }).join("");

  popBox.querySelectorAll(".size-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const { w, h, d } = btn.dataset;
      const isSame =
        state.filters.width === w && state.filters.height === h && state.filters.diameter === d;
      state.filters.width = isSame ? "" : w;
      state.filters.height = isSame ? "" : h;
      state.filters.diameter = isSame ? "" : d;
      syncSelectorDomFromState();
      state.page = 1;
      applyFiltersAndRender();
      renderSidebarOptions();
    });
  });
}

// --- Фильтрация и сортировка по 5+ параметрам ---

function applyFiltersAndRender() {
  const f = state.filters;
  const searchTokens = f.search.trim().toLowerCase().split(/\s+/).filter(Boolean);

  let result = state.allProducts.filter((tire) => {
    // Поиск по названию, бренду, модели, артикулу и размеру (225/40 R18)
    if (searchTokens.length > 0) {
      const haystack = [
        tire.title,
        tire.brand,
        tire.model,
        tire.external_id,
        `${tire.width}/${tire.height}`,
        `r${tire.diameter}`,
      ]
        .join(" ")
        .toLowerCase();
      for (const token of searchTokens) {
        if (!haystack.includes(token)) return false;
      }
    }

    if (f.brand && tire.brand !== f.brand) return false;
    if (f.model && tire.model !== f.model) return false;
    if (f.width && tire.width !== f.width) return false;
    if (f.height && tire.height !== f.height) return false;
    if (f.diameter && tire.diameter !== f.diameter) return false;
    if (f.season && tire.season !== f.season) return false;

    if (f.condition) {
      if (f.condition === "used_all") {
        if (tire.condition_group !== "used") return false;
      } else if (tire.condition !== f.condition) {
        return false;
      }
    }

    if (f.runFlat && tire.run_flat.toLowerCase() !== "да") return false;
    if (f.minPrice !== null && tire.price < f.minPrice) return false;
    if (f.maxPrice !== null && tire.price > f.maxPrice) return false;

    return true;
  });

  // Сортировка результатов
  result = [...result];
  if (f.sort === "price_asc") {
    result.sort((a, b) => a.price - b.price || a.id - b.id);
  } else if (f.sort === "price_desc") {
    result.sort((a, b) => b.price - a.price || a.id - b.id);
  } else if (f.sort === "diameter_asc") {
    result.sort((a, b) => (parseFloat(a.diameter) || 0) - (parseFloat(b.diameter) || 0) || a.price - b.price);
  } else if (f.sort === "diameter_desc") {
    result.sort((a, b) => (parseFloat(b.diameter) || 0) - (parseFloat(a.diameter) || 0) || a.price - b.price);
  } else if (f.sort === "year_desc") {
    result.sort((a, b) => (b.year || 0) - (a.year || 0) || a.price - b.price);
  } else {
    result.sort((a, b) => a.id - b.id);
  }

  state.filteredProducts = result;
  updateSelectorCollapseUI();
  renderActiveChips();
  renderCatalog();
  renderPagination();
}

// --- Отрисовка карточек и активных фильтров ---

function renderActiveChips() {
  const f = state.filters;
  const chips = [];
  if (f.search) chips.push({ key: "search", label: `Поиск: ${f.search}` });
  if (f.brand) chips.push({ key: "brand", label: `Бренд: ${f.brand}` });
  if (f.model) chips.push({ key: "model", label: `Модель: ${f.model}` });
  if (f.width) chips.push({ key: "width", label: `Ширина: ${f.width}` });
  if (f.height) chips.push({ key: "height", label: `Высота: ${f.height}` });
  if (f.diameter) chips.push({ key: "diameter", label: `Диаметр: ${formatDiameter(f.diameter)}` });
  if (f.season) chips.push({ key: "season", label: `Сезон: ${f.season}` });
  if (f.condition) {
    chips.push({
      key: "condition",
      label: `Состояние: ${f.condition === "used_all" ? "Б/у (все)" : f.condition}`,
    });
  }
  if (f.runFlat) chips.push({ key: "runFlat", label: "Run Flat" });
  if (f.minPrice !== null) chips.push({ key: "minPrice", label: `От ${formatPrice(f.minPrice)}` });
  if (f.maxPrice !== null) chips.push({ key: "maxPrice", label: `До ${formatPrice(f.maxPrice)}` });

  const container = document.getElementById("active-chips");
  if (chips.length === 0) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML =
    chips
      .map(
        (ch) =>
          `<button type="button" class="active-chip" data-key="${ch.key}">${escapeHtml(ch.label)} ✕</button>`
      )
      .join("") +
    `<button type="button" id="chips-clear-all" class="clear-chips-btn">Сбросить все</button>`;

  container.querySelectorAll(".active-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.key;
      if (key === "runFlat") state.filters.runFlat = false;
      else if (key === "minPrice" || key === "maxPrice") state.filters[key] = null;
      else state.filters[key] = "";

      if (key === "brand") state.filters.model = "";
      syncSelectorDomFromState();
      renderSidebarOptions();
      state.page = 1;
      applyFiltersAndRender();
    });
  });

  document.getElementById("chips-clear-all").addEventListener("click", resetAllFilters);
}

function renderCatalog() {
  const container = document.getElementById("catalog-container");
  const countEl = document.getElementById("results-count");
  const total = state.filteredProducts.length;

  countEl.textContent = `Найдено ${new Intl.NumberFormat("ru-RU").format(total)} позиций`;
  container.className = state.viewMode === "list" ? "catalog-list" : "catalog-grid";

  if (total === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>По выбранным параметрам шины не найдены</h3>
        <p>Попробуйте смягчить фильтры или сбросить подбор.</p>
        <button type="button" id="empty-reset-btn" class="btn-primary">Сбросить фильтры</button>
      </div>`;
    document.getElementById("empty-reset-btn").addEventListener("click", resetAllFilters);
    return;
  }

  const start = (state.page - 1) * state.pageSize;
  const pageItems = state.filteredProducts.slice(start, start + state.pageSize);

  container.innerHTML = pageItems.map((tire) => buildCardHtml(tire)).join("");

  // Навешиваем обработчик ошибки фото (SVG-заглушка) и кнопку «В корзину»
  container.querySelectorAll("img.card-photo").forEach((img) => {
    img.addEventListener("error", () => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = "1";
      const tireId = Number(img.dataset.tireId);
      const tire = state.allProducts.find((p) => p.id === tireId);
      if (tire) img.src = createTireFallbackSvg(tire);
    });
  });

  container.querySelectorAll("button[data-add-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tireId = Number(btn.dataset.addId);
      addToCart(tireId);
    });
  });
}

function buildCardHtml(tire) {
  const sizeLabel = formatSize(tire);
  const packCount = parsePackCount(tire.sell_pack);
  const isNew = tire.condition_group === "new";
  const isRunFlat = tire.run_flat.toLowerCase() === "да";
  const imgSrc =
    tire.images && tire.images.length > 0 ? `./${tire.images[0]}` : createTireFallbackSvg(tire);
  const modelLine = [tire.brand, tire.model].filter(Boolean).join(" ") || tire.title;
  const indices = [tire.load_index, tire.speed_index].filter(Boolean).join("");
  const fullName = indices ? `${modelLine} ${indices}` : modelLine;
  const linkHref = `./product.html?id=${tire.id}`;
  const btnText = packCount > 1 ? `В корзину (${packCount})` : "В корзину";

  const badgesHtml = `
    <div class="card-badges-top">
      <span class="badge ${isNew ? "badge-new" : "badge-used"}">${escapeHtml(tire.condition || (isNew ? "Новое" : "Б/у"))}</span>
      ${isRunFlat ? '<span class="badge badge-runflat">RunFlat</span>' : ""}
    </div>`;

  const seasonHtml = tire.season
    ? `<span class="badge ${getSeasonBadgeClass(tire.season)}">${escapeHtml(shortSeason(tire.season))}</span>`
    : "";

  const metaHtml = `
    <div class="card-meta">
      ${tire.year ? `<span class="tabular-nums">${tire.year} г.</span>` : ""}
      ${tire.tread_depth ? `<span class="meta-tread">${escapeHtml(tire.tread_depth)} мм</span>` : ""}
      <span>${escapeHtml(tire.sell_pack || "Поштучно")}</span>
    </div>`;

  if (state.viewMode === "list") {
    return `
      <article class="tire-row">
        <a href="${linkHref}" class="card-photo-wrap">
          <img class="card-photo" data-tire-id="${tire.id}" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(tire.title)}" loading="lazy">
          ${badgesHtml}
        </a>
        <div class="tire-row-info">
          <div class="card-row-top">
            <a href="${linkHref}" class="card-size tabular-nums">${escapeHtml(sizeLabel)}</a>
            ${seasonHtml}
          </div>
          <a href="${linkHref}" class="card-title">${escapeHtml(fullName)}</a>
          ${metaHtml}
        </div>
        <div class="tire-row-right">
          <div class="card-price tabular-nums">${formatPrice(tire.price)} <small>/ шт.</small></div>
          <div class="card-actions">
            <button type="button" class="btn-cart" data-add-id="${tire.id}">${btnText}</button>
            <a href="${linkHref}" class="btn-details">Подробнее</a>
          </div>
        </div>
      </article>`;
  }

  return `
    <article class="tire-card">
      <a href="${linkHref}" class="card-photo-wrap">
        <img class="card-photo" data-tire-id="${tire.id}" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(tire.title)}" loading="lazy">
        ${badgesHtml}
      </a>
      <div class="card-body">
        <div class="card-row-top">
          <a href="${linkHref}" class="card-size tabular-nums">${escapeHtml(sizeLabel)}</a>
          ${seasonHtml}
        </div>
        <a href="${linkHref}" class="card-title">${escapeHtml(fullName)}</a>
        ${metaHtml}
        <div class="card-footer">
          <div class="card-price-box">
            <div>
              <div class="card-price tabular-nums">${formatPrice(tire.price)} <small>/ шт.</small></div>
              <div class="card-pack tabular-nums">${
                packCount > 1
                  ? `${formatPrice(tire.price * packCount)} (${escapeHtml(tire.sell_pack)})`
                  : escapeHtml(tire.sell_pack || "Поштучно")
              }</div>
            </div>
            <div class="card-actions">
              <button type="button" class="btn-cart" data-add-id="${tire.id}">${btnText}</button>
              <a href="${linkHref}" class="btn-details">Подробнее</a>
            </div>
          </div>
        </div>
      </div>
    </article>`;
}

// --- Пагинация ---

function renderPagination() {
  const nav = document.getElementById("pagination");
  const totalPages = Math.max(1, Math.ceil(state.filteredProducts.length / state.pageSize));
  if (totalPages <= 1) {
    nav.innerHTML = "";
    return;
  }

  const pages = getPageNumbers(state.page, totalPages);
  nav.innerHTML = `
    <div class="pagination-info tabular-nums">Страница ${state.page} из ${totalPages}</div>
    <div class="pagination-buttons">
      <button type="button" class="page-btn" data-page="${state.page - 1}" ${state.page <= 1 ? "disabled" : ""}>←</button>
      ${pages
        .map((p) =>
          p === "..."
            ? '<span style="padding:0 6px;color:var(--text-muted)">...</span>'
            : `<button type="button" class="page-btn tabular-nums ${p === state.page ? "active" : ""}" data-page="${p}">${p}</button>`
        )
        .join("")}
      <button type="button" class="page-btn" data-page="${state.page + 1}" ${state.page >= totalPages ? "disabled" : ""}>→</button>
    </div>`;

  nav.querySelectorAll("button[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.page);
      if (target >= 1 && target <= totalPages && target !== state.page) {
        state.page = target;
        renderCatalog();
        renderPagination();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  });
}

function getPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const res = [1];
  if (current > 3) res.push("...");
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) {
    res.push(i);
  }
  if (current < total - 2) res.push("...");
  res.push(total);
  return res;
}

// --- Корзина и демо-заявка (в памяти текущей страницы) ---

function addToCart(tireId) {
  const tire = state.allProducts.find((p) => p.id === tireId);
  if (!tire) return;
  orderCompleted = null;

  const stepQty = parsePackCount(tire.sell_pack);
  const existing = cart.find((item) => item.id === tireId);
  if (existing) {
    existing.quantity += stepQty;
  } else {
    cart.push({
      id: tire.id,
      title: tire.title,
      sizeLabel: formatSize(tire),
      season: tire.season,
      condition: tire.condition,
      sellPack: tire.sell_pack,
      price: tire.price,
      image: tire.images && tire.images.length > 0 ? `./${tire.images[0]}` : createTireFallbackSvg(tire),
      quantity: stepQty,
    });
  }
  updateCartBadge();
  openCartDrawer();
}

function updateCartBadge() {
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById("cart-badge").textContent = String(totalCount);
}

function openCartDrawer() {
  renderCartDrawer();
  const drawer = document.getElementById("cart-drawer");
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
}

function closeCartDrawer() {
  const drawer = document.getElementById("cart-drawer");
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
}

function renderCartDrawer() {
  const body = document.getElementById("cart-drawer-body");
  const footer = document.getElementById("cart-drawer-footer");

  if (orderCompleted) {
    body.innerHTML = `
      <div class="order-success">
        <h3>Заявка оформлена</h3>
        <p>Номер заявки: <strong>${escapeHtml(orderCompleted.number)}</strong></p>
        <p>Позиций: ${orderCompleted.qty} шт. на сумму <strong>${formatPrice(orderCompleted.sum)}</strong>.</p>
        <p style="font-size:12px;margin-top:8px;">Демо-заявка сформирована локально. Для реального заказа звоните +7 (927) 664-33-40.</p>
        <button type="button" id="order-done-close" class="btn-primary" style="margin-top:14px;width:100%;">Продолжить подбор</button>
      </div>`;
    footer.innerHTML = "";
    document.getElementById("order-done-close").addEventListener("click", () => {
      orderCompleted = null;
      closeCartDrawer();
    });
    return;
  }

  if (cart.length === 0) {
    body.innerHTML = `
      <div class="empty-state" style="margin-top:0;">
        <h3>Корзина пуста</h3>
        <p>Добавьте шины из каталога, чтобы оформить демонстрационную заявку.</p>
      </div>`;
    footer.innerHTML = "";
    return;
  }

  body.innerHTML = cart
    .map(
      (item) => `
      <div class="cart-item">
        <img class="cart-item-img" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}">
        <div class="cart-item-body">
          <div class="cart-item-title">${escapeHtml(item.title)}</div>
          <div class="cart-item-sub">${escapeHtml(item.sizeLabel)} • ${escapeHtml(item.condition)}</div>
          <div class="cart-item-controls">
            <div class="qty-box">
              <button type="button" class="qty-btn" data-qty-id="${item.id}" data-delta="-1">−</button>
              <span class="qty-val tabular-nums">${item.quantity}</span>
              <button type="button" class="qty-btn" data-qty-id="${item.id}" data-delta="1">+</button>
            </div>
            <strong class="tabular-nums">${formatPrice(item.price * item.quantity)}</strong>
            <button type="button" class="drawer-close" data-remove-id="${item.id}" aria-label="Удалить">✕</button>
          </div>
        </div>
      </div>`
    )
    .join("");

  const totalItems = cart.reduce((sum, i) => sum + i.quantity, 0);
  const totalAmount = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  footer.innerHTML = `
    <div class="cart-total-row">
      <span>Всего шин: ${totalItems} шт.</span>
      <span class="cart-total-sum tabular-nums">${formatPrice(totalAmount)}</span>
    </div>
    <form id="demo-order-form" class="order-form">
      <input id="order-name" type="text" class="form-input" required placeholder="Ваше имя *">
      <input id="order-phone" type="tel" class="form-input" required placeholder="Телефон * (+7 927 000-00-00)">
      <div class="delivery-toggle">
        <button type="button" class="delivery-option ${deliveryMethod === "pickup" ? "active" : ""}" data-delivery="pickup">
          <strong>Самовывоз</strong><br><small>ул. Рождественского, 35</small>
        </button>
        <button type="button" class="delivery-option ${deliveryMethod === "delivery" ? "active" : ""}" data-delivery="delivery">
          <strong>Доставка</strong><br><small>По Астрахани и ТК</small>
        </button>
      </div>
      <textarea id="order-comment" rows="2" class="form-textarea" placeholder="Комментарий к заказу (необязательно)"></textarea>
      <button type="submit" class="btn-primary">Оформить заявку</button>
    </form>`;

  body.querySelectorAll("button[data-qty-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.qtyId);
      const delta = Number(btn.dataset.delta);
      const item = cart.find((x) => x.id === id);
      if (!item) return;
      item.quantity += delta;
      if (item.quantity <= 0) cart = cart.filter((x) => x.id !== id);
      updateCartBadge();
      renderCartDrawer();
    });
  });

  body.querySelectorAll("button[data-remove-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.removeId);
      cart = cart.filter((x) => x.id !== id);
      updateCartBadge();
      renderCartDrawer();
    });
  });

  footer.querySelectorAll("button[data-delivery]").forEach((btn) => {
    btn.addEventListener("click", () => {
      deliveryMethod = btn.dataset.delivery;
      renderCartDrawer();
    });
  });

  document.getElementById("demo-order-form").addEventListener("submit", (e) => {
    e.preventDefault();
    orderCompleted = {
      number: "AST-" + String(Date.now()).slice(-6),
      qty: totalItems,
      sum: totalAmount,
    };
    cart = [];
    updateCartBadge();
    renderCartDrawer();
  });
}

// --- Слушатели событий и синхронизация формы ---

function updateSizePreview() {
  const w = document.getElementById("select-width").value || "225";
  const h = document.getElementById("select-height").value || "40";
  const d = document.getElementById("select-diameter").value || "18";
  document.getElementById("size-preview").textContent = `${w}/${h} ${formatDiameter(d)}`;
}

function syncSelectorDomFromState() {
  document.getElementById("select-brand").value = state.filters.brand;
  updateModelSelect(state.filters.brand);
  document.getElementById("select-model").value = state.filters.model;
  document.getElementById("select-width").value = state.filters.width;
  document.getElementById("select-height").value = state.filters.height;
  document.getElementById("select-diameter").value = state.filters.diameter;
  document.getElementById("runflat-checkbox").checked = state.filters.runFlat;
  document.getElementById("price-min").value = state.filters.minPrice ?? "";
  document.getElementById("price-max").value = state.filters.maxPrice ?? "";
  document.getElementById("search-input").value = state.filters.search;
  document.getElementById("sort-select").value = state.filters.sort;
  syncSelectFaces();
  updateSearchClearBtn();
  updateSizePreview();
}

function updateSelectorCollapseUI() {
  const form = document.getElementById("selector-form");
  const btn = document.getElementById("toggle-selector-btn");
  form.classList.toggle("hidden", state.selectorCollapsed);
  btn.textContent = state.selectorCollapsed ? "Показать подбор" : "Свернуть";
}

function updateSearchClearBtn() {
  const input = document.getElementById("search-input");
  const clearBtn = document.getElementById("search-clear");
  clearBtn.classList.toggle("visible", input.value.trim().length > 0);
}

function resetAllFilters() {
  state.filters = {
    search: "",
    brand: "",
    model: "",
    width: "",
    height: "",
    diameter: "",
    season: "",
    condition: "",
    runFlat: false,
    minPrice: null,
    maxPrice: null,
    sort: "default",
  };
  state.page = 1;
  syncSelectorDomFromState();
  renderSidebarOptions();
  applyFiltersAndRender();
}

function bindEvents() {
  // Выбор бренда динамически обновляет список моделей и видимую подпись
  document.getElementById("select-brand").addEventListener("change", (e) => {
    updateModelSelect(e.target.value);
    document.getElementById("select-model").value = "";
    syncSelectFaces();
  });

  document.getElementById("select-model").addEventListener("change", syncSelectFaces);

  ["select-width", "select-height", "select-diameter"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => {
      syncSelectFaces();
      updateSizePreview();
    });
  });

  // Отправка формы подбора по 5 параметрам
  document.getElementById("selector-form").addEventListener("submit", (e) => {
    e.preventDefault();
    state.filters.brand = document.getElementById("select-brand").value;
    state.filters.model = document.getElementById("select-model").value;
    state.filters.width = document.getElementById("select-width").value;
    state.filters.height = document.getElementById("select-height").value;
    state.filters.diameter = document.getElementById("select-diameter").value;
    state.page = 1;
    applyFiltersAndRender();
    renderSidebarOptions();
  });

  document.getElementById("reset-all-btn").addEventListener("click", resetAllFilters);

  document.getElementById("toggle-selector-btn").addEventListener("click", () => {
    state.selectorCollapsed = !state.selectorCollapsed;
    updateSelectorCollapseUI();
  });

  // Поиск в шапке (автоматически сворачивает блок подбора)
  const searchInput = document.getElementById("search-input");
  searchInput.addEventListener("input", updateSearchClearBtn);

  document.getElementById("search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    state.filters.search = searchInput.value.trim();
    if (state.filters.search) state.selectorCollapsed = true;
    state.page = 1;
    applyFiltersAndRender();
  });

  document.getElementById("search-clear").addEventListener("click", () => {
    searchInput.value = "";
    state.filters.search = "";
    updateSearchClearBtn();
    state.page = 1;
    applyFiltersAndRender();
  });

  // Run Flat и цена
  document.getElementById("runflat-checkbox").addEventListener("change", (e) => {
    state.filters.runFlat = e.target.checked;
    state.page = 1;
    applyFiltersAndRender();
  });

  document.getElementById("price-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const minVal = document.getElementById("price-min").value;
    const maxVal = document.getElementById("price-max").value;
    state.filters.minPrice = minVal ? Number(minVal) : null;
    state.filters.maxPrice = maxVal ? Number(maxVal) : null;
    state.page = 1;
    applyFiltersAndRender();
    document.getElementById("sidebar").classList.remove("mobile-open");
  });

  // Сортировка, число на странице и Сетка / Список
  document.getElementById("sort-select").addEventListener("change", (e) => {
    state.filters.sort = e.target.value;
    state.page = 1;
    syncSelectFaces();
    applyFiltersAndRender();
  });

  document.querySelectorAll(".pagesize-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pagesize-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.pageSize = Number(btn.dataset.size) || 48;
      state.page = 1;
      renderCatalog();
      renderPagination();
    });
  });

  document.getElementById("view-grid-btn").addEventListener("click", () => {
    state.viewMode = "grid";
    document.getElementById("view-grid-btn").classList.add("active");
    document.getElementById("view-list-btn").classList.remove("active");
    renderCatalog();
  });

  document.getElementById("view-list-btn").addEventListener("click", () => {
    state.viewMode = "list";
    document.getElementById("view-list-btn").classList.add("active");
    document.getElementById("view-grid-btn").classList.remove("active");
    renderCatalog();
  });

  // Мобильный сайдбар фильтров и корзина
  document.getElementById("open-sidebar-btn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.add("mobile-open");
  });
  document.getElementById("close-sidebar-btn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.remove("mobile-open");
  });

  document.getElementById("cart-open-btn").addEventListener("click", openCartDrawer);
  document.getElementById("cart-close-btn").addEventListener("click", closeCartDrawer);
  document.getElementById("cart-drawer").addEventListener("click", (e) => {
    if (e.target.id === "cart-drawer") closeCartDrawer();
  });
}

// Запуск при открытии страницы
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  bindEvents();
  loadProducts();
});
