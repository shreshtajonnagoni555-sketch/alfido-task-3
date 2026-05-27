/**
 * DevPulse — GitHub Explorer
 * app.js — Main application logic
 *
 * Features:
 *  - GitHub REST API v3 integration
 *  - Real-time search with debouncing & suggestions
 *  - Category/language/sort filtering
 *  - Skeleton loading screens
 *  - Favorites with localStorage persistence
 *  - Dark/Light mode toggle
 *  - Animated counters
 *  - Particle canvas background
 *  - Responsive modal with repo details
 *  - Toast notifications
 *  - Pagination
 *  - API caching (in-memory + sessionStorage)
 *  - Error handling & retry
 *  - AOS scroll animations
 */

'use strict';

/* ============================================================
   CONFIG
   ============================================================ */
const CONFIG = {
  API_BASE: 'https://api.github.com',
  PER_PAGE: 12,
  DEBOUNCE_MS: 400,
  CACHE_TTL: 5 * 60 * 1000, // 5 minutes
  TOAST_DURATION: 3500,
  COUNTER_DURATION: 2000,
  SUGGESTIONS_LIMIT: 6,
};

/* ============================================================
   STATE
   ============================================================ */
const state = {
  theme: localStorage.getItem('devpulse-theme') || 'dark',
  favorites: JSON.parse(localStorage.getItem('devpulse-favorites') || '[]'),
  currentPage: 1,
  totalCount: 0,
  currentQuery: '',
  currentLang: '',
  currentSort: 'stars',
  currentTopic: '',
  trendingPeriod: 'daily',
  isLoading: false,
  cache: new Map(),
};

/* ============================================================
   CACHE HELPERS
   ============================================================ */
function cacheGet(key) {
  // Check in-memory first
  if (state.cache.has(key)) {
    const { data, ts } = state.cache.get(key);
    if (Date.now() - ts < CONFIG.CACHE_TTL) return data;
    state.cache.delete(key);
  }
  // Check sessionStorage
  try {
    const raw = sessionStorage.getItem('dp_' + key);
    if (raw) {
      const { data, ts } = JSON.parse(raw);
      if (Date.now() - ts < CONFIG.CACHE_TTL) {
        state.cache.set(key, { data, ts });
        return data;
      }
      sessionStorage.removeItem('dp_' + key);
    }
  } catch (_) {}
  return null;
}

function cacheSet(key, data) {
  const entry = { data, ts: Date.now() };
  state.cache.set(key, entry);
  try { sessionStorage.setItem('dp_' + key, JSON.stringify(entry)); } catch (_) {}
}

/* ============================================================
   API LAYER
   ============================================================ */
async function apiFetch(endpoint, params = {}) {
  const url = new URL(CONFIG.API_BASE + endpoint);
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') url.searchParams.set(k, v); });
  const cacheKey = url.toString();

  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/vnd.github.v3+json' },
  });

  if (res.status === 403) {
    const reset = res.headers.get('X-RateLimit-Reset');
    const resetTime = reset ? new Date(reset * 1000).toLocaleTimeString() : 'soon';
    throw new Error(`GitHub API rate limit exceeded. Resets at ${resetTime}.`);
  }
  if (!res.ok) throw new Error(`GitHub API error: ${res.status} ${res.statusText}`);

  const data = await res.json();
  cacheSet(cacheKey, data);
  return data;
}

async function searchRepos({ query = 'stars:>1000', lang = '', sort = 'stars', topic = '', page = 1 } = {}) {
  let q = query || 'stars:>1000';
  if (lang) q += ` language:${lang}`;
  if (topic) q += ` topic:${topic}`;
  return apiFetch('/search/repositories', { q, sort, order: 'desc', per_page: CONFIG.PER_PAGE, page });
}

async function getRepo(owner, repo) {
  return apiFetch(`/repos/${owner}/${repo}`);
}

async function getRepoTopics(owner, repo) {
  try {
    return apiFetch(`/repos/${owner}/${repo}/topics`);
  } catch (_) { return { names: [] }; }
}

async function getTrendingRepos(period = 'daily') {
  const dateMap = { daily: 1, weekly: 7, monthly: 30 };
  const days = dateMap[period] || 1;
  const since = new Date(Date.now() - days * 86400000).toISOString().split('T')[0];
  return apiFetch('/search/repositories', {
    q: `created:>${since} stars:>10`,
    sort: 'stars', order: 'desc', per_page: 9,
  });
}

async function getSearchSuggestions(query) {
  if (!query || query.length < 2) return [];
  try {
    const data = await apiFetch('/search/repositories', {
      q: query, sort: 'stars', order: 'desc', per_page: CONFIG.SUGGESTIONS_LIMIT,
    });
    return (data.items || []).map(r => ({ name: r.full_name, stars: r.stargazers_count }));
  } catch (_) { return []; }
}

/* ============================================================
   UTILITIES
   ============================================================ */
function debounce(fn, ms) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

function formatNumber(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function getLangClass(lang) {
  if (!lang) return 'lang-default';
  return 'lang-' + lang.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function animateCounter(el, target, duration = CONFIG.COUNTER_DURATION) {
  const start = performance.now();
  const startVal = 0;
  const update = (now) => {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    const current = Math.round(startVal + (target - startVal) * eased);
    el.textContent = formatNumber(current);
    if (progress < 1) requestAnimationFrame(update);
    else el.textContent = formatNumber(target);
  };
  requestAnimationFrame(update);
}

/* ============================================================
   TOAST NOTIFICATIONS
   ============================================================ */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.setAttribute('role', 'alert');
  toast.innerHTML = `
    <i class="fa-solid ${icons[type] || icons.info} toast-icon" aria-hidden="true"></i>
    <span>${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('removing');
    toast.addEventListener('animationend', () => toast.remove());
  }, CONFIG.TOAST_DURATION);
}

/* ============================================================
   SKELETON LOADERS
   ============================================================ */
function skeletonCard() {
  return `
    <div class="skeleton-card" aria-hidden="true">
      <div class="sk-header">
        <div class="skeleton sk-avatar"></div>
        <div class="sk-title-wrap">
          <div class="skeleton sk-line w-60"></div>
          <div class="skeleton sk-line w-40 h-8"></div>
        </div>
      </div>
      <div class="skeleton sk-line w-100"></div>
      <div class="skeleton sk-line w-80 h-8"></div>
      <div class="sk-tags">
        <div class="skeleton sk-tag"></div>
        <div class="skeleton sk-tag"></div>
        <div class="skeleton sk-tag"></div>
      </div>
      <div class="sk-stats">
        <div class="skeleton sk-stat"></div>
        <div class="skeleton sk-stat"></div>
        <div class="skeleton sk-stat"></div>
      </div>
      <div class="sk-footer">
        <div class="skeleton sk-footer-item"></div>
        <div class="skeleton sk-footer-item"></div>
      </div>
    </div>`;
}

function showSkeletons(containerId, count = CONFIG.PER_PAGE) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = Array(count).fill(skeletonCard()).join('');
}

/* ============================================================
   FAVORITES
   ============================================================ */
function isFavorite(id) {
  return state.favorites.some(f => f.id === id);
}

function toggleFavorite(repo) {
  const idx = state.favorites.findIndex(f => f.id === repo.id);
  if (idx === -1) {
    state.favorites.push(repo);
    showToast(`Added "${repo.name}" to favorites`, 'success');
  } else {
    state.favorites.splice(idx, 1);
    showToast(`Removed "${repo.name}" from favorites`, 'info');
  }
  localStorage.setItem('devpulse-favorites', JSON.stringify(state.favorites));
  updateFavBadge();
  renderFavorites();
  // Update all fav buttons for this repo
  document.querySelectorAll(`.card-fav-btn[data-id="${repo.id}"]`).forEach(btn => {
    btn.classList.toggle('active', isFavorite(repo.id));
    btn.setAttribute('aria-label', isFavorite(repo.id) ? 'Remove from favorites' : 'Add to favorites');
    btn.querySelector('i').className = isFavorite(repo.id) ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
  });
}

function updateFavBadge() {
  const badge = document.getElementById('favBadge');
  if (badge) badge.textContent = state.favorites.length;
}

/* ============================================================
   CARD RENDERER
   ============================================================ */
function buildRepoCard(repo, rank = null) {
  const fav = isFavorite(repo.id);
  const langClass = getLangClass(repo.language);
  const topics = (repo.topics || []).slice(0, 3);
  const rankBadge = rank !== null
    ? `<div class="rank-badge rank-${rank <= 3 ? rank : 'other'}" aria-label="Rank ${rank}">${rank}</div>`
    : '';

  return `
    <article class="repo-card fade-in-up" role="listitem"
      data-id="${repo.id}"
      data-owner="${escapeHtml(repo.owner?.login || '')}"
      data-repo="${escapeHtml(repo.name)}"
      tabindex="0"
      aria-label="${escapeHtml(repo.full_name)} repository"
    >
      ${rankBadge}
      <div class="card-header">
        <img
          class="card-avatar"
          src="${escapeHtml(repo.owner?.avatar_url || '')}"
          alt="${escapeHtml(repo.owner?.login || '')} avatar"
          loading="lazy"
          width="48" height="48"
          onerror="this.src='https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png'"
        />
        <div class="card-title-wrap">
          <div class="card-repo-name">${escapeHtml(repo.name)}</div>
          <div class="card-owner">by ${escapeHtml(repo.owner?.login || '')}</div>
        </div>
        <button
          class="card-fav-btn ${fav ? 'active' : ''}"
          data-id="${repo.id}"
          aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}"
          title="${fav ? 'Remove from favorites' : 'Add to favorites'}"
        >
          <i class="${fav ? 'fa-solid' : 'fa-regular'} fa-heart" aria-hidden="true"></i>
        </button>
      </div>

      ${repo.description
        ? `<p class="card-desc">${escapeHtml(repo.description)}</p>`
        : `<p class="card-desc" style="opacity:0.4;font-style:italic">No description provided.</p>`
      }

      ${topics.length
        ? `<div class="card-topics" aria-label="Topics">
            ${topics.map(t => `<span class="topic-tag">${escapeHtml(t)}</span>`).join('')}
           </div>`
        : ''
      }

      <div class="card-stats" aria-label="Repository statistics">
        <span class="card-stat stars" title="Stars">
          <i class="fa-solid fa-star" aria-hidden="true"></i>
          ${formatNumber(repo.stargazers_count || 0)}
        </span>
        <span class="card-stat forks" title="Forks">
          <i class="fa-solid fa-code-fork" aria-hidden="true"></i>
          ${formatNumber(repo.forks_count || 0)}
        </span>
        <span class="card-stat issues" title="Open Issues">
          <i class="fa-solid fa-circle-dot" aria-hidden="true"></i>
          ${formatNumber(repo.open_issues_count || 0)}
        </span>
        ${repo.watchers_count
          ? `<span class="card-stat watchers" title="Watchers">
              <i class="fa-solid fa-eye" aria-hidden="true"></i>
              ${formatNumber(repo.watchers_count)}
             </span>`
          : ''
        }
      </div>

      <div class="card-footer">
        <span class="card-lang">
          ${repo.language
            ? `<span class="lang-dot ${langClass}" aria-hidden="true"></span>${escapeHtml(repo.language)}`
            : '<span style="opacity:0.4">Unknown</span>'
          }
        </span>
        <span class="card-updated" title="Last updated">
          <i class="fa-regular fa-clock" aria-hidden="true"></i>
          ${timeAgo(repo.updated_at || repo.pushed_at)}
        </span>
      </div>
    </article>`;
}

function attachCardListeners(container) {
  container.querySelectorAll('.repo-card').forEach(card => {
    // Click card → open modal
    card.addEventListener('click', (e) => {
      if (e.target.closest('.card-fav-btn')) return;
      openModal(card.dataset.owner, card.dataset.repo);
    });
    // Keyboard: Enter/Space → open modal
    card.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('.card-fav-btn')) {
        e.preventDefault();
        openModal(card.dataset.owner, card.dataset.repo);
      }
    });
    // Fav button
    card.querySelector('.card-fav-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = parseInt(card.dataset.id);
      // Build minimal repo object from card DOM
      const repo = {
        id,
        name: card.querySelector('.card-repo-name')?.textContent || '',
        full_name: `${card.dataset.owner}/${card.dataset.repo}`,
        owner: { login: card.dataset.owner, avatar_url: card.querySelector('.card-avatar')?.src || '' },
        description: card.querySelector('.card-desc')?.textContent || '',
        stargazers_count: 0,
        forks_count: 0,
        open_issues_count: 0,
        language: card.querySelector('.card-lang')?.textContent?.trim() || '',
        updated_at: new Date().toISOString(),
        html_url: `https://github.com/${card.dataset.owner}/${card.dataset.repo}`,
        topics: [],
      };
      toggleFavorite(repo);
    });
  });
}

/* ============================================================
   MODAL
   ============================================================ */
async function openModal(owner, repoName) {
  const overlay = document.getElementById('modalOverlay');
  const content = document.getElementById('modalContent');
  overlay.setAttribute('aria-hidden', 'false');
  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';

  content.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:center;padding:60px 0">
      <div class="spinner" aria-label="Loading repository details"></div>
    </div>`;

  try {
    const [repo, topicsData] = await Promise.all([
      getRepo(owner, repoName),
      getRepoTopics(owner, repoName),
    ]);
    const topics = topicsData.names || repo.topics || [];
    const fav = isFavorite(repo.id);

    content.innerHTML = `
      <div class="modal-repo-header">
        <img class="modal-avatar"
          src="${escapeHtml(repo.owner?.avatar_url || '')}"
          alt="${escapeHtml(repo.owner?.login || '')} avatar"
          width="72" height="72"
          onerror="this.src='https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png'"
        />
        <div>
          <h2 class="modal-title" id="modalTitle">${escapeHtml(repo.full_name)}</h2>
          <p class="modal-owner">
            <i class="fa-solid fa-user" aria-hidden="true"></i>
            ${escapeHtml(repo.owner?.login || '')}
            ${repo.language ? ` &nbsp;·&nbsp; <span class="lang-dot ${getLangClass(repo.language)}" style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px"></span>${escapeHtml(repo.language)}` : ''}
          </p>
        </div>
      </div>

      <p class="modal-desc">${escapeHtml(repo.description || 'No description provided.')}</p>

      <div class="modal-stats-grid" aria-label="Repository statistics">
        <div class="modal-stat-card">
          <span class="modal-stat-val">${formatNumber(repo.stargazers_count || 0)}</span>
          <div class="modal-stat-lbl"><i class="fa-solid fa-star" style="color:#ffcc00"></i> Stars</div>
        </div>
        <div class="modal-stat-card">
          <span class="modal-stat-val">${formatNumber(repo.forks_count || 0)}</span>
          <div class="modal-stat-lbl"><i class="fa-solid fa-code-fork" style="color:#ff6b6b"></i> Forks</div>
        </div>
        <div class="modal-stat-card">
          <span class="modal-stat-val">${formatNumber(repo.open_issues_count || 0)}</span>
          <div class="modal-stat-lbl"><i class="fa-solid fa-circle-dot" style="color:#ff4444"></i> Issues</div>
        </div>
        <div class="modal-stat-card">
          <span class="modal-stat-val">${formatNumber(repo.watchers_count || 0)}</span>
          <div class="modal-stat-lbl"><i class="fa-solid fa-eye" style="color:#cc0000"></i> Watchers</div>
        </div>
        <div class="modal-stat-card">
          <span class="modal-stat-val">${formatNumber(repo.size || 0)}<small style="font-size:0.6em"> KB</small></span>
          <div class="modal-stat-lbl"><i class="fa-solid fa-database"></i> Size</div>
        </div>
        <div class="modal-stat-card">
          <span class="modal-stat-val" style="font-size:0.9rem">${timeAgo(repo.created_at)}</span>
          <div class="modal-stat-lbl"><i class="fa-solid fa-calendar"></i> Created</div>
        </div>
      </div>

      ${topics.length ? `
        <div class="modal-topics" aria-label="Topics">
          ${topics.map(t => `<span class="topic-tag">${escapeHtml(t)}</span>`).join('')}
        </div>` : ''
      }

      <div class="modal-actions">
        <a href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer"
          class="modal-link primary" aria-label="View on GitHub">
          <i class="fa-brands fa-github" aria-hidden="true"></i> View on GitHub
        </a>
        ${repo.homepage ? `
          <a href="${escapeHtml(repo.homepage)}" target="_blank" rel="noopener noreferrer"
            class="modal-link secondary" aria-label="Visit homepage">
            <i class="fa-solid fa-globe" aria-hidden="true"></i> Homepage
          </a>` : ''
        }
        <button class="modal-link secondary" id="modalFavBtn"
          aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}">
          <i class="${fav ? 'fa-solid' : 'fa-regular'} fa-heart" style="color:var(--red)" aria-hidden="true"></i>
          ${fav ? 'Saved' : 'Save'}
        </button>
      </div>`;

    // Modal fav button
    document.getElementById('modalFavBtn')?.addEventListener('click', () => {
      toggleFavorite(repo);
      const btn = document.getElementById('modalFavBtn');
      const nowFav = isFavorite(repo.id);
      btn.innerHTML = `<i class="${nowFav ? 'fa-solid' : 'fa-regular'} fa-heart" style="color:var(--red)" aria-hidden="true"></i> ${nowFav ? 'Saved' : 'Save'}`;
      btn.setAttribute('aria-label', nowFav ? 'Remove from favorites' : 'Add to favorites');
    });

  } catch (err) {
    content.innerHTML = `
      <div class="error-state">
        <div class="error-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
        <h3>Failed to load repository</h3>
        <p>${escapeHtml(err.message)}</p>
        <button class="btn-retry" onclick="openModal('${escapeHtml(owner)}','${escapeHtml(repoName)}')">
          <i class="fa-solid fa-rotate-right"></i> Retry
        </button>
      </div>`;
  }
}

function closeModal() {
  const overlay = document.getElementById('modalOverlay');
  overlay.classList.remove('open');
  overlay.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

/* ============================================================
   TRENDING
   ============================================================ */
async function loadTrending(period = 'daily') {
  state.trendingPeriod = period;
  const grid = document.getElementById('trendingGrid');
  showSkeletons('trendingGrid', 9);

  try {
    const data = await getTrendingRepos(period);
    const repos = data.items || [];

    if (!repos.length) {
      grid.innerHTML = `<div class="empty-state">
        <div class="empty-icon"><i class="fa-solid fa-magnifying-glass"></i></div>
        <h3>No trending repos found</h3>
        <p>Try a different time period.</p>
      </div>`;
      return;
    }

    grid.innerHTML = repos.map((repo, i) => buildRepoCard(repo, i + 1)).join('');
    attachCardListeners(grid);
  } catch (err) {
    grid.innerHTML = `<div class="error-state">
      <div class="error-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
      <h3>Failed to load trending repos</h3>
      <p>${escapeHtml(err.message)}</p>
      <button class="btn-retry" onclick="loadTrending('${period}')">
        <i class="fa-solid fa-rotate-right"></i> Retry
      </button>
    </div>`;
    showToast(err.message, 'error');
  }
}

/* ============================================================
   EXPLORE / SEARCH
   ============================================================ */
async function loadRepos({ page = 1 } = {}) {
  if (state.isLoading) return;
  state.isLoading = true;
  state.currentPage = page;

  const grid = document.getElementById('repoGrid');
  const resultsInfo = document.getElementById('resultsInfo');
  showSkeletons('repoGrid', CONFIG.PER_PAGE);
  if (resultsInfo) resultsInfo.innerHTML = '';

  try {
    const data = await searchRepos({
      query: state.currentQuery || 'stars:>5000',
      lang: state.currentLang,
      sort: state.currentSort,
      topic: state.currentTopic,
      page,
    });

    const repos = data.items || [];
    state.totalCount = Math.min(data.total_count || 0, 1000); // GitHub caps at 1000

    if (!repos.length) {
      grid.innerHTML = `<div class="empty-state">
        <div class="empty-icon"><i class="fa-solid fa-magnifying-glass"></i></div>
        <h3>No repositories found</h3>
        <p>Try adjusting your search or filters.</p>
      </div>`;
      renderPagination(0, page);
      if (resultsInfo) resultsInfo.innerHTML = '';
      return;
    }

    grid.innerHTML = repos.map(r => buildRepoCard(r)).join('');
    attachCardListeners(grid);

    if (resultsInfo) {
      resultsInfo.innerHTML = `
        <span class="results-count">
          Showing <strong>${(page - 1) * CONFIG.PER_PAGE + 1}–${Math.min(page * CONFIG.PER_PAGE, state.totalCount)}</strong>
          of <strong>${formatNumber(state.totalCount)}</strong> repositories
        </span>
        <span>Page ${page} of ${Math.ceil(state.totalCount / CONFIG.PER_PAGE)}</span>`;
    }

    renderPagination(state.totalCount, page);
  } catch (err) {
    grid.innerHTML = `<div class="error-state">
      <div class="error-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
      <h3>Failed to load repositories</h3>
      <p>${escapeHtml(err.message)}</p>
      <button class="btn-retry" onclick="loadRepos({page:${page}})">
        <i class="fa-solid fa-rotate-right"></i> Retry
      </button>
    </div>`;
    showToast(err.message, 'error');
  } finally {
    state.isLoading = false;
  }
}

/* ============================================================
   PAGINATION
   ============================================================ */
function renderPagination(total, current) {
  const container = document.getElementById('pagination');
  if (!container) return;
  const totalPages = Math.min(Math.ceil(total / CONFIG.PER_PAGE), 84); // GitHub max
  if (totalPages <= 1) { container.innerHTML = ''; return; }

  const pages = [];
  const delta = 2;
  const range = [];
  for (let i = Math.max(2, current - delta); i <= Math.min(totalPages - 1, current + delta); i++) range.push(i);
  if (current - delta > 2) range.unshift('...');
  if (current + delta < totalPages - 1) range.push('...');
  range.unshift(1);
  if (totalPages > 1) range.push(totalPages);

  let html = `
    <button class="page-btn" ${current === 1 ? 'disabled' : ''} data-page="${current - 1}" aria-label="Previous page">
      <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
    </button>`;

  range.forEach(p => {
    if (p === '...') {
      html += `<span class="page-ellipsis" aria-hidden="true">…</span>`;
    } else {
      html += `<button class="page-btn ${p === current ? 'active' : ''}" data-page="${p}" aria-label="Page ${p}" ${p === current ? 'aria-current="page"' : ''}>${p}</button>`;
    }
  });

  html += `
    <button class="page-btn" ${current === totalPages ? 'disabled' : ''} data-page="${current + 1}" aria-label="Next page">
      <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
    </button>`;

  container.innerHTML = html;
  container.querySelectorAll('.page-btn:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = parseInt(btn.dataset.page);
      if (p && p !== state.currentPage) {
        loadRepos({ page: p });
        document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

/* ============================================================
   FAVORITES RENDER
   ============================================================ */
function renderFavorites() {
  const grid = document.getElementById('favGrid');
  const empty = document.getElementById('favEmpty');
  if (!grid) return;

  if (!state.favorites.length) {
    grid.innerHTML = `<div class="empty-state" id="favEmpty">
      <div class="empty-icon"><i class="fa-regular fa-heart"></i></div>
      <h3>No favorites yet</h3>
      <p>Click the heart icon on any repository to save it here.</p>
    </div>`;
    return;
  }

  grid.innerHTML = state.favorites.map(r => buildRepoCard(r)).join('');
  attachCardListeners(grid);
}

/* ============================================================
   ACTIVE FILTERS DISPLAY
   ============================================================ */
function renderActiveFilters() {
  const container = document.getElementById('activeFilters');
  if (!container) return;
  const chips = [];
  if (state.currentQuery) chips.push({ label: `"${state.currentQuery}"`, key: 'query' });
  if (state.currentLang) chips.push({ label: `Lang: ${state.currentLang}`, key: 'lang' });
  if (state.currentTopic) chips.push({ label: `Topic: ${state.currentTopic}`, key: 'topic' });
  if (state.currentSort !== 'stars') chips.push({ label: `Sort: ${state.currentSort}`, key: 'sort' });

  container.innerHTML = chips.map(c => `
    <span class="filter-chip">
      ${escapeHtml(c.label)}
      <button onclick="clearFilter('${c.key}')" aria-label="Remove ${escapeHtml(c.label)} filter">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </span>`).join('');
}

function clearFilter(key) {
  if (key === 'query') { state.currentQuery = ''; document.getElementById('searchInput').value = ''; }
  if (key === 'lang') { state.currentLang = ''; document.getElementById('langFilter').value = ''; }
  if (key === 'topic') { state.currentTopic = ''; document.getElementById('topicFilter').value = ''; }
  if (key === 'sort') { state.currentSort = 'stars'; document.getElementById('sortFilter').value = 'stars'; }
  renderActiveFilters();
  loadRepos({ page: 1 });
}

/* ============================================================
   SEARCH SUGGESTIONS
   ============================================================ */
const debouncedSuggestions = debounce(async (query) => {
  const box = document.getElementById('searchSuggestions');
  if (!box || !query || query.length < 2) { box?.classList.remove('open'); return; }
  const suggestions = await getSearchSuggestions(query);
  if (!suggestions.length) { box.classList.remove('open'); return; }
  box.innerHTML = suggestions.map(s => `
    <div class="suggestion-item" role="option" tabindex="0" data-name="${escapeHtml(s.name)}">
      <i class="fa-brands fa-github" aria-hidden="true"></i>
      <span>${escapeHtml(s.name)}</span>
      <span style="margin-left:auto;font-size:0.75rem;color:var(--t3)">
        <i class="fa-solid fa-star" aria-hidden="true"></i> ${formatNumber(s.stars)}
      </span>
    </div>`).join('');
  box.classList.add('open');
  box.querySelectorAll('.suggestion-item').forEach(item => {
    item.addEventListener('click', () => {
      const name = item.dataset.name;
      document.getElementById('heroSearch').value = name;
      box.classList.remove('open');
      state.currentQuery = name;
      document.getElementById('searchInput').value = name;
      renderActiveFilters();
      loadRepos({ page: 1 });
      document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
    });
    item.addEventListener('keydown', e => {
      if (e.key === 'Enter') item.click();
    });
  });
}, CONFIG.DEBOUNCE_MS);

/* ============================================================
   HERO STATS ANIMATION
   ============================================================ */
async function animateHeroStats() {
  try {
    // Fetch a quick stat from GitHub
    const data = await apiFetch('/search/repositories', { q: 'stars:>1', per_page: 1 });
    const total = data.total_count || 420000000;
    animateCounter(document.getElementById('statRepos'), Math.min(total, 420000000));
    animateCounter(document.getElementById('statDevs'), 100000000);
    animateCounter(document.getElementById('statStars'), 3500000);
  } catch (_) {
    animateCounter(document.getElementById('statRepos'), 420000000);
    animateCounter(document.getElementById('statDevs'), 100000000);
    animateCounter(document.getElementById('statStars'), 3500000);
  }
}

/* ============================================================
   PARTICLE CANVAS
   ============================================================ */
function initParticles() {
  const canvas = document.getElementById('particleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let particles = [];
  let animId;

  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
  }

  function createParticle() {
    return {
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.5 + 0.5,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      alpha: Math.random() * 0.5 + 0.1,
    };
  }

  function init() {
    resize();
    particles = Array.from({ length: 80 }, createParticle);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,26,26,${p.alpha})`;
      ctx.fill();
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
      if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
    });
    // Draw connecting lines
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 100) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(255,26,26,${0.07 * (1 - dist / 100)})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }
    animId = requestAnimationFrame(draw);
  }

  init();
  draw();
  window.addEventListener('resize', () => { cancelAnimationFrame(animId); init(); draw(); });
}

/* ============================================================
   THEME
   ============================================================ */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = document.getElementById('themeIcon');
  if (icon) {
    icon.className = theme === 'dark' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
  }
  localStorage.setItem('devpulse-theme', theme);
  state.theme = theme;
}

/* ============================================================
   INIT & EVENT LISTENERS
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  // Init AOS
  if (typeof AOS !== 'undefined') {
    AOS.init({ duration: 700, once: true, offset: 60, easing: 'ease-out-cubic' });
  }

  // Apply saved theme
  applyTheme(state.theme);

  // Init particles
  initParticles();

  // Animate hero stats
  animateHeroStats();

  // Load initial data
  loadTrending('daily');
  loadRepos({ page: 1 });
  renderFavorites();
  updateFavBadge();

  /* ── Theme Toggle ── */
  document.getElementById('themeToggle')?.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  /* ── Mobile Menu ── */
  const menuBtn = document.getElementById('navMenuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  menuBtn?.addEventListener('click', () => {
    const open = mobileMenu.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open);
    mobileMenu.setAttribute('aria-hidden', !open);
  });
  // Close mobile menu on link click
  mobileMenu?.querySelectorAll('.mobile-link').forEach(link => {
    link.addEventListener('click', () => {
      mobileMenu.classList.remove('open');
      menuBtn?.setAttribute('aria-expanded', 'false');
    });
  });

  /* ── Trending Tabs ── */
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      loadTrending(btn.dataset.period);
    });
  });

  /* ── Hero Search ── */
  const heroInput = document.getElementById('heroSearch');
  const heroBtn = document.getElementById('heroSearchBtn');

  heroInput?.addEventListener('input', (e) => {
    debouncedSuggestions(e.target.value.trim());
  });
  heroInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.getElementById('searchSuggestions')?.classList.remove('open');
    }
    if (e.key === 'Enter') heroBtn?.click();
  });
  // Close suggestions on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.hero-search-box')) {
      document.getElementById('searchSuggestions')?.classList.remove('open');
    }
  });

  heroBtn?.addEventListener('click', () => {
    const q = heroInput?.value.trim();
    if (!q) return;
    state.currentQuery = q;
    document.getElementById('searchInput').value = q;
    renderActiveFilters();
    loadRepos({ page: 1 });
    document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
    document.getElementById('searchSuggestions')?.classList.remove('open');
  });

  /* ── Explore Filters ── */
  const searchInput = document.getElementById('searchInput');
  const clearSearch = document.getElementById('clearSearch');
  const filterSearchBtn = document.getElementById('filterSearchBtn');

  const debouncedSearch = debounce(() => {
    state.currentQuery = searchInput?.value.trim() || '';
    renderActiveFilters();
    loadRepos({ page: 1 });
  }, CONFIG.DEBOUNCE_MS);

  searchInput?.addEventListener('input', (e) => {
    const val = e.target.value;
    if (clearSearch) clearSearch.style.display = val ? 'block' : 'none';
    debouncedSearch();
  });
  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      state.currentQuery = searchInput.value.trim();
      renderActiveFilters();
      loadRepos({ page: 1 });
    }
  });
  clearSearch?.addEventListener('click', () => {
    searchInput.value = '';
    clearSearch.style.display = 'none';
    state.currentQuery = '';
    renderActiveFilters();
    loadRepos({ page: 1 });
  });
  clearSearch?.addEventListener('keydown', (e) => { if (e.key === 'Enter') clearSearch.click(); });

  document.getElementById('langFilter')?.addEventListener('change', (e) => {
    state.currentLang = e.target.value;
    renderActiveFilters();
    loadRepos({ page: 1 });
  });
  document.getElementById('sortFilter')?.addEventListener('change', (e) => {
    state.currentSort = e.target.value;
    renderActiveFilters();
    loadRepos({ page: 1 });
  });
  document.getElementById('topicFilter')?.addEventListener('change', (e) => {
    state.currentTopic = e.target.value;
    renderActiveFilters();
    loadRepos({ page: 1 });
  });

  filterSearchBtn?.addEventListener('click', () => {
    state.currentQuery = searchInput?.value.trim() || '';
    state.currentLang = document.getElementById('langFilter')?.value || '';
    state.currentSort = document.getElementById('sortFilter')?.value || 'stars';
    state.currentTopic = document.getElementById('topicFilter')?.value || '';
    renderActiveFilters();
    loadRepos({ page: 1 });
  });

  /* ── Modal ── */
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  /* ── Clear Favorites ── */
  document.getElementById('clearFavBtn')?.addEventListener('click', () => {
    if (!state.favorites.length) { showToast('No favorites to clear', 'info'); return; }
    state.favorites = [];
    localStorage.setItem('devpulse-favorites', '[]');
    updateFavBadge();
    renderFavorites();
    showToast('All favorites cleared', 'info');
  });

  /* ── Navbar scroll effect ── */
  window.addEventListener('scroll', () => {
    const navbar = document.querySelector('.navbar');
    if (navbar) {
      if (window.scrollY > 20) {
        navbar.classList.add('scrolled');
      } else {
        navbar.classList.remove('scrolled');
      }
    }
  }, { passive: true });
});
