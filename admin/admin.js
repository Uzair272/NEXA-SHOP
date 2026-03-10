/* ==============================================
   NEXASHOP ADMIN LOGIC
   CRUD · Validation · Search · Stats
   ============================================== */

'use strict';

const STORAGE_KEY = 'nexashop_products';

/* ---------- Storage Helpers ---------- */

function getProducts() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveProducts(products) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- DOM References ---------- */

const form           = document.getElementById('product-form');
const editIdInput    = document.getElementById('edit-id');
const inpName        = document.getElementById('inp-name');
const inpPrice       = document.getElementById('inp-price');
const inpStock       = document.getElementById('inp-stock');
const inpCategory    = document.getElementById('inp-category');
const inpImage       = document.getElementById('inp-image');
const imgPreview     = document.getElementById('img-preview');
const imgPlaceholder = document.getElementById('img-placeholder');
const btnSubmit      = document.getElementById('btn-submit');
const btnSubmitText  = document.getElementById('btn-submit-text');
const submitIcon     = document.getElementById('submit-icon');
const btnCancel      = document.getElementById('btn-cancel');
const formHeading    = document.getElementById('form-heading');
const tableBody      = document.getElementById('table-body');
const productCount   = document.getElementById('product-count');
const inpSearch      = document.getElementById('inp-search');
const selCategory    = document.getElementById('sel-category');
const btnLoadDemo    = document.getElementById('btn-load-demo');
const deleteModal    = document.getElementById('delete-modal');
const modalCancel    = document.getElementById('modal-cancel');
const modalConfirm   = document.getElementById('modal-confirm');

/* ---------- Toast Notification ---------- */

let toastTimer = null;
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  toast.textContent = `${icons[type] || ''} ${message}`;
  toast.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
}

/* ---------- Validation ---------- */

function clearErrors() {
  ['err-name', 'err-price', 'err-stock', 'err-category'].forEach(id => {
    document.getElementById(id).textContent = '';
  });
  [inpName, inpPrice, inpStock, inpCategory].forEach(el => el.classList.remove('is-invalid'));
}

function validateForm() {
  clearErrors();
  let valid = true;

  const name     = inpName.value.trim();
  const price    = parseFloat(inpPrice.value);
  const stock    = parseInt(inpStock.value, 10);
  const category = inpCategory.value.trim();

  if (!name) {
    setError('err-name', inpName, 'Product name is required.');
    valid = false;
  } else if (name.length < 2) {
    setError('err-name', inpName, 'Name must be at least 2 characters.');
    valid = false;
  }

  if (inpPrice.value === '') {
    setError('err-price', inpPrice, 'Price is required.');
    valid = false;
  } else if (isNaN(price) || price <= 0) {
    setError('err-price', inpPrice, 'Price must be greater than $0.');
    valid = false;
  }

  if (inpStock.value === '') {
    setError('err-stock', inpStock, 'Stock quantity is required.');
    valid = false;
  } else if (isNaN(stock) || stock < 1 || !Number.isInteger(stock)) {
    setError('err-stock', inpStock, 'Stock must be a whole number ≥ 1.');
    valid = false;
  }

  if (!category) {
    setError('err-category', inpCategory, 'Category is required.');
    valid = false;
  }

  return valid;
}

function setError(errorId, inputEl, message) {
  document.getElementById(errorId).textContent = message;
  inputEl.classList.add('is-invalid');
}

/* ---------- Form Submit (Add / Edit) ---------- */

form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateForm()) return;

  const products = getProducts();
  const editId   = editIdInput.value;

  const productData = {
    name:     inpName.value.trim(),
    price:    parseFloat(parseFloat(inpPrice.value).toFixed(2)),
    stock:    parseInt(inpStock.value, 10),
    category: inpCategory.value.trim(),
    imageUrl: inpImage.value.trim(),
  };

  if (editId) {
    /* ---- Edit mode ---- */
    const idx = products.findIndex(p => p.id === editId);
    if (idx !== -1) {
      products[idx] = { ...products[idx], ...productData };
      showToast('Product updated successfully!', 'success');
    }
    exitEditMode();
  } else {
    /* ---- Add mode ---- */
    products.push({ id: generateId(), ...productData, createdAt: new Date().toISOString() });
    showToast('Product added!', 'success');
  }

  saveProducts(products);
  form.reset();
  resetImagePreview();
  renderTable();
  updateStats();
  updateCategoryFilter();
});

/* ---------- Edit Mode ---------- */

function enterEditMode(id) {
  const product = getProducts().find(p => p.id === id);
  if (!product) return;

  inpName.value     = product.name;
  inpPrice.value    = product.price;
  inpStock.value    = product.stock;
  inpCategory.value = product.category;
  inpImage.value    = product.imageUrl || '';
  editIdInput.value = id;

  formHeading.textContent   = 'Edit Product';
  btnSubmitText.textContent = 'Save Changes';
  submitIcon.className      = 'fas fa-floppy-disk';
  btnCancel.style.display   = 'inline-flex';

  updateImagePreview(product.imageUrl || '');
  clearErrors();

  /* Scroll form into view smoothly */
  form.closest('.panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function exitEditMode() {
  editIdInput.value         = '';
  formHeading.textContent   = 'Add Product';
  btnSubmitText.textContent = 'Add Product';
  submitIcon.className      = 'fas fa-plus';
  btnCancel.style.display   = 'none';
}

btnCancel.addEventListener('click', () => {
  exitEditMode();
  form.reset();
  resetImagePreview();
  clearErrors();
});

/* ---------- Delete ---------- */

let pendingDeleteId = null;

function requestDelete(id) {
  pendingDeleteId = id;
  deleteModal.classList.add('active');
}

modalCancel.addEventListener('click', closeModal);
deleteModal.addEventListener('click', (e) => {
  if (e.target === deleteModal) closeModal();
});

function closeModal() {
  deleteModal.classList.remove('active');
  pendingDeleteId = null;
}

modalConfirm.addEventListener('click', () => {
  if (!pendingDeleteId) return;
  let products = getProducts().filter(p => p.id !== pendingDeleteId);
  saveProducts(products);
  closeModal();
  renderTable();
  updateStats();
  updateCategoryFilter();
  showToast('Product deleted.', 'info');
});

/* ---------- Image Preview ---------- */

inpImage.addEventListener('input', () => updateImagePreview(inpImage.value.trim()));

function updateImagePreview(url) {
  if (url) {
    imgPreview.src = url;
    imgPreview.style.display = 'block';
    imgPlaceholder.style.display = 'none';
    imgPreview.onerror = () => resetImagePreview();
  } else {
    resetImagePreview();
  }
}

function resetImagePreview() {
  imgPreview.style.display     = 'none';
  imgPreview.src               = '';
  imgPlaceholder.style.display = 'flex';
}

/* ---------- Render Table ---------- */

function renderTable(products = null) {
  const allProducts = getProducts();
  const toRender    = products !== null ? products : allProducts;

  productCount.textContent = allProducts.length;

  if (toRender.length === 0) {
    tableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="5">
          <div class="empty-state">
            <i class="fas fa-box-open"></i>
            <p>${allProducts.length === 0
              ? 'No products yet. Add your first product using the form.'
              : 'No products match your search.'}</p>
          </div>
        </td>
      </tr>`;
    return;
  }

  tableBody.innerHTML = toRender.map(p => {
    const stockBadgeClass = p.stock === 0 ? 'badge-out' : p.stock <= 5 ? 'badge-low' : 'badge-stock';
    const stockLabel = p.stock === 0 ? 'Out of Stock' : p.stock;
    const thumb = p.imageUrl
      ? `<img class="prod-thumb" src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" onerror="this.src='https://placehold.co/42x42/1a1a2e/94a3b8?text=N'">`
      : `<img class="prod-thumb" src="https://placehold.co/42x42/1a1a2e/94a3b8?text=N" alt="No image">`;

    return `
      <tr class="row-enter">
        <td>
          <div class="prod-cell">
            ${thumb}
            <span class="prod-name" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
          </div>
        </td>
        <td><span class="badge badge-price">$${p.price.toFixed(2)}</span></td>
        <td><span class="badge badge-cat">${escapeHtml(p.category)}</span></td>
        <td><span class="badge ${stockBadgeClass}">${stockLabel}</span></td>
        <td>
          <div class="action-btns">
            <button class="tbl-btn tbl-btn-edit" onclick="enterEditMode('${p.id}')">
              <i class="fas fa-pen"></i> Edit
            </button>
            <button class="tbl-btn tbl-btn-del" onclick="requestDelete('${p.id}')">
              <i class="fas fa-trash"></i> Delete
            </button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

/* Safety: escape html to prevent XSS */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

/* ---------- Stats ---------- */

function updateStats() {
  const products = getProducts();
  document.getElementById('stat-products').textContent   = products.length;
  document.getElementById('stat-stock').textContent      = products.reduce((s, p) => s + p.stock, 0);
  document.getElementById('stat-lowstock').textContent   = products.filter(p => p.stock > 0 && p.stock <= 5).length;
  document.getElementById('stat-categories').textContent = new Set(products.map(p => p.category)).size;
}

/* ---------- Category Filter Dropdown ---------- */

function updateCategoryFilter() {
  const products   = getProducts();
  const categories = [...new Set(products.map(p => p.category))].sort();
  const current    = selCategory.value;
  selCategory.innerHTML = '<option value="">All Categories</option>';
  categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value       = cat;
    opt.textContent = cat;
    if (cat === current) opt.selected = true;
    selCategory.appendChild(opt);
  });
}

/* ---------- Search / Filter ---------- */

function applyFilters() {
  const search   = inpSearch.value.toLowerCase().trim();
  const category = selCategory.value;
  const products = getProducts();

  const filtered = products.filter(p => {
    const matchSearch   = !search   || p.name.toLowerCase().includes(search) || p.category.toLowerCase().includes(search);
    const matchCategory = !category || p.category === category;
    return matchSearch && matchCategory;
  });

  renderTable(filtered);
}

inpSearch.addEventListener('input', applyFilters);
selCategory.addEventListener('change', applyFilters);

/* ---------- Demo Data ---------- */

const DEMO_PRODUCTS = [
  { name: 'Sony WH-1000XM5 Headphones',  price: 349.99, category: 'Electronics',        stock: 12, imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400&h=300&fit=crop' },
  { name: 'Nike Air Max 270',             price: 129.99, category: 'Clothing & Apparel', stock: 30, imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400&h=300&fit=crop' },
  { name: 'The Design of Everyday Things',price: 18.99,  category: 'Books & Media',      stock: 45, imageUrl: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=400&h=300&fit=crop' },
  { name: 'Dyson V15 Detect Vacuum',      price: 699.99, category: 'Home & Garden',      stock: 5,  imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=300&fit=crop' },
  { name: 'Apple Watch Series 9',         price: 399.99, category: 'Electronics',        stock: 8,  imageUrl: 'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?w=400&h=300&fit=crop' },
  { name: 'Premium Yoga Mat',             price: 45.99,  category: 'Sports & Outdoors',  stock: 25, imageUrl: 'https://images.unsplash.com/photo-1601925228016-2cd6b8ae3c50?w=400&h=300&fit=crop' },
  { name: 'Kindle Paperwhite (16 GB)',    price: 139.99, category: 'Electronics',        stock: 18, imageUrl: 'https://images.unsplash.com/photo-1512436991641-6745cdb1723f?w=400&h=300&fit=crop' },
  { name: "Levi's 501 Original Jeans",    price: 69.99,  category: 'Clothing & Apparel', stock: 0,  imageUrl: 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=400&h=300&fit=crop' },
  { name: 'LEGO Star Wars Millennium Falcon', price: 849.99, category: 'Toys & Games', stock: 3, imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=400&h=300&fit=crop' },
  { name: 'Stainless Steel Water Bottle', price: 29.99,  category: 'Sports & Outdoors',  stock: 60, imageUrl: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=400&h=300&fit=crop' },
];

btnLoadDemo.addEventListener('click', () => {
  const existing = getProducts();
  if (existing.length > 0) {
    if (!confirm('This will replace all current products with demo data. Continue?')) return;
  }
  const demo = DEMO_PRODUCTS.map(p => ({
    id: generateId(),
    ...p,
    createdAt: new Date().toISOString(),
  }));
  saveProducts(demo);
  renderTable();
  updateStats();
  updateCategoryFilter();
  showToast('Demo products loaded!', 'success');
});

/* ---------- Keyboard: close modal on Escape ---------- */

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && deleteModal.classList.contains('active')) closeModal();
});

/* ---------- Initialize ---------- */

renderTable();
updateStats();
updateCategoryFilter();
