/**
 * JobFlow — Application State & Logic
 */

// LocalStorage Key
const STORAGE_KEY = 'antiworks_job_tracker_data';

// Default clean state (no pre-filled data)
const SEED_DATA = [];

// App State
let applications = [];
let activeEditingResume = null;
let currentDetailJobId = null;

// Pipeline Columns
const STAGES = ['wishlist', 'applied', 'shortlisted', 'interviewing', 'offer', 'rejected'];

// DOM Element References
const elements = {
  // Navigation & Actions
  btnClearAll: document.getElementById('btn-clear-all'),
  // Metrics
  statTotalApplied: document.getElementById('stat-total-applied'),
  statShortlisted: document.getElementById('stat-shortlisted'),
  statInterviewing: document.getElementById('stat-interviewing'),
  statOffers: document.getElementById('stat-offers'),
  statResponseRate: document.getElementById('stat-response-rate'),

  // Filters
  inputSearch: document.getElementById('input-search'),
  selectFilterMode: document.getElementById('select-filter-mode'),
  selectFilterResume: document.getElementById('select-filter-resume'),
  btnClearFilters: document.getElementById('btn-clear-filters'),

  // Actions
  btnOpenAddModal: document.getElementById('btn-open-add-modal'),
  btnExportData: document.getElementById('btn-export-data'),
  inputImportData: document.getElementById('input-import-data'),

  // Add/Edit Form Modal
  modalAppForm: document.getElementById('modal-app-form'),
  formJobApplication: document.getElementById('form-job-application'),
  modalFormTitle: document.getElementById('modal-form-title'),
  btnCloseForm: document.getElementById('btn-close-form'),
  btnCancelForm: document.getElementById('btn-cancel-form'),
  formJobId: document.getElementById('form-job-id'),
  formCompany: document.getElementById('form-company'),
  formTitle: document.getElementById('form-title'),
  formStatus: document.getElementById('form-status'),
  formCurrentRound: document.getElementById('form-current-round'),
  groupCurrentRound: document.getElementById('group-current-round'),
  formMode: document.getElementById('form-mode'),
  formSalary: document.getElementById('form-salary'),
  formUrl: document.getElementById('form-url'),
  formDate: document.getElementById('form-date'),
  formNotes: document.getElementById('form-notes'),

  // Resume Upload Controls
  formResumeFile: document.getElementById('form-resume-file'),
  btnBrowseResume: document.getElementById('btn-browse-resume'),
  resumeDropzone: document.getElementById('resume-dropzone'),
  dropzoneEmptyState: document.getElementById('dropzone-empty-state'),
  dropzoneFilePreview: document.getElementById('dropzone-file-preview'),
  previewResumeName: document.getElementById('preview-resume-name'),
  previewResumeSize: document.getElementById('preview-resume-size'),
  btnDownloadAttachedResume: document.getElementById('btn-download-attached-resume'),
  btnRemoveResume: document.getElementById('btn-remove-resume'),

  // Detail Modal
  modalDetailView: document.getElementById('modal-detail-view'),
  btnCloseDetail: document.getElementById('btn-close-detail'),
  detailJobTitle: document.getElementById('detail-job-title'),
  detailCompanyMode: document.getElementById('detail-company-mode'),
  detailStatusBadge: document.getElementById('detail-status-badge'),
  detailRoundBadge: document.getElementById('detail-round-badge'),
  detailSalary: document.getElementById('detail-salary'),
  detailDate: document.getElementById('detail-date'),
  detailUrlLink: document.getElementById('detail-url-link'),
  detailResumeName: document.getElementById('detail-resume-name'),
  detailResumeMeta: document.getElementById('detail-resume-meta'),
  btnDetailDownloadResume: document.getElementById('btn-detail-download-resume'),
  btnAddInterviewRound: document.getElementById('btn-add-interview-round'),
  detailNotesText: document.getElementById('detail-notes-text'),
  detailTimelineList: document.getElementById('detail-timeline-list'),
  btnDetailDelete: document.getElementById('btn-detail-delete'),
  btnDetailEdit: document.getElementById('btn-detail-edit'),

  // User Authentication Elements
  authGateScreen: document.getElementById('auth-gate-screen'),
  appLayout: document.getElementById('app-layout'),
  btnOpenAuthModal: document.getElementById('btn-open-auth-modal'),
  userProfileWidget: document.getElementById('user-profile-widget'),
  userAvatarInitials: document.getElementById('user-avatar-initials'),
  userDisplayName: document.getElementById('user-display-name'),
  btnLogout: document.getElementById('btn-logout'),
  modalAuth: document.getElementById('modal-auth'),
  btnCloseAuth: document.getElementById('btn-close-auth'),
  tabLogin: document.getElementById('tab-login'),
  tabRegister: document.getElementById('tab-register'),
  authAlertBox: document.getElementById('auth-alert-box'),
  formLogin: document.getElementById('form-login'),
  formRegister: document.getElementById('form-register'),
  loginEmail: document.getElementById('login-email'),
  loginPassword: document.getElementById('login-password'),
  regName: document.getElementById('reg-name'),
  regEmail: document.getElementById('reg-email'),
  regPassword: document.getElementById('reg-password')
};

// API Base URL & Connection State
const API_BASE = window.location.protocol === 'file:' ? 'http://localhost:3000/api' : '/api';
const AUTH_TOKEN_KEY = 'jobflow_auth_token';

let isBackendConnected = false;
let currentUser = null;
let authToken = localStorage.getItem(AUTH_TOKEN_KEY);

function getAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

// ============================================================================
// Initialization & State Persistence
// ============================================================================

async function initApp() {
  bindEventListeners();
  await checkAuthSession();
}

async function checkAuthSession() {
  if (authToken) {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        currentUser = data.user;
        isBackendConnected = true;
        updateDbStatusIndicator(true);
        updateAuthUI();
        await loadJobs();
        return;
      } else {
        // Token invalid or expired
        authToken = null;
        localStorage.removeItem(AUTH_TOKEN_KEY);
      }
    } catch (err) {
      console.log('ℹ️ Running in local mode (backend server not started).');
      isBackendConnected = false;
    }
  }

  // Not logged in: Show Auth Gate Screen immediately
  currentUser = null;
  applications = [];
  resetAuthForms();
  updateDbStatusIndicator(false);
  updateAuthUI();
}

async function loadJobs() {
  if (isBackendConnected && currentUser) {
    try {
      const res = await fetch(`${API_BASE}/jobs`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        applications = await res.json();
        renderApp();
        return;
      } else if (res.status === 401 || res.status === 403) {
        handleLogout();
        return;
      } else {
        const errorData = await res.json().catch(() => ({}));
        console.error('Backend returned error fetching jobs:', errorData.error || res.statusText);
        applications = [];
        renderApp();
        return;
      }
    } catch (err) {
      console.error('Failed to fetch jobs from MySQL:', err);
      applications = [];
      renderApp();
      return;
    }
  }

  // Fallback to local storage ONLY for guest/offline mode
  loadFromStorage();
  renderApp();
}

function updateDbStatusIndicator(isConnected) {
  const dot = document.getElementById('status-dot');
  const text = document.getElementById('db-status-text');
  if (!dot || !text) return;

  if (isConnected) {
    dot.classList.add('connected');
    text.textContent = 'MySQL Connected';
    text.style.color = 'var(--color-emerald)';
  } else {
    dot.classList.remove('connected');
    text.textContent = 'Local Mode';
    text.style.color = 'var(--text-secondary)';
  }
}

// ============================================================================
// User Authentication UI Handlers
// ============================================================================

function updateAuthUI() {
  if (currentUser) {
    // User is Logged In: Show main dashboard, hide auth gate
    if (elements.authGateScreen) elements.authGateScreen.style.display = 'none';
    if (elements.appLayout) elements.appLayout.style.display = 'block';

    if (elements.btnOpenAuthModal) elements.btnOpenAuthModal.style.display = 'none';
    if (elements.userProfileWidget) elements.userProfileWidget.style.display = 'flex';
    if (elements.userDisplayName) elements.userDisplayName.textContent = currentUser.name || 'User';
    if (elements.userAvatarInitials) {
      elements.userAvatarInitials.textContent = (currentUser.name || 'U').charAt(0).toUpperCase();
    }
  } else {
    // User is Logged Out: Show auth gate, hide main dashboard
    if (elements.authGateScreen) elements.authGateScreen.style.display = 'flex';
    if (elements.appLayout) elements.appLayout.style.display = 'none';

    if (elements.btnOpenAuthModal) elements.btnOpenAuthModal.style.display = 'inline-flex';
    if (elements.userProfileWidget) elements.userProfileWidget.style.display = 'none';
    if (elements.userDisplayName) elements.userDisplayName.textContent = '';
    if (elements.userAvatarInitials) elements.userAvatarInitials.textContent = '';
  }
}

function openAuthModal(defaultTab = 'login') {
  clearAuthAlert();
  switchAuthTab(defaultTab);
  if (elements.modalAuth) elements.modalAuth.classList.add('active');
}

function closeAuthModal() {
  if (elements.modalAuth) elements.modalAuth.classList.remove('active');
  clearAuthAlert();
}

function switchAuthTab(tab) {
  clearAuthAlert();
  if (tab === 'login') {
    elements.tabLogin.classList.add('active');
    elements.tabRegister.classList.remove('active');
    elements.formLogin.style.display = 'block';
    elements.formRegister.style.display = 'none';
  } else {
    elements.tabRegister.classList.add('active');
    elements.tabLogin.classList.remove('active');
    elements.formRegister.style.display = 'block';
    elements.formLogin.style.display = 'none';
  }
}

function showAuthAlert(message, type = 'error') {
  if (!elements.authAlertBox) return;
  elements.authAlertBox.textContent = message;
  elements.authAlertBox.className = `auth-alert ${type}`;
  elements.authAlertBox.style.display = 'block';
}

function clearAuthAlert() {
  if (!elements.authAlertBox) return;
  elements.authAlertBox.style.display = 'none';
  elements.authAlertBox.textContent = '';
}

function resetAuthForms() {
  if (elements.formLogin) elements.formLogin.reset();
  if (elements.formRegister) elements.formRegister.reset();
  if (elements.loginEmail) elements.loginEmail.value = '';
  if (elements.loginPassword) elements.loginPassword.value = '';
  if (elements.regName) elements.regName.value = '';
  if (elements.regEmail) elements.regEmail.value = '';
  if (elements.regPassword) elements.regPassword.value = '';
  clearAuthAlert();
  switchAuthTab('login');
}

async function completeAuthSession(data) {
  authToken = data.token;
  currentUser = data.user;
  isBackendConnected = true;
  localStorage.setItem(AUTH_TOKEN_KEY, authToken);

  applications = []; // Clean slate so previous user's cards never linger
  updateDbStatusIndicator(true);
  resetAuthForms();
  updateAuthUI();
  await loadJobs();
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  clearAuthAlert();

  const email = elements.loginEmail.value.trim();
  const password = elements.loginPassword.value;

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    if (!res.ok) {
      showAuthAlert(data.error || 'Login failed. Please check credentials.');
      return;
    }

    await completeAuthSession(data);
  } catch (err) {
    showAuthAlert('Network error connecting to backend.');
  }
}

async function handleRegisterSubmit(e) {
  e.preventDefault();
  clearAuthAlert();

  const name = elements.regName.value.trim();
  const email = elements.regEmail.value.trim();
  const password = elements.regPassword.value;

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });

    const data = await res.json();
    if (!res.ok) {
      showAuthAlert(data.error || 'Registration failed.');
      return;
    }

    await completeAuthSession(data);
  } catch (err) {
    showAuthAlert('Network error connecting to backend.');
  }
}

function handleLogout() {
  authToken = null;
  currentUser = null;
  isBackendConnected = false;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  applications = [];
  updateDbStatusIndicator(false);
  resetAuthForms();
  updateAuthUI();
  renderApp();
}

function loadFromStorage() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      applications = JSON.parse(saved);
    } catch (e) {
      console.error('Failed to parse localStorage data.', e);
      applications = [];
    }
  } else {
    applications = [];
    saveToStorage();
  }
}

async function clearAllApplications() {
  if (applications.length === 0) {
    alert('Your board is already empty.');
    return;
  }
  if (confirm('Are you sure you want to delete ALL applications and start completely fresh? This cannot be undone.')) {
    if (isBackendConnected && currentUser) {
      try {
        await fetch(`${API_BASE}/jobs`, {
          method: 'DELETE',
          headers: getAuthHeaders()
        });
        await loadJobs();
        return;
      } catch (err) {
        console.error('Failed to clear via backend, clearing locally:', err);
      }
    }
    applications = [];
    saveToStorage();
    renderApp();
  }
}

function saveToStorage() {
  if (currentUser) return; // Never leak logged-in user data into shared localStorage
  localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
}

function updateState(newApplications) {
  applications = newApplications;
  saveToStorage();
  renderApp();
}

// ============================================================================
// Rendering Functions
// ============================================================================

function renderApp() {
  renderMetrics();
  renderKanban();
}

function renderMetrics() {
  const total = applications.length;
  const appliedOrBeyond = applications.filter(a => a.status !== 'wishlist').length;
  const shortlisted = applications.filter(a => a.status === 'shortlisted').length;
  const interviewing = applications.filter(a => a.status === 'interviewing').length;
  const offers = applications.filter(a => a.status === 'offer').length;

  // Response Rate = (Shortlisted + Interviewing + Offers) / Total Applied
  const positiveResponses = shortlisted + interviewing + offers;
  const responseRate = appliedOrBeyond > 0 ? Math.round((positiveResponses / appliedOrBeyond) * 100) : 0;

  elements.statTotalApplied.textContent = total;
  elements.statShortlisted.textContent = shortlisted;
  elements.statInterviewing.textContent = interviewing;
  elements.statOffers.textContent = offers;
  elements.statResponseRate.textContent = `${responseRate}%`;
}

function getFilteredApplications() {
  const query = (elements.inputSearch.value || '').toLowerCase().trim();
  const modeFilter = elements.selectFilterMode.value;
  const resumeFilter = elements.selectFilterResume.value;

  return applications.filter(app => {
    // Search query match
    const matchQuery = !query ||
      app.company.toLowerCase().includes(query) ||
      app.title.toLowerCase().includes(query) ||
      (app.notes && app.notes.toLowerCase().includes(query));

    // Work Mode match
    const matchMode = modeFilter === 'all' || app.location === modeFilter;

    // Resume Filter match
    const matchResume =
      resumeFilter === 'all' ||
      (resumeFilter === 'with-resume' && app.resume) ||
      (resumeFilter === 'without-resume' && !app.resume);

    return matchQuery && matchMode && matchResume;
  });
}

function renderKanban() {
  const filtered = getFilteredApplications();

  // Clear existing cards from all columns
  STAGES.forEach(stage => {
    const container = document.getElementById(`cards-${stage}`);
    const countBadge = document.getElementById(`count-${stage}`);
    if (container) container.innerHTML = '';
    if (countBadge) countBadge.textContent = '0';
  });

  // Render cards into appropriate columns
  filtered.forEach(app => {
    const container = document.getElementById(`cards-${app.status}`);
    if (!container) return;

    const card = createJobCardElement(app);
    container.appendChild(card);
  });

  // Update counts per column and display empty placeholder if column has 0 cards
  STAGES.forEach(stage => {
    const container = document.getElementById(`cards-${stage}`);
    const countBadge = document.getElementById(`count-${stage}`);
    if (container && countBadge) {
      const count = container.children.length;
      countBadge.textContent = count;

      if (count === 0) {
        const emptyHint = document.createElement('div');
        emptyHint.className = 'empty-column-hint';
        emptyHint.textContent = 'No applications yet';
        container.appendChild(emptyHint);
      }
    }
  });
}

function createJobCardElement(app) {
  const card = document.createElement('div');
  card.className = 'job-card';
  card.setAttribute('draggable', 'true');
  card.dataset.id = app.id;

  // Substage Tag if interviewing
  let substageHtml = '';
  if (app.status === 'interviewing' && app.currentRound && app.currentRound !== 'none') {
    const badgeConfig = {
      hr_round: { label: '📞 HR Screen', class: 'substage-hr' },
      technical: { label: '💻 Tech Round', class: 'substage-tech' },
      managerial: { label: '👥 Managerial', class: 'substage-managerial' },
      final_round: { label: '🏁 Final Round', class: 'substage-final' }
    }[app.currentRound] || { label: app.currentRound, class: 'substage-hr' };

    substageHtml = `<div class="card-substage-badge ${badgeConfig.class}">${badgeConfig.label}</div>`;
  }

  // Resume Chip
  const resumeChipHtml = app.resume ? `
    <span class="card-resume-chip" title="${app.resume.fileName}">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path></svg>
      Resume
    </span>
  ` : '';

  card.innerHTML = `
    <div class="card-top">
      <span class="card-company">${escapeHtml(app.company)}</span>
      <span class="card-mode-badge">${escapeHtml(app.location || 'Remote')}</span>
    </div>
    <div class="card-title">${escapeHtml(app.title)}</div>
    ${substageHtml}
    <div class="card-meta-row">
      <span>${escapeHtml(app.dateApplied || '—')}</span>
      ${resumeChipHtml}
    </div>
  `;

  // Click card to open Details Modal
  card.addEventListener('click', () => openDetailModal(app.id));

  // Drag and Drop Events
  card.addEventListener('dragstart', handleDragStart);
  card.addEventListener('dragend', handleDragEnd);

  return card;
}

// ============================================================================
// Drag and Drop Handling
// ============================================================================

let draggedJobId = null;

function handleDragStart(e) {
  draggedJobId = this.dataset.id;
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', draggedJobId);
}

function handleDragEnd() {
  this.classList.remove('dragging');
  draggedJobId = null;
  document.querySelectorAll('.kanban-column').forEach(col => col.classList.remove('drag-over'));
}

function setupDragAndDropColumns() {
  const columns = document.querySelectorAll('.kanban-column');

  columns.forEach(col => {
    col.addEventListener('dragover', e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      col.classList.add('drag-over');
    });

    col.addEventListener('dragleave', e => {
      // Only remove if leaving the column itself
      if (!col.contains(e.relatedTarget)) {
        col.classList.remove('drag-over');
      }
    });

    col.addEventListener('drop', e => {
      e.preventDefault();
      col.classList.remove('drag-over');

      const targetStatus = col.dataset.status;
      const jobId = e.dataTransfer.getData('text/plain') || draggedJobId;

      if (jobId && targetStatus) {
        changeJobStatus(jobId, targetStatus);
      }
    });
  });
}

function changeJobStatus(jobId, newStatus) {
  const appIndex = applications.findIndex(a => a.id === jobId);
  if (appIndex === -1) return;

  const app = applications[appIndex];
  if (app.status === newStatus) return;

  app.status = newStatus;

  // Auto-suggest HR Screen if moved into Interviewing with no round specified
  if (newStatus === 'interviewing' && (!app.currentRound || app.currentRound === 'none')) {
    app.currentRound = 'hr_round';
  }

  // Sync to Backend if connected
  if (isBackendConnected && currentUser) {
    fetch(`${API_BASE}/jobs/${jobId}/status`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ status: newStatus, currentRound: app.currentRound })
    }).catch(err => console.error('Failed to sync status to MySQL:', err));
  }

  saveToStorage();
  renderApp();
}

// ============================================================================
// Modal & Form Handlers
// ============================================================================

function openAddModal() {
  if (!currentUser) {
    updateAuthUI();
    return;
  }
  elements.modalFormTitle.textContent = 'Add Job Application';
  elements.formJobApplication.reset();
  elements.formJobId.value = '';
  elements.formDate.value = new Date().toISOString().split('T')[0];
  elements.formStatus.value = 'applied';
  elements.formCurrentRound.value = 'none';
  elements.formMode.value = 'Remote';

  activeEditingResume = null;
  updateResumeDropzonePreview(null);
  toggleCurrentRoundVisibility();

  elements.modalAppForm.classList.add('active');
}

function openEditModal(jobId) {
  const app = applications.find(a => a.id === jobId);
  if (!app) return;

  elements.modalFormTitle.textContent = 'Edit Job Application';
  elements.formJobId.value = app.id;
  elements.formCompany.value = app.company || '';
  elements.formTitle.value = app.title || '';
  elements.formStatus.value = app.status || 'applied';
  elements.formCurrentRound.value = app.currentRound || 'none';
  elements.formMode.value = app.location || 'Remote';
  elements.formSalary.value = app.salary || '';
  elements.formUrl.value = app.url || '';
  elements.formDate.value = app.dateApplied || '';
  elements.formNotes.value = app.notes || '';

  activeEditingResume = app.resume ? { ...app.resume } : null;
  updateResumeDropzonePreview(activeEditingResume);
  toggleCurrentRoundVisibility();

  // Close detail view if currently open
  elements.modalDetailView.classList.remove('active');
  elements.modalAppForm.classList.add('active');
}

function closeAppFormModal() {
  elements.modalAppForm.classList.remove('active');
  activeEditingResume = null;
}

function toggleCurrentRoundVisibility() {
  const isInterviewing = elements.formStatus.value === 'interviewing';
  elements.groupCurrentRound.style.display = isInterviewing ? 'flex' : 'none';
}

function handleFormSubmit(e) {
  e.preventDefault();

  const id = elements.formJobId.value || `job_${Date.now()}`;
  const company = elements.formCompany.value.trim();
  const title = elements.formTitle.value.trim();
  const status = elements.formStatus.value;
  const currentRound = status === 'interviewing' ? elements.formCurrentRound.value : 'none';
  const location = elements.formMode.value;
  const salary = elements.formSalary.value.trim();
  const url = elements.formUrl.value.trim();
  const dateApplied = elements.formDate.value;
  const notes = elements.formNotes.value.trim();

  const existingApp = applications.find(a => a.id === id);
  const interviews = existingApp ? existingApp.interviews || [] : [];

  const updatedApplication = {
    id,
    company,
    title,
    status,
    currentRound,
    location,
    salary,
    url,
    dateApplied,
    notes,
    resume: activeEditingResume,
    interviews
  };

  if (existingApp) {
    const idx = applications.findIndex(a => a.id === id);
    applications[idx] = updatedApplication;
  } else {
    applications.unshift(updatedApplication);
  }

  // Save to Backend if connected
  if (isBackendConnected && currentUser) {
    const endpoint = existingApp ? `${API_BASE}/jobs/${id}` : `${API_BASE}/jobs`;
    const method = existingApp ? 'PUT' : 'POST';
    fetch(endpoint, {
      method,
      headers: getAuthHeaders(),
      body: JSON.stringify(updatedApplication)
    })
      .then(async res => {
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          console.error('Failed to save job to MySQL:', errData);
          alert('Could not save application to MySQL: ' + (errData.error || res.statusText));
          return;
        }
        await loadJobs();
      })
      .catch(err => {
        console.error('Failed to sync job to MySQL:', err);
        alert('Network error while saving application.');
      });
  } else {
    saveToStorage();
    renderApp();
  }

  closeAppFormModal();
}

// ============================================================================
// Resume Attachment Handling (Base64 + File API)
// ============================================================================

function setupResumeHandling() {
  const dropzone = elements.resumeDropzone;
  const fileInput = elements.formResumeFile;

  elements.btnBrowseResume.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', e => {
    if (e.target.files && e.target.files[0]) {
      processSelectedResume(e.target.files[0]);
    }
  });

  // Drag and Drop files into dropzone
  ['dragenter', 'dragover'].forEach(eventName => {
    dropzone.addEventListener(eventName, e => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add('drag-active');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, e => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove('drag-active');
    });
  });

  dropzone.addEventListener('drop', e => {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedResume(e.dataTransfer.files[0]);
    }
  });

  elements.btnRemoveResume.addEventListener('click', () => {
    activeEditingResume = null;
    fileInput.value = '';
    updateResumeDropzonePreview(null);
  });

  elements.btnDownloadAttachedResume.addEventListener('click', () => {
    if (activeEditingResume && activeEditingResume.dataUrl) {
      downloadResumeFile(activeEditingResume);
    }
  });
}

function processSelectedResume(file) {
  // Check file size (limit 5MB for browser localStorage safety)
  if (file.size > 5 * 1024 * 1024) {
    alert('File exceeds 5MB limit. Please attach a smaller PDF or document.');
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const sizeFormatted = file.size < 1024 * 1024
      ? `${Math.round(file.size / 1024)} KB`
      : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

    activeEditingResume = {
      fileName: file.name,
      fileSize: sizeFormatted,
      uploadedAt: new Date().toISOString(),
      dataUrl: e.target.result
    };

    updateResumeDropzonePreview(activeEditingResume);
  };
  reader.readAsDataURL(file);
}

function updateResumeDropzonePreview(resume) {
  if (resume) {
    elements.dropzoneEmptyState.style.display = 'none';
    elements.dropzoneFilePreview.style.display = 'flex';
    elements.previewResumeName.textContent = resume.fileName;
    elements.previewResumeSize.textContent = `${resume.fileSize} • Uploaded`;
  } else {
    elements.dropzoneEmptyState.style.display = 'flex';
    elements.dropzoneFilePreview.style.display = 'none';
  }
}

function downloadResumeFile(resume) {
  if (!resume || !resume.dataUrl) return;
  const link = document.createElement('a');
  link.href = resume.dataUrl;
  link.download = resume.fileName || 'Resume.pdf';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ============================================================================
// Detailed View Modal & Interview Milestones
// ============================================================================

function openDetailModal(jobId) {
  const app = applications.find(a => a.id === jobId);
  if (!app) return;

  currentDetailJobId = jobId;

  elements.detailJobTitle.textContent = app.title;
  elements.detailCompanyMode.textContent = `${app.company} • ${app.location || 'Remote'}`;

  // Status Badge
  const stageLabels = {
    wishlist: 'Wishlist',
    applied: 'Applied',
    shortlisted: 'Shortlisted',
    interviewing: 'Interviewing',
    offer: 'Offer Received',
    rejected: 'Rejected / Archived'
  };
  elements.detailStatusBadge.innerHTML = `<span class="card-mode-badge">${stageLabels[app.status] || app.status}</span>`;

  // Round Badge
  const roundLabels = {
    none: 'None Scheduled',
    hr_round: '📞 HR Screen',
    technical: '💻 Tech Round',
    managerial: '👥 Managerial',
    final_round: '🏁 Final Round'
  };
  elements.detailRoundBadge.innerHTML = `<span class="card-substage-badge substage-hr">${roundLabels[app.currentRound] || 'None'}</span>`;

  elements.detailSalary.textContent = app.salary || 'Not specified';
  elements.detailDate.textContent = app.dateApplied || '—';

  // URL link
  if (app.url) {
    elements.detailUrlLink.href = app.url;
    elements.detailUrlLink.style.display = 'inline-block';
  } else {
    elements.detailUrlLink.style.display = 'none';
  }

  // Resume Banner
  if (app.resume) {
    elements.detailResumeName.textContent = app.resume.fileName;
    elements.detailResumeMeta.textContent = `Uploaded: ${app.resume.fileSize} • Click to download`;
    elements.btnDetailDownloadResume.style.display = 'inline-flex';
    elements.btnDetailDownloadResume.onclick = () => downloadResumeFile(app.resume);
  } else {
    elements.detailResumeName.textContent = 'No Resume Attached';
    elements.detailResumeMeta.textContent = 'You can attach the tailored resume in edit mode.';
    elements.btnDetailDownloadResume.style.display = 'none';
  }

  // Notes
  elements.detailNotesText.textContent = app.notes || 'No notes added yet.';

  // Timeline List
  renderInterviewTimeline(app);

  elements.modalDetailView.classList.add('active');
}

function closeDetailModal() {
  elements.modalDetailView.classList.remove('active');
  currentDetailJobId = null;
}

function renderInterviewTimeline(app) {
  elements.detailTimelineList.innerHTML = '';
  const rounds = app.interviews || [];

  if (rounds.length === 0) {
    elements.detailTimelineList.innerHTML = `
      <div style="font-size: 13px; color: var(--text-muted); padding: 8px 0;">
        No interview rounds logged yet. Click "+ Add Round" above to track upcoming HR or Technical rounds.
      </div>
    `;
    return;
  }

  rounds.forEach((round, index) => {
    const item = document.createElement('div');
    item.className = 'timeline-item';
    item.innerHTML = `
      <div class="timeline-content">
        <div class="timeline-title-row">
          <span>${escapeHtml(round.type)}</span>
          <span style="font-size: 11px; color: var(--color-cyan);">${escapeHtml(round.date || 'TBD')}</span>
        </div>
        ${round.interviewer ? `<div style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">Interviewer: ${escapeHtml(round.interviewer)}</div>` : ''}
        ${round.notes ? `<div class="timeline-notes">${escapeHtml(round.notes)}</div>` : ''}
      </div>
      <button class="btn-icon btn-danger-icon" title="Remove Round" style="width: 24px; height: 24px; font-size: 12px;">&times;</button>
    `;

    // Delete round button
    item.querySelector('.btn-danger-icon').addEventListener('click', () => {
      const deletedRound = app.interviews.splice(index, 1)[0];
      if (isBackendConnected && currentUser && deletedRound && deletedRound.id) {
        fetch(`${API_BASE}/interviews/${deletedRound.id}`, {
          method: 'DELETE',
          headers: getAuthHeaders()
        }).catch(err => console.error('Failed to delete round from MySQL:', err));
      }
      saveToStorage();
      renderInterviewTimeline(app);
    });

    elements.detailTimelineList.appendChild(item);
  });
}

function handleAddInterviewRound() {
  if (!currentDetailJobId) return;
  const app = applications.find(a => a.id === currentDetailJobId);
  if (!app) return;

  const roundType = prompt('Enter interview round type (e.g. HR Screen, Technical Round, Managerial Round):', 'HR Screen');
  if (!roundType) return;

  const interviewer = prompt('Interviewer Name / Role (optional):', '');
  const date = prompt('Date and time (e.g. 2026-10-25 15:00):', '');
  const notes = prompt('Preparation notes or focus areas (optional):', '');

  const newRound = {
    id: `round_${Date.now()}`,
    type: roundType,
    interviewer: interviewer || '',
    date: date || '',
    notes: notes || ''
  };

  if (!app.interviews) app.interviews = [];
  app.interviews.push(newRound);

  if (isBackendConnected && currentUser) {
    fetch(`${API_BASE}/jobs/${app.id}/interviews`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(newRound)
    }).catch(err => console.error('Failed to save interview round to MySQL:', err));
  }

  saveToStorage();
  renderInterviewTimeline(app);
}

function handleDeleteJob() {
  if (!currentDetailJobId) return;
  if (!confirm('Are you sure you want to delete this job application?')) return;

  const jobIdToDelete = currentDetailJobId;

  if (isBackendConnected && currentUser) {
    fetch(`${API_BASE}/jobs/${jobIdToDelete}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    })
      .then(() => loadJobs())
      .catch(err => console.error('Failed to delete from MySQL:', err));
  }

  applications = applications.filter(a => a.id !== jobIdToDelete);
  saveToStorage();
  renderApp();
  closeDetailModal();
}

// ============================================================================
// Export & Import Data Utilities
// ============================================================================

function exportDataToJson() {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(applications, null, 2));
  const downloadAnchor = document.createElement('a');
  const dateStr = new Date().toISOString().split('T')[0];
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `jobflow_applications_backup_${dateStr}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

async function importApplicationsToBackend(imported) {
  const clearRes = await fetch(`${API_BASE}/jobs`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!clearRes.ok) {
    throw new Error('Failed to clear existing applications before import.');
  }

  const stamp = Date.now();
  for (let i = 0; i < imported.length; i++) {
    const item = imported[i];
    const jobId = `job_${stamp}_${i}_${Math.random().toString(36).slice(2, 6)}`;
    const jobPayload = { ...item, id: jobId };

    const jobRes = await fetch(`${API_BASE}/jobs`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(jobPayload)
    });
    if (!jobRes.ok) {
      throw new Error(`Failed to import "${item.company || 'application'}".`);
    }

    const rounds = Array.isArray(item.interviews) ? item.interviews : [];
    for (let r = 0; r < rounds.length; r++) {
      const roundId = `round_${stamp}_${i}_${r}_${Math.random().toString(36).slice(2, 6)}`;
      const roundPayload = { ...rounds[r], id: roundId };
      await fetch(`${API_BASE}/jobs/${jobId}/interviews`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(roundPayload)
      });
    }
  }

  await loadJobs();
}

function importDataFromJson(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const imported = JSON.parse(e.target.result);
      if (Array.isArray(imported)) {
        if (confirm(`Import ${imported.length} job applications? This will replace your current board.`)) {
          if (isBackendConnected && currentUser) {
            await importApplicationsToBackend(imported);
          } else {
            updateState(imported);
          }
        }
      } else {
        alert('Invalid JSON file format. Expected an array of job applications.');
      }
    } catch (err) {
      alert('Error importing JSON backup file: ' + err.message);
    }
  };
  reader.readAsText(file);
  event.target.value = ''; // Reset input
}

// ============================================================================
// Event Binding & Helper Functions
// ============================================================================

function bindEventListeners() {
  // Clear All / Reset Board
  if (elements.btnClearAll) {
    elements.btnClearAll.addEventListener('click', clearAllApplications);
  }

  // Add / Edit Modal
  if (elements.btnOpenAddModal) elements.btnOpenAddModal.addEventListener('click', openAddModal);
  if (elements.btnCloseForm) elements.btnCloseForm.addEventListener('click', closeAppFormModal);
  if (elements.btnCancelForm) elements.btnCancelForm.addEventListener('click', closeAppFormModal);
  if (elements.formJobApplication) elements.formJobApplication.addEventListener('submit', handleFormSubmit);
  if (elements.formStatus) elements.formStatus.addEventListener('change', toggleCurrentRoundVisibility);

  // Detail Modal
  if (elements.btnCloseDetail) elements.btnCloseDetail.addEventListener('click', closeDetailModal);
  if (elements.btnAddInterviewRound) elements.btnAddInterviewRound.addEventListener('click', handleAddInterviewRound);
  if (elements.btnDetailDelete) elements.btnDetailDelete.addEventListener('click', handleDeleteJob);
  if (elements.btnDetailEdit) elements.btnDetailEdit.addEventListener('click', () => openEditModal(currentDetailJobId));

  // Search & Filter
  if (elements.inputSearch) elements.inputSearch.addEventListener('input', renderKanban);
  if (elements.selectFilterMode) elements.selectFilterMode.addEventListener('change', renderKanban);
  if (elements.selectFilterResume) elements.selectFilterResume.addEventListener('change', renderKanban);
  if (elements.btnClearFilters) {
    elements.btnClearFilters.addEventListener('click', () => {
      if (elements.inputSearch) elements.inputSearch.value = '';
      if (elements.selectFilterMode) elements.selectFilterMode.value = 'all';
      if (elements.selectFilterResume) elements.selectFilterResume.value = 'all';
      renderKanban();
    });
  }

  // Export / Import
  if (elements.btnExportData) elements.btnExportData.addEventListener('click', exportDataToJson);
  if (elements.inputImportData) elements.inputImportData.addEventListener('change', importDataFromJson);

  // Close modals on clicking backdrop
  [elements.modalAppForm, elements.modalDetailView].forEach(modal => {
    if (modal) {
      modal.addEventListener('click', e => {
        if (e.target === modal) {
          modal.classList.remove('active');
        }
      });
    }
  });

  // Close modals on Escape key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      elements.modalAppForm.classList.remove('active');
      elements.modalDetailView.classList.remove('active');
      if (elements.modalAuth) elements.modalAuth.classList.remove('active');
    }
  });

  // User Authentication Listeners
  if (elements.btnOpenAuthModal) {
    elements.btnOpenAuthModal.addEventListener('click', () => openAuthModal('login'));
  }
  if (elements.btnCloseAuth) {
    elements.btnCloseAuth.addEventListener('click', closeAuthModal);
  }
  if (elements.tabLogin) {
    elements.tabLogin.addEventListener('click', () => switchAuthTab('login'));
  }
  if (elements.tabRegister) {
    elements.tabRegister.addEventListener('click', () => switchAuthTab('register'));
  }
  if (elements.formLogin) {
    elements.formLogin.addEventListener('submit', handleLoginSubmit);
  }
  if (elements.formRegister) {
    elements.formRegister.addEventListener('submit', handleRegisterSubmit);
  }
  if (elements.btnLogout) {
    elements.btnLogout.addEventListener('click', handleLogout);
  }

  // Close auth modal on clicking backdrop
  if (elements.modalAuth) {
    elements.modalAuth.addEventListener('click', e => {
      if (e.target === elements.modalAuth) {
        closeAuthModal();
      }
    });
  }

  // Setup Resume drag & drop and column dropzones
  setupResumeHandling();
  setupDragAndDropColumns();
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Start Application on Load
document.addEventListener('DOMContentLoaded', initApp);
