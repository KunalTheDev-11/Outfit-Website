import { NATIVE_CATALOG, validateCatalog } from './catalog.js';
import {
  buildShortlistText,
  formatMoneyUSD,
  sanitizeStoredEntries,
} from './runway-math.js';

const STORAGE_KEY = 'runway-styling-bag-v3';
const ALLOWED_HOST = 'nike-makknzjs.myshopify.com';

export class StylingBag {
  constructor() {
    this.byVariant = null;
    this.entries = [];
    this.toastTimer = 0;

    this.dialog = document.getElementById('bag-dialog');
    this.openBtn = document.getElementById('open-bag');
    this.closeBtn = document.getElementById('close-bag');
    this.itemsEl = document.getElementById('bag-items');
    this.totalEl = document.getElementById('bag-total');
    this.exportBtn = document.getElementById('export-bag');
    this.toastEl = document.getElementById('bag-status');

    this.entries = this.load();
    this.updateCounts();
    this.bindEvents();
  }

  ensureCatalog() {
    if (this.byVariant) return this.byVariant;
    if (!NATIVE_CATALOG) {
      throw new Error('The product list could not load.');
    }
    this.byVariant = validateCatalog(NATIVE_CATALOG);
    return this.byVariant;
  }

  load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      return sanitizeStoredEntries(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // Ignore storage quota or sandbox errors
    }
  }

  totalQuantity() {
    return this.entries.reduce((sum, entry) => sum + entry.quantity, 0);
  }

  updateCounts() {
    const count = String(this.totalQuantity());
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = count;
    });
  }

  showToast(message) {
    if (!this.toastEl) return;
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-on');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-on');
    }, 2500);
  }

  async add(items) {
    const byVariant = this.ensureCatalog();
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Please choose an available size.');
    }

    const validated = [];
    for (const item of items) {
      const id = Number(item.id);
      const qty = Math.max(1, Math.min(20, Number(item.quantity) || 1));
      const found = byVariant.get(id);
      if (!found || !found.variant.a) {
        throw new Error('Please choose an available size.');
      }
      validated.push({ id, quantity: qty });
    }

    for (const next of validated) {
      const existing = this.entries.find((e) => e.id === next.id);
      if (existing) {
        existing.quantity = Math.min(20, existing.quantity + next.quantity);
      } else if (this.entries.length < 50) {
        this.entries.push({ id: next.id, quantity: next.quantity });
      }
    }

    this.save();
    this.updateCounts();
    if (this.dialog && this.dialog.open) {
      this.render();
    }

    this.showToast(
      validated.length === 1
        ? 'Piece saved to your styling bag'
        : 'Look saved to your styling bag',
    );
  }

  remove(variantId) {
    this.entries = this.entries.filter((e) => e.id !== variantId);
    this.save();
    this.updateCounts();
    this.render();
  }

  assertAllowedUrl(urlString) {
    let parsed;
    try {
      parsed = new URL(urlString);
    } catch {
      throw new Error('Invalid product link.');
    }
    if (parsed.hostname !== ALLOWED_HOST) {
      throw new Error('Unexpected product link host.');
    }
    return parsed.href;
  }

  render() {
    if (!this.itemsEl || !this.totalEl || !this.exportBtn) return;

    const byVariant = this.ensureCatalog();
    this.itemsEl.replaceChildren();

    const validEntries = this.entries.filter((entry) => byVariant.has(entry.id));
    if (validEntries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'bag-note';
      empty.textContent =
        'Your styling bag is empty. Choose a size beside a piece to save it.';
      this.itemsEl.appendChild(empty);
      this.totalEl.textContent = '';
      this.exportBtn.disabled = true;
      return;
    }

    let subtotal = 0;

    for (const entry of validEntries) {
      const { item, variant } = byVariant.get(entry.id);
      const href = this.assertAllowedUrl(item.url);
      const lineTotal = item.price * entry.quantity;
      subtotal += lineTotal;

      const row = document.createElement('div');
      row.className = 'bag-row';

      const img = document.createElement('img');
      img.src = item.image;
      img.alt = item.name;
      img.width = 60;
      img.height = 80;
      img.loading = 'lazy';
      img.decoding = 'async';

      const details = document.createElement('div');
      details.className = 'bag-row-details';

      const h3 = document.createElement('h3');
      h3.textContent = item.name;

      const meta = document.createElement('p');
      meta.textContent = `Size ${variant.o.join(' / ')} · Quantity ${entry.quantity} · ${formatMoneyUSD(item.price)}`;

      const link = document.createElement('a');
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'View original piece ↗';

      details.append(h3, meta, link);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'bag-remove';
      removeBtn.setAttribute('aria-label', `Remove ${item.name}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => this.remove(entry.id));

      row.append(img, details, removeBtn);
      this.itemsEl.appendChild(row);
    }

    this.totalEl.textContent = `Reference subtotal ${formatMoneyUSD(subtotal)}`;
    this.exportBtn.disabled = false;
  }

  exportShortlist() {
    if (this.entries.length === 0) return;
    const byVariant = this.ensureCatalog();
    const text = buildShortlistText(this.entries, byVariant);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'runway-outfit-shortlist.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  open() {
    if (!this.dialog) return;
    this.render();
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  close() {
    if (this.dialog && this.dialog.open) {
      this.dialog.close();
    }
  }

  bindEvents() {
    if (this.openBtn) {
      this.openBtn.addEventListener('click', () => this.open());
    }
    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => this.close());
    }
    if (this.exportBtn) {
      this.exportBtn.addEventListener('click', () => this.exportShortlist());
    }
    if (this.dialog) {
      this.dialog.addEventListener('click', (event) => {
        const rect = this.dialog.getBoundingClientRect();
        const outside =
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom;
        if (outside) {
          this.close();
        }
      });
    }
  }
}
