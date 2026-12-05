/**
 * Sistem Inventaris Lab TKJ - Manajemen Data Perangkat
 * Dibangun ulang dengan struktur bersih, validasi ketat, dan penyimpanan lokal aman.
 */

'use strict';

const CONFIG = {
  storageKey: 'inventaris_tkj_v3',
  dataUrl: 'data.json',
  pageSize: 8,
  validCategories: ['Komputer', 'Router', 'Switch', 'Access Point'],
  validConditions: ['Baik', 'Rusak'],
  categoryIcons: {
    'Komputer': 'bi-pc-display',
    'Router': 'bi-router',
    'Switch': 'bi-hdd-network',
    'Access Point': 'bi-wifi'
  }
};

const state = {
  devices: [],
  editingId: null,
  pendingConfirm: null,
  currentPage: 1
};

const dom = {
  formPanel: document.getElementById('form-panel'),
  form: document.getElementById('device-form'),
  inputId: document.getElementById('device-id'),
  inputNama: document.getElementById('nama'),
  inputKategori: document.getElementById('kategori'),
  inputJumlah: document.getElementById('jumlah'),
  inputKondisi: document.getElementById('kondisi'),

  formTitle: document.getElementById('form-title'),
  formTitleIcon: document.getElementById('form-title-icon'),
  editBadge: document.getElementById('edit-mode-badge'),
  btnSubmit: document.getElementById('btn-submit'),
  btnCancel: document.getElementById('btn-cancel'),

  btnReset: document.getElementById('btn-reset-json'),
  btnExport: document.getElementById('btn-export-json'),
  btnFocusAdd: document.getElementById('btn-focus-add'),
  btnMobileMenu: document.getElementById('btn-mobile-menu'),
  mobileMenuIcon: document.getElementById('mobile-menu-icon'),
  topbarActions: document.getElementById('topbar-actions'),
  liveClock: document.getElementById('live-clock'),
  pageLoader: document.getElementById('page-loader'),
  mainContent: document.querySelector('.main-content'),

  searchInput: document.getElementById('search-input'),
  filterKategori: document.getElementById('filter-kategori'),
  filterKondisi: document.getElementById('filter-kondisi'),
  resultCount: document.getElementById('result-count'),

  deviceList: document.getElementById('device-list'),
  emptyState: document.getElementById('empty-message'),
  emptyText: document.getElementById('empty-text'),
  paginationBar: document.getElementById('pagination-bar'),
  paginationInfo: document.getElementById('pagination-info'),
  paginationControls: document.getElementById('pagination-controls'),

  statTotal: document.getElementById('stat-total'),
  statJenis: document.getElementById('stat-jenis'),
  statBaik: document.getElementById('stat-baik'),
  statRusak: document.getElementById('stat-rusak'),
  persenBaik: document.getElementById('persen-baik'),
  persenRusak: document.getElementById('persen-rusak'),
  ringTotalBaik: document.getElementById('ring-total-baik'),
  ringTotalRusak: document.getElementById('ring-total-rusak'),
  ringTotalText: document.getElementById('ring-total-text'),
  ringBaik: document.getElementById('ring-baik'),
  ringBaikText: document.getElementById('ring-baik-text'),
  ringRusak: document.getElementById('ring-rusak'),
  ringRusakText: document.getElementById('ring-rusak-text'),

  confirmModal: document.getElementById('confirm-modal'),
  modalIconWrapper: document.getElementById('modal-icon-wrapper'),
  modalIcon: document.getElementById('modal-icon'),
  modalTitle: document.getElementById('modal-title'),
  modalMessage: document.getElementById('modal-message'),
  modalCancel: document.getElementById('modal-cancel'),
  modalConfirm: document.getElementById('modal-confirm'),
  toastContainer: document.getElementById('toast-container')
};

/* ---------- Utilitas ---------- */

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeDevice(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const id = String(raw.id || '').trim();
  const nama = String(raw.nama || '').trim();
  const kategori = CONFIG.validCategories.includes(raw.kategori) ? raw.kategori : 'Komputer';
  const jumlah = Math.max(1, parseInt(raw.jumlah, 10) || 1);
  const kondisi = CONFIG.validConditions.includes(raw.kondisi) ? raw.kondisi : 'Baik';

  if (!id || !nama) return null;
  return { id, nama, kategori, jumlah, kondisi };
}

function generateNextId() {
  let maxNum = 100;
  state.devices.forEach((item) => {
    const match = /^INV-(\d+)$/.exec(item.id);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  });

  let candidateNum = maxNum + 1;
  while (state.devices.some((item) => item.id === `INV-${candidateNum}`)) {
    candidateNum += 1;
  }
  return `INV-${candidateNum}`;
}

/* ---------- Penyimpanan Data ---------- */

function saveToStorage() {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(state.devices));
  } catch (err) {
    console.warn('Tidak dapat menyimpan ke localStorage:', err);
  }
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map(sanitizeDevice).filter(Boolean);
  } catch {
    localStorage.removeItem(CONFIG.storageKey);
    return null;
  }
}

async function fetchDefaultData() {
  const response = await fetch(CONFIG.dataUrl, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const rawList = await response.json();
  if (!Array.isArray(rawList)) {
    throw new Error('Format data.json tidak valid');
  }
  return rawList.map(sanitizeDevice).filter(Boolean);
}

async function initData() {
  const cached = loadFromStorage();
  if (cached && cached.length > 0) {
    state.devices = cached;
    renderAll();
    return;
  }

  try {
    state.devices = await fetchDefaultData();
    saveToStorage();
    renderAll();
  } catch (err) {
    console.error('Gagal memuat data.json:', err);
    state.devices = [];
    renderAll();
    dom.emptyText.textContent = 'Gagal memuat data awal dari server. Silakan muat ulang halaman.';
    dom.emptyState.classList.remove('hidden');
  }
}

/* ---------- Render UI ---------- */

function getFilteredDevices() {
  const keyword = dom.searchInput.value.trim().toLowerCase();
  const category = dom.filterKategori.value;
  const condition = dom.filterKondisi.value;

  return state.devices.filter((item) => {
    const matchKeyword =
      !keyword ||
      item.nama.toLowerCase().includes(keyword) ||
      item.id.toLowerCase().includes(keyword) ||
      item.kategori.toLowerCase().includes(keyword);

    const matchCategory = category === 'Semua' || item.kategori === category;
    const matchCondition = condition === 'Semua' || item.kondisi === condition;

    return matchKeyword && matchCategory && matchCondition;
  });
}

function renderPagination(totalItems, totalPages) {
  if (!dom.paginationBar || !dom.paginationInfo || !dom.paginationControls) return;

  if (totalItems <= CONFIG.pageSize) {
    dom.paginationBar.classList.add('hidden');
    dom.paginationControls.innerHTML = '';
    return;
  }

  dom.paginationBar.classList.remove('hidden');
  dom.paginationInfo.textContent = `Halaman ${state.currentPage} dari ${totalPages}`;
  dom.paginationControls.innerHTML = '';

  const createPageBtn = (label, page, disabled = false, active = false) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn btn-page${active ? ' is-active' : ''}`;
    btn.innerHTML = label;
    btn.disabled = disabled;
    if (!disabled && !active) {
      btn.addEventListener('click', () => {
        state.currentPage = page;
        renderTable();
      });
    }
    return btn;
  };

  dom.paginationControls.appendChild(
    createPageBtn('<i class="bi bi-chevron-left" aria-hidden="true"></i>', state.currentPage - 1, state.currentPage === 1)
  );

  for (let p = 1; p <= totalPages; p += 1) {
    dom.paginationControls.appendChild(createPageBtn(String(p), p, false, p === state.currentPage));
  }

  dom.paginationControls.appendChild(
    createPageBtn('<i class="bi bi-chevron-right" aria-hidden="true"></i>', state.currentPage + 1, state.currentPage === totalPages)
  );
}

function renderTable() {
  const filtered = getFilteredDevices();
  const totalPages = Math.max(1, Math.ceil(filtered.length / CONFIG.pageSize));
  if (state.currentPage > totalPages) {
    state.currentPage = totalPages;
  }

  dom.resultCount.textContent = `${filtered.length} dari ${state.devices.length} perangkat`;
  dom.deviceList.innerHTML = '';

  if (filtered.length === 0) {
    dom.emptyText.textContent =
      state.devices.length === 0
        ? 'Belum ada data perangkat tersimpan.'
        : 'Tidak ada data perangkat yang sesuai filter pencarian.';
    dom.emptyState.classList.remove('hidden');
    renderPagination(0, 1);
    return;
  }

  dom.emptyState.classList.add('hidden');
  const startIndex = (state.currentPage - 1) * CONFIG.pageSize;
  const pageItems = filtered.slice(startIndex, startIndex + CONFIG.pageSize);
  const fragment = document.createDocumentFragment();

  pageItems.forEach((device) => {
    const tr = document.createElement('tr');
    const isBaik = device.kondisi === 'Baik';
    const badgeClass = isBaik ? 'badge-baik' : 'badge-rusak';
    const badgeIcon = isBaik ? 'bi-check-circle-fill' : 'bi-exclamation-circle-fill';
    const categoryIcon = CONFIG.categoryIcons[device.kategori] || 'bi-hdd';

    tr.innerHTML = `
      <td><span class="code-pill">${escapeHtml(device.id)}</span></td>
      <td><span class="device-name">${escapeHtml(device.nama)}</span></td>
      <td>
        <span class="category-cell">
          <i class="bi ${categoryIcon}" aria-hidden="true"></i>
          <span>${escapeHtml(device.kategori)}</span>
        </span>
      </td>
      <td class="qty-cell">${device.jumlah} Unit</td>
      <td>
        <span class="badge ${badgeClass}">
          <i class="bi ${badgeIcon}" aria-hidden="true"></i>
          <span>${escapeHtml(device.kondisi)}</span>
        </span>
      </td>
      <td class="td-actions">
        <div class="action-group">
          <button type="button" class="btn btn-icon btn-edit" data-action="edit" data-id="${escapeHtml(device.id)}" title="Edit perangkat" aria-label="Edit ${escapeHtml(device.nama)}">
            <i class="bi bi-pencil" aria-hidden="true"></i>
          </button>
          <button type="button" class="btn btn-icon btn-delete" data-action="delete" data-id="${escapeHtml(device.id)}" title="Hapus perangkat" aria-label="Hapus ${escapeHtml(device.nama)}">
            <i class="bi bi-trash3" aria-hidden="true"></i>
          </button>
        </div>
      </td>
    `;
    fragment.appendChild(tr);
  });

  dom.deviceList.appendChild(fragment);
  renderPagination(filtered.length, totalPages);
}

function setRingProgress(circleEl, percent, offsetPercent = 0) {
  if (!circleEl) return;
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.max(0, Math.min(100, percent)) / 100) * circumference;
  const offset = -(Math.max(0, Math.min(100, offsetPercent)) / 100) * circumference;
  circleEl.style.strokeDasharray = `${dash.toFixed(2)} ${circumference.toFixed(2)}`;
  circleEl.style.strokeDashoffset = offset.toFixed(2);
}

function renderDashboard() {
  let totalUnit = 0;
  let totalBaik = 0;
  let totalRusak = 0;

  state.devices.forEach((item) => {
    totalUnit += item.jumlah;
    if (item.kondisi === 'Baik') {
      totalBaik += item.jumlah;
    } else {
      totalRusak += item.jumlah;
    }
  });

  const pctBaik = totalUnit > 0 ? Math.round((totalBaik / totalUnit) * 100) : 0;
  const pctRusak = totalUnit > 0 ? 100 - pctBaik : 0;

  dom.statTotal.textContent = totalUnit;
  dom.statJenis.textContent = `${state.devices.length} jenis perangkat terdaftar`;
  dom.statBaik.textContent = totalBaik;
  dom.statRusak.textContent = totalRusak;
  dom.persenBaik.textContent = `${pctBaik}% dari total unit`;
  dom.persenRusak.textContent = `${pctRusak}% dari total unit`;

  setRingProgress(dom.ringTotalBaik, pctBaik, 0);
  setRingProgress(dom.ringTotalRusak, pctRusak, pctBaik);
  dom.ringTotalText.textContent = `${pctBaik}%`;

  setRingProgress(dom.ringBaik, pctBaik, 0);
  dom.ringBaikText.textContent = `${pctBaik}%`;

  setRingProgress(dom.ringRusak, pctRusak, 0);
  dom.ringRusakText.textContent = `${pctRusak}%`;
}

function renderAll() {
  renderTable();
  renderDashboard();
}

/* ---------- Form CRUD ---------- */

function resetForm() {
  state.editingId = null;
  dom.form.reset();
  dom.inputId.value = '';
  dom.inputJumlah.value = 1;
  dom.inputKondisi.value = 'Baik';

  dom.formPanel.classList.remove('is-editing');
  dom.editBadge.classList.add('hidden');
  dom.formTitleIcon.className = 'bi bi-plus-circle';
  dom.formTitle.textContent = 'Tambah Perangkat Baru';
  dom.btnSubmit.innerHTML = '<i class="bi bi-check-lg"></i><span>Simpan Data</span>';
  dom.btnCancel.classList.add('hidden');
}

function startEdit(id) {
  const target = state.devices.find((item) => item.id === id);
  if (!target) {
    showToast('Data perangkat tidak ditemukan.', 'danger');
    return;
  }

  state.editingId = target.id;
  dom.inputId.value = target.id;
  dom.inputNama.value = target.nama;
  dom.inputKategori.value = target.kategori;
  dom.inputJumlah.value = target.jumlah;
  dom.inputKondisi.value = target.kondisi;

  dom.formPanel.classList.add('is-editing');
  dom.editBadge.classList.remove('hidden');
  dom.formTitleIcon.className = 'bi bi-pencil-square';
  dom.formTitle.textContent = `Edit Perangkat (${target.id})`;
  dom.btnSubmit.innerHTML = '<i class="bi bi-check-lg"></i><span>Update Data</span>';
  dom.btnCancel.classList.remove('hidden');

  dom.formPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  dom.inputNama.focus();
}

function handleFormSubmit(e) {
  e.preventDefault();

  const nama = dom.inputNama.value.trim();
  const kategori = dom.inputKategori.value;
  const jumlah = parseInt(dom.inputJumlah.value, 10);
  const kondisi = dom.inputKondisi.value;

  if (!nama) {
    showToast('Nama perangkat wajib diisi.', 'danger');
    dom.inputNama.focus();
    return;
  }

  if (!CONFIG.validCategories.includes(kategori)) {
    showToast('Pilih kategori perangkat yang valid.', 'danger');
    dom.inputKategori.focus();
    return;
  }

  if (Number.isNaN(jumlah) || jumlah < 1) {
    showToast('Jumlah unit minimal 1.', 'danger');
    dom.inputJumlah.focus();
    return;
  }

  const validCondition = CONFIG.validConditions.includes(kondisi) ? kondisi : 'Baik';

  if (state.editingId) {
    const idx = state.devices.findIndex((item) => item.id === state.editingId);
    if (idx === -1) {
      showToast('Perangkat yang sedang diedit tidak ditemukan.', 'danger');
      resetForm();
      return;
    }

    state.devices[idx] = {
      id: state.editingId,
      nama,
      kategori,
      jumlah,
      kondisi: validCondition
    };

    const updatedId = state.editingId;
    resetForm();
    saveToStorage();
    renderAll();
    showToast(`Perangkat ${updatedId} berhasil diperbarui.`);
    return;
  }

  const newDevice = {
    id: generateNextId(),
    nama,
    kategori,
    jumlah,
    kondisi: validCondition
  };

  state.devices.unshift(newDevice);
  state.currentPage = 1;
  resetForm();
  saveToStorage();
  renderAll();
  showToast(`Perangkat ${newDevice.id} berhasil ditambahkan.`);
}

function requestDelete(id) {
  const target = state.devices.find((item) => item.id === id);
  if (!target) return;

  openConfirmModal({
    title: 'Hapus Perangkat',
    message: `Yakin ingin menghapus ${target.nama} (${target.id}) dari daftar inventaris?`,
    confirmText: 'Hapus',
    variant: 'danger',
    onConfirm: () => {
      state.devices = state.devices.filter((item) => item.id !== id);
      if (state.editingId === id) {
        resetForm();
      }
      saveToStorage();
      renderAll();
      showToast(`Perangkat ${id} telah dihapus.`, 'danger');
    }
  });
}

/* ---------- Reset & Export JSON ---------- */

function requestResetData() {
  openConfirmModal({
    title: 'Reset Data',
    message: 'Kembalikan data ke daftar awal (15 data default)? Semua perubahan lokal akan ditimpa.',
    confirmText: 'Reset Data',
    variant: 'warning',
    onConfirm: async () => {
      const resetStart = Date.now();
      if (dom.mainContent) {
        dom.mainContent.classList.add('is-refreshing');
      }

      try {
        localStorage.removeItem(CONFIG.storageKey);
        state.devices = await fetchDefaultData();
        saveToStorage();

        dom.searchInput.value = '';
        dom.filterKategori.value = 'Semua';
        dom.filterKondisi.value = 'Semua';
        state.currentPage = 1;
        resetForm();
        renderAll();

        const elapsed = Date.now() - resetStart;
        const remaining = Math.max(0, 850 - elapsed);

        setTimeout(() => {
          if (dom.mainContent) {
            dom.mainContent.classList.remove('is-refreshing');
          }
          showToast('Data berhasil dikembalikan ke kondisi awal.');
          setTimeout(() => {
            alert('Data berhasil direset ke kondisi awal (15 perangkat, total 15 unit).');
          }, 150);
        }, remaining);
      } catch (err) {
        console.error('Gagal mereset data:', err);
        if (dom.mainContent) {
          dom.mainContent.classList.remove('is-refreshing');
        }
        showToast('Gagal memuat ulang data awal dari server.', 'danger');
      }
    }
  });
}

function exportDataJson() {
  if (state.devices.length === 0) {
    showToast('Tidak ada data untuk diekspor.', 'danger');
    return;
  }

  const cleanData = state.devices.map((item) => ({
    id: item.id,
    nama: item.nama,
    kategori: item.kategori,
    jumlah: item.jumlah,
    kondisi: item.kondisi
  }));

  const jsonContent = JSON.stringify(cleanData, null, 2) + '\n';
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const today = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `inventaris-lab-tkj-${today}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast(`Berhasil mengekspor ${cleanData.length} data ke JSON.`);
}

/* ---------- Modal & Toast ---------- */

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  const iconClass = type === 'danger' ? 'bi-exclamation-circle-fill' : 'bi-check-circle-fill';
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<i class="bi ${iconClass}" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
  dom.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.2s ease';
    setTimeout(() => toast.remove(), 200);
  }, 2800);
}

function openConfirmModal({ title, message, confirmText = 'Ya, Lanjutkan', variant = 'danger', onConfirm }) {
  dom.modalTitle.textContent = title;
  dom.modalMessage.textContent = message;
  dom.modalConfirm.textContent = confirmText;

  if (variant === 'warning') {
    dom.modalIconWrapper.classList.add('is-warning');
    dom.modalIcon.className = 'bi bi-arrow-counterclockwise';
  } else {
    dom.modalIconWrapper.classList.remove('is-warning');
    dom.modalIcon.className = 'bi bi-exclamation-triangle';
  }

  state.pendingConfirm = onConfirm;
  dom.confirmModal.classList.remove('hidden');
  dom.modalConfirm.focus();
}

function closeConfirmModal() {
  dom.confirmModal.classList.add('hidden');
  state.pendingConfirm = null;
}

/* ---------- Jam Real-Time WIB ---------- */

function updateClock() {
  if (!dom.liveClock) return;
  const now = new Date();
  const formatted = now
    .toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    })
    .replace(/\./g, ':');
  dom.liveClock.textContent = `${formatted} WIB`;
}

function closeMobileMenu() {
  if (!dom.topbarActions || !dom.btnMobileMenu || !dom.mobileMenuIcon) return;
  dom.topbarActions.classList.remove('is-open');
  dom.btnMobileMenu.setAttribute('aria-expanded', 'false');
  dom.mobileMenuIcon.className = 'bi bi-list';
}

function toggleMobileMenu() {
  if (!dom.topbarActions || !dom.btnMobileMenu || !dom.mobileMenuIcon) return;
  const isOpen = dom.topbarActions.classList.toggle('is-open');
  dom.btnMobileMenu.setAttribute('aria-expanded', String(isOpen));
  dom.mobileMenuIcon.className = isOpen ? 'bi bi-x-lg' : 'bi bi-list';
}

/* ---------- Event Listeners ---------- */

function bindEvents() {
  dom.form.addEventListener('submit', handleFormSubmit);
  dom.btnCancel.addEventListener('click', resetForm);
  dom.btnReset.addEventListener('click', () => {
    closeMobileMenu();
    requestResetData();
  });
  dom.btnExport.addEventListener('click', () => {
    closeMobileMenu();
    exportDataJson();
  });

  if (dom.btnMobileMenu) {
    dom.btnMobileMenu.addEventListener('click', toggleMobileMenu);
  }

  if (dom.btnFocusAdd) {
    dom.btnFocusAdd.addEventListener('click', () => {
      closeMobileMenu();
      resetForm();
      dom.formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      dom.inputNama.focus();
    });
  }

  dom.searchInput.addEventListener('input', () => {
    state.currentPage = 1;
    renderTable();
  });
  dom.filterKategori.addEventListener('change', () => {
    state.currentPage = 1;
    renderTable();
  });
  dom.filterKondisi.addEventListener('change', () => {
    state.currentPage = 1;
    renderTable();
  });

  dom.deviceList.addEventListener('click', (e) => {
    const button = e.target.closest('button[data-action]');
    if (!button) return;

    const { action, id } = button.dataset;
    if (action === 'edit') startEdit(id);
    if (action === 'delete') requestDelete(id);
  });

  dom.modalCancel.addEventListener('click', closeConfirmModal);
  dom.modalConfirm.addEventListener('click', async () => {
    const action = state.pendingConfirm;
    closeConfirmModal();
    if (typeof action === 'function') {
      await action();
    }
  });

  dom.confirmModal.addEventListener('click', (e) => {
    if (e.target === dom.confirmModal) closeConfirmModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !dom.confirmModal.classList.contains('hidden')) {
      closeConfirmModal();
    }
  });
}

function hidePageLoader() {
  if (dom.pageLoader) {
    dom.pageLoader.classList.add('is-hidden');
  }
  document.body.classList.remove('is-loading');
  document.body.classList.add('is-ready');
}

document.addEventListener('DOMContentLoaded', async () => {
  const loadStart = Date.now();
  bindEvents();
  updateClock();
  setInterval(updateClock, 1000);
  await initData();

  const elapsed = Date.now() - loadStart;
  const minDelay = 1200;
  const remaining = Math.max(0, minDelay - elapsed);

  setTimeout(hidePageLoader, remaining);
});
