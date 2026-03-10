/* ==============================================
   NEXASHOP STOREFRONT LOGIC
   Rendering · Cart · Stock Sync · Checkout
   ============================================== */

'use strict';

const PRODUCTS_KEY = 'nexashop_products';
const CART_KEY     = 'nexashop_cart';

/* ---------- Storage Helpers ---------- */

function getProducts() {
  try {
    return JSON.parse(localStorage.getItem(PRODUCTS_KEY)) || [];
  } catch {
    return [];
  }
}

function saveProducts(products) {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
}

function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

/* ---------- DOM References ---------- */

const productsGrid      = document.getElementById('products-grid');
const cartSidebar       = document.getElementById('cart-sidebar');
const cartOverlay       = document.getElementById('cart-overlay');
const cartItemsWrap     = document.getElementById('cart-items-wrap');
const cartBadge         = document.getElementById('cart-badge');
const cartHeaderCount   = document.getElementById('cart-header-count');
const cartSubtotal      = document.getElementById('cart-subtotal');
const cartFooter        = document.getElementById('cart-footer');
const storeSearch       = document.getElementById('store-search');
const categoryChips     = document.getElementById('category-chips');
const sortSelect        = document.getElementById('sort-select');
const resultsCount      = document.getElementById('results-count');
const btnCartToggle     = document.getElementById('cart-toggle');
const btnCartClose      = document.getElementById('cart-close');
const btnCheckout       = document.getElementById('btn-checkout');
const btnContinue       = document.getElementById('btn-continue');
const checkoutModal     = document.getElementById('checkout-modal');
const checkoutClose     = document.getElementById('checkout-close');
const checkoutDesc      = document.getElementById('checkout-desc');
const storeHeader       = document.getElementById('store-header');

/* ---------- State ---------- */

let activeCategory = '';
let activeSearch   = '';
let activeSort     = 'default';

/* ---------- Toast ---------- */

let toastTimer = null;
function showToast(message, type = 'added') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className   = `s-toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

/* ---------- Cart Open / Close ---------- */

function openCart() {
  cartSidebar.classList.add('open');
  cartOverlay.classList.add('visible');
  btnCartToggle.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
}

function closeCart() {
  cartSidebar.classList.remove('open');
  cartOverlay.classList.remove('visible');
  btnCartToggle.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
}

btnCartToggle.addEventListener('click', () => {
  cartSidebar.classList.contains('open') ? closeCart() : openCart();
});
btnCartClose.addEventListener('click', closeCart);
cartOverlay.addEventListener('click', closeCart);
btnContinue.addEventListener('click', closeCart);

/* ---------- Cart Badge Bump Animation ---------- */

function bumpBadge() {
  cartBadge.classList.remove('bump');
  void cartBadge.offsetWidth; // reflow
  cartBadge.classList.add('bump');
}

/* ---------- Update Cart UI ---------- */

function updateCartUI() {
  const cart = getCart();
  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalPrice = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  cartBadge.textContent       = totalItems;
  cartHeaderCount.textContent = totalItems;
  cartSubtotal.textContent    = `$${totalPrice.toFixed(2)}`;

  if (cart.length === 0) {
    cartItemsWrap.innerHTML = `
      <div class="cart-empty">
        <i class="fas fa-bag-shopping"></i>
        <p>Your cart is empty.<br>Add some products to get started!</p>
      </div>`;
    cartFooter.style.display = 'none';
    return;
  }

  cartFooter.style.display = '';

  cartItemsWrap.innerHTML = cart.map(item => `
    <div class="cart-item" data-id="${escHtml(item.id)}">
      <img class="ci-thumb"
        src="${escHtml(item.imageUrl || 'https://placehold.co/56x56/1a1a2e/94a3b8?text=N')}"
        alt="${escHtml(item.name)}"
        onerror="this.src='https://placehold.co/56x56/1a1a2e/94a3b8?text=N'">
      <div class="ci-body">
        <span class="ci-name">${escHtml(item.name)}</span>
        <span class="ci-price">$${item.price.toFixed(2)} each</span>
        <div class="ci-controls">
          <button class="qty-btn" data-action="dec" data-id="${escHtml(item.id)}" aria-label="Decrease quantity">&#8722;</button>
          <span class="qty-count">${item.qty}</span>
          <button class="qty-btn" data-action="inc" data-id="${escHtml(item.id)}" aria-label="Increase quantity">&#43;</button>
        </div>
      </div>
      <button class="ci-remove" data-id="${escHtml(item.id)}" aria-label="Remove ${escHtml(item.name)} from cart">
        <i class="fas fa-xmark"></i>
      </button>
    </div>`).join('');
}

/* ---------- Add to Cart ---------- */

function addToCart(productId) {
  const products = getProducts();
  const idx = products.findIndex(p => p.id === productId);

  if (idx === -1) { showToast('Product not found.', 'error'); return; }

  const product = products[idx];

  if (product.stock <= 0) { showToast('This item is out of stock.', 'error'); return; }

  /* Decrement stock immediately in localStorage */
  products[idx] = { ...product, stock: product.stock - 1 };
  saveProducts(products);

  /* Add or increment in cart */
  const cart    = getCart();
  const cartIdx = cart.findIndex(c => c.id === productId);

  if (cartIdx !== -1) {
    cart[cartIdx].qty += 1;
  } else {
    cart.push({
      id:       product.id,
      name:     product.name,
      price:    product.price,
      imageUrl: product.imageUrl || '',
      qty:      1,
    });
  }

  saveCart(cart);
  updateCartUI();
  bumpBadge();
  reRenderGrid();        /* refresh card to reflect new stock */
  showToast(`"${product.name}" added to cart!`, 'added');
}

/* ---------- Remove from Cart (all qty) ---------- */

function removeFromCart(productId) {
  const cart    = getCart();
  const cartIdx = cart.findIndex(c => c.id === productId);
  if (cartIdx === -1) return;

  const qtyToRestore = cart[cartIdx].qty;

  /* Restore stock */
  const products = getProducts();
  const pIdx     = products.findIndex(p => p.id === productId);
  if (pIdx !== -1) {
    products[pIdx] = { ...products[pIdx], stock: products[pIdx].stock + qtyToRestore };
    saveProducts(products);
  }

  cart.splice(cartIdx, 1);
  saveCart(cart);
  updateCartUI();
  bumpBadge();
  reRenderGrid();
  showToast('Item removed from cart.', 'removed');
}

/* ---------- Change Quantity (+/-) ---------- */

function changeQty(productId, delta) {
  const cart    = getCart();
  const cartIdx = cart.findIndex(c => c.id === productId);
  if (cartIdx === -1) return;

  const products = getProducts();
  const pIdx     = products.findIndex(p => p.id === productId);

  if (delta === 1) {
    /* Check stock availability */
    if (pIdx !== -1 && products[pIdx].stock <= 0) {
      showToast('No more stock available.', 'error');
      return;
    }
    if (pIdx !== -1) {
      products[pIdx] = { ...products[pIdx], stock: products[pIdx].stock - 1 };
      saveProducts(products);
    }
    cart[cartIdx].qty += 1;
  } else if (delta === -1) {
    if (cart[cartIdx].qty <= 1) {
      removeFromCart(productId);
      return;
    }
    if (pIdx !== -1) {
      products[pIdx] = { ...products[pIdx], stock: products[pIdx].stock + 1 };
      saveProducts(products);
    }
    cart[cartIdx].qty -= 1;
  }

  saveCart(cart);
  updateCartUI();
  bumpBadge();
  reRenderGrid();
}

/* ---------- Cart Item Event Delegation ---------- */

cartItemsWrap.addEventListener('click', (e) => {
  const removeBtn = e.target.closest('.ci-remove');
  if (removeBtn) { removeFromCart(removeBtn.dataset.id); return; }

  const qtyBtn = e.target.closest('.qty-btn');
  if (qtyBtn) {
    const delta = qtyBtn.dataset.action === 'inc' ? 1 : -1;
    changeQty(qtyBtn.dataset.id, delta);
  }
});

/* ---------- Checkout ---------- */

btnCheckout.addEventListener('click', () => {
  const cart = getCart();
  if (cart.length === 0) return;

  const itemCount = cart.reduce((s, c) => s + c.qty, 0);
  checkoutDesc.textContent =
    `Thank you! ${itemCount} item${itemCount > 1 ? 's' : ''} ordered successfully. Stock has been updated.`;

  /* Clear cart – stock already decremented at add-to-cart time */
  saveCart([]);
  updateCartUI();
  closeCart();
  bumpBadge();
  reRenderGrid();

  /* Show modal */
  checkoutModal.classList.add('active');
});

checkoutClose.addEventListener('click', () => checkoutModal.classList.remove('active'));
checkoutModal.addEventListener('click', (e) => {
  if (e.target === checkoutModal) checkoutModal.classList.remove('active');
});

/* ---------- Render Products ---------- */

function getFilteredSortedProducts() {
  let products = getProducts();

  /* Filter by category */
  if (activeCategory) {
    products = products.filter(p => p.category === activeCategory);
  }

  /* Filter by search */
  if (activeSearch) {
    const q = activeSearch.toLowerCase();
    products = products.filter(p =>
      p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
  }

  /* Sort */
  switch (activeSort) {
    case 'price-asc':  products.sort((a, b) => a.price - b.price);          break;
    case 'price-desc': products.sort((a, b) => b.price - a.price);          break;
    case 'name-asc':   products.sort((a, b) => a.name.localeCompare(b.name)); break;
    case 'stock-desc': products.sort((a, b) => b.stock - a.stock);          break;
  }

  return products;
}

function renderProducts() {
  const products = getFilteredSortedProducts();
  const cart     = getCart();

  resultsCount.textContent = `${products.length} product${products.length !== 1 ? 's' : ''}`;

  if (products.length === 0) {
    const allProducts = getProducts();
    productsGrid.innerHTML = allProducts.length === 0
      ? `<div class="empty-products">
           <i class="fas fa-store-slash"></i>
           <h3>No products yet</h3>
           <p>The store inventory is empty. Head to the admin dashboard to add products.</p>
           <a class="btn-go-admin" href="../admin/index.html">
             <i class="fas fa-plus"></i> Add Products
           </a>
         </div>`
      : `<div class="empty-products">
           <i class="fas fa-magnifying-glass"></i>
           <h3>No results found</h3>
           <p>No products match your current filters. Try a different search or category.</p>
         </div>`;
    return;
  }

  productsGrid.innerHTML = products.map(p => {
    const cartItem = cart.find(c => c.id === p.id);
    const isOOS    = p.stock === 0;
    const isLow    = p.stock > 0 && p.stock <= 5;
    const inCartQty = cartItem ? cartItem.qty : 0;

    const lowPill  = isLow  ? `<span class="low-stock-pill"><i class="fas fa-fire"></i> Only ${p.stock} left</span>` : '';
    const oosMark  = isOOS  ? `<div class="oos-overlay">Out of Stock</div>` : '';

    const btnContent = isOOS
      ? `<i class="fas fa-ban"></i> Out of Stock`
      : inCartQty > 0
        ? `<i class="fas fa-bag-shopping"></i> Add More <span class="in-cart-count">${inCartQty}</span>`
        : `<i class="fas fa-bag-shopping"></i> Add to Cart`;

    return `
      <div class="product-card${isOOS ? ' out-of-stock' : ''}">
        <div class="card-img-wrap">
          <img
            src="${escHtml(p.imageUrl || 'https://placehold.co/400x220/111128/94a3b8?text=No+Image')}"
            alt="${escHtml(p.name)}"
            loading="lazy"
            onerror="this.src='https://placehold.co/400x220/111128/94a3b8?text=No+Image'">
          <span class="card-cat-ribbon">${escHtml(p.category)}</span>
          ${lowPill}
          ${oosMark}
        </div>
        <div class="card-body">
          <h3 class="card-name">${escHtml(p.name)}</h3>
          <div class="card-meta">
            <span class="card-price">$${p.price.toFixed(2)}</span>
            <span class="stock-info${isLow ? ' low' : isOOS ? ' none' : ''}">
              ${isOOS ? 'Out of stock' : `${p.stock} in stock`}
            </span>
          </div>
          <button
            class="btn-add-cart"
            data-id="${escHtml(p.id)}"
            ${isOOS ? 'disabled' : ''}
            aria-label="Add ${escHtml(p.name)} to cart">
            ${btnContent}
          </button>
        </div>
      </div>`;
  }).join('');
}

/* Re-render without rebuilding categories (used after cart changes) */
function reRenderGrid() {
  renderProducts();
}

/* ---------- Category Chips ---------- */

function buildCategoryChips() {
  const products   = getProducts();
  const categories = [...new Set(products.map(p => p.category))].sort();

  /* Keep the "All" chip, add category chips */
  const allChip = categoryChips.querySelector('[data-category=""]');
  categoryChips.innerHTML = '';
  categoryChips.appendChild(allChip);

  categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className    = 'chip';
    btn.dataset.category = cat;
    btn.textContent  = cat;
    btn.setAttribute('aria-pressed', 'false');
    categoryChips.appendChild(btn);
  });

  activateChip(activeCategory);
}

function activateChip(category) {
  categoryChips.querySelectorAll('.chip').forEach(btn => {
    const isActive = btn.dataset.category === category;
    btn.classList.toggle('chip-active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });
}

categoryChips.addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  activeCategory = chip.dataset.category;
  activateChip(activeCategory);
  renderProducts();
});

/* ---------- Search ---------- */

storeSearch.addEventListener('input', () => {
  activeSearch = storeSearch.value.trim();
  renderProducts();
});

/* ---------- Sort ---------- */

sortSelect.addEventListener('change', () => {
  activeSort = sortSelect.value;
  renderProducts();
});

/* ---------- Header scroll effect ---------- */

window.addEventListener('scroll', () => {
  storeHeader.classList.toggle('scrolled', window.scrollY > 20);
}, { passive: true });

/* ---------- Keyboard: close modal on Escape ---------- */

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (checkoutModal.classList.contains('active')) {
      checkoutModal.classList.remove('active');
    } else if (cartSidebar.classList.contains('open')) {
      closeCart();
    }
  }
});

/* ---------- Product Grid Event Delegation ---------- */

productsGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-add-cart');
  if (btn && !btn.disabled) {
    addToCart(btn.dataset.id);
  }
});

/* ---------- XSS Safety ---------- */

function escHtml(str) {
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
}

/* ---------- Storage Change (cross-tab sync) ---------- */

window.addEventListener('storage', (e) => {
  if (e.key === PRODUCTS_KEY || e.key === CART_KEY) {
    buildCategoryChips();
    renderProducts();
    updateCartUI();
  }
});

/* ---------- Initialize ---------- */

(function init() {
  updateCartUI();
  buildCategoryChips();
  renderProducts();
})();
