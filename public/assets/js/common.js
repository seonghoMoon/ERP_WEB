'use strict';

// ===================================================
// 공통 유틸리티
// ===================================================

/** 날짜 형식 변환: yyyyMMdd → yyyy-MM-dd */
function toDisplayDate(val) {
  if (!val || val.length !== 8) return val || '';
  return `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`;
}

/** 날짜 형식 변환: yyyy-MM-dd → yyyyMMdd */
function toDbDate(val) {
  if (!val) return '';
  return val.replace(/-/g, '');
}

/** 오늘 날짜를 yyyy-MM-dd 형식으로 반환 */
function todayDisplay() {
  return new Date().toISOString().slice(0, 10);
}

/** 숫자를 천 단위 콤마 형식으로 반환 */
function formatNumber(val) {
  if (val === null || val === undefined || val === '') return '';
  return Number(val).toLocaleString('ko-KR');
}

/** 콤마 제거 후 숫자 반환 */
function parseNumber(val) {
  return parseFloat(String(val).replace(/,/g, '')) || 0;
}

// ===================================================
// 세션 / 헤더 처리
// ===================================================

/** 세션 확인 후 비로그인이면 로그인 페이지로 이동 */
async function checkSession() {
  try {
    const res = await fetch('/api/session');
    if (!res.ok) {
      location.href = '/login.html';
      return null;
    }
    const data = await res.json();
    if (!data.success) {
      location.href = '/login.html';
      return null;
    }
    return data;
  } catch {
    location.href = '/login.html';
    return null;
  }
}

/** 헤더에 사용자 정보 표시 */
function setHeaderUserInfo(session) {
  const nameEl   = document.getElementById('headerUserInfo');
  const avatarEl = document.getElementById('userAvatar');
  if (nameEl && session) {
    nameEl.textContent = `${session.empName}`;
  }
  if (avatarEl && session && session.empName) {
    avatarEl.textContent = session.empName.charAt(0);
  }
}

/** 로그아웃 처리 */
async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  location.href = '/login.html';
}

// ===================================================
// 공통 레이아웃 HTML (헤더 + 사이드바 + 모바일 햄버거)
// ===================================================
function renderLayout(activePage) {
  const menuItems = [
    { href: '/main.html',          label: '공지사항',  id: 'notice',         icon: '📢' },
    { href: '/plan-register.html', label: '발주등록',  id: 'plan-register',  icon: '📋' },
    { href: '/plan-status.html',   label: '발주현황',  id: 'plan-status',    icon: '📊' },
  ];

  const navLinks = menuItems.map(m => {
    const cls = activePage === m.id ? 'active' : '';
    return `<a href="${m.href}" class="${cls}" onclick="closeSidebar()">
      <span class="nav-icon">${m.icon}</span>${m.label}
    </a>`;
  }).join('');

  document.getElementById('layoutHeader').innerHTML = `
    <div class="header-left">
      <button class="btn-hamburger" id="hamburgerBtn" onclick="toggleSidebar()" aria-label="메뉴">
        <span></span><span></span><span></span>
      </button>
      <div class="logo-wrap">
        <div class="logo-icon">SE</div>
        <div class="logo-text">
          <span class="company">SEOUL IEC</span>
          <span class="portal">발주 포털</span>
        </div>
      </div>
    </div>
    <div class="user-info">
      <div class="user-badge">
        <div class="user-avatar" id="userAvatar">-</div>
        <span class="user-name" id="headerUserInfo"></span>
      </div>
      <button class="btn-logout" onclick="logout()">로그아웃</button>
    </div>
  `;

  document.getElementById('layoutSidebar').innerHTML = `
    <div class="nav-section">메뉴</div>
    <nav>${navLinks}</nav>
  `;

  // 오버레이 삽입 (없을 때만)
  if (!document.getElementById('sidebarOverlay')) {
    const overlay = document.createElement('div');
    overlay.id = 'sidebarOverlay';
    overlay.className = 'sidebar-overlay';
    overlay.onclick = closeSidebar;
    document.body.appendChild(overlay);
  }
}

function toggleSidebar() {
  const sidebar = document.getElementById('layoutSidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const isOpen  = sidebar.classList.contains('open');
  isOpen ? closeSidebar() : openSidebar();
}
function openSidebar() {
  document.getElementById('layoutSidebar').classList.add('open');
  document.getElementById('sidebarOverlay').classList.add('open');
  document.body.style.overflow = 'hidden'; // 배경 스크롤 방지
}
function closeSidebar() {
  document.getElementById('layoutSidebar').classList.remove('open');
  const overlay = document.getElementById('sidebarOverlay');
  if (overlay) overlay.classList.remove('open');
  document.body.style.overflow = '';
}

// ===================================================
// 로딩 오버레이
// ===================================================
function showLoading(message = '로딩 중...') {
  let el = document.getElementById('loadingOverlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'loadingOverlay';
    el.innerHTML = `
      <div class="loading-spinner"></div>
      <div class="loading-text" id="loadingText"></div>
    `;
    document.body.appendChild(el);
  }
  document.getElementById('loadingText').textContent = message;
  el.classList.add('show');
}

function hideLoading() {
  const el = document.getElementById('loadingOverlay');
  if (el) el.classList.remove('show');
}

// ===================================================
// 토스트 알림
// ===================================================
function showToast(message, type = 'success') {
  let toast = document.getElementById('globalToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'globalToast';
    toast.style.cssText = `
      position:fixed; bottom:24px; right:24px; z-index:9999;
      padding:12px 20px; border-radius:6px; font-size:13px;
      box-shadow:0 4px 12px rgba(0,0,0,.15); transition:opacity .3s;
      font-family:'Malgun Gothic',sans-serif;
    `;
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.background = type === 'success' ? '#065f46' : '#991b1b';
  toast.style.color = '#fff';
  toast.style.opacity = '1';
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 3000);
}
