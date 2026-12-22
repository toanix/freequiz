/**
 * FreeQuiz - Main Application
 * Handles data, navigation, builder, play, and import/export.
 * Data is stored in Turso via /api; localStorage only keeps the session token.
 */

/* ===========================================
   CONSTANTS & STATE
   =========================================== */
const TOKEN_KEY = 'freequiz.session.token';
const THEME_MODE_KEY = 'freequiz.theme.mode';
const THEME_ACCENT_KEY = 'freequiz.theme.accent';
const DEFAULT_THEME_ACCENT = '#E05270';

const EMAILJS_PUBLIC_KEY = 'GsOUdLmm2QgS_CmdP';
const EMAILJS_SERVICE_ID = 'service_lktin9821';
const EMAILJS_TEMPLATE_ID = 'template_p4zdgwc';
const OTP_TTL_MINUTES = 15;
const THEME_PRESETS = [
  { name: 'Ngọc lục bảo', color: '#1F8A70' },
  { name: 'Xanh dương', color: '#2563EB' },
  { name: 'Tím Indigo', color: '#6D5CE7' },
  { name: 'Hồng san hô', color: '#E05270' },
  { name: 'Cam hổ phách', color: '#D97706' },
  { name: 'Xanh ngọc', color: '#0891B2' },
  { name: 'Xanh lá', color: '#16A34A' },
  { name: 'Đỏ ruby', color: '#DC2626' }
];
let sessionToken = localStorage.getItem(TOKEN_KEY) || '';
let themeMode = localStorage.getItem(THEME_MODE_KEY) === 'dark' ? 'dark' : 'light';
let themeAccent = /^#[0-9a-fA-F]{6}$/.test(localStorage.getItem(THEME_ACCENT_KEY) || '')
  ? localStorage.getItem(THEME_ACCENT_KEY).toUpperCase()
  : DEFAULT_THEME_ACCENT;

const TYPE_LABELS = {
  'multiple-choice': 'Trắc nghiệm',
  'true-false': 'Đúng / Sai',
  'short-answer': 'Trả lời ngắn'
};

const TYPE_PILL_CLASS = {
  'multiple-choice': 'play-q-type--mc',
  'true-false': 'play-q-type--tf',
  'short-answer': 'play-q-type--sa'
};

let quizzes = [];
let favorites = []; // array of quiz ids
let currentPage = 'home';
let activeCategory = 'all';
let adminFilter = 'all';

// Builder state
let builderEditingId = null; // null = creating new
let builderQuestions = [];

// Play state
let playState = null;
/*
playState = {
  quiz: {...},
  index: 0,
  answers: [ { checked: bool, correct: bool, value: any } ],
  mode: 'play' | 'review' // review after finish
}
*/

// Confirm modal state
let confirmResolver = null;

/* ===========================================
   UTILITIES
   =========================================== */
function uid(prefix = 'id') {
  return prefix + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function normalizeText(s) {
  return String(s ?? '').trim().toLowerCase();
}

function isDataImage(str) {
  return typeof str === 'string' && str.trim().startsWith('data:image');
}

function isLikelyImageSrc(str) {
  if (typeof str !== 'string') return false;
  const s = str.trim();
  if (!s) return false;
  if (s.startsWith('data:image')) return true;
  if (/^https?:\/\//i.test(s)) return true;
  return false;
}

function formatDate(ts) {
  try {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('vi-VN');
  } catch { return ''; }
}

const ICONS = {
  checkCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.3 2.3 4.7-5.3"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21a8 8 0 1 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>',
  lightbulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>',
  puzzle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17.5h7M17.5 14v7"/></svg>',
  math: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 10h2M14 10h2M8 14h2M14 14h2M8 18h2M14 18h2"/></svg>',
  science: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7.5 14h9"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11l5 5v9a2 2 0 0 1-2 2Z"/><path d="M8 9h5M8 13h8M8 17h6"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 1 0 18 13.5 13.5 0 0 1 0-18Z"/></svg>',
  language: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  tech: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg>',
  media: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m10 9 5 3-5 3V9Z"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  sports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
  art: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>'
};

function iconSvg(name) {
  return ICONS[name] || ICONS.info;
}

function renderMathInElementSafe(root) {
  if (!root) return;
  const fn = window.renderMathInElement;
  if (typeof fn !== 'function') return;
  try {
    fn(root, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\[', right: '\\]', display: true },
        { left: '\\(', right: '\\)', display: false },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false,
      ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
      strict: 'ignore'
    });
  } catch (e) {
    // KaTeX render failures should never break the quiz UI.
    console.warn('KaTeX render skipped:', e);
  }
}

function toast(message, type = 'info') {
  const wrap = document.getElementById('toastWrap');
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  const iconMap = { success: 'checkCircle', error: 'alert', info: 'info' };
  el.innerHTML = `<span class="toast__icon">${iconSvg(iconMap[type] || 'info')}</span><span class="toast__msg">${escapeHtml(message)}</span>`;
  wrap.appendChild(el);
  setTimeout(() => { el.remove(); }, 3400);
}

function showConfirm({ title, message, okText = 'Xóa', cancelText = 'Hủy', icon = 'alert', danger = true }) {
  return new Promise((resolve) => {
    confirmResolver = resolve;
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMsg').textContent = message;
    const iconEl = document.getElementById('confirmIcon');
    iconEl.innerHTML = iconSvg(icon);
    iconEl.className = 'modal__icon' + (danger ? '' : ' modal__icon--warn');
    const okBtn = document.getElementById('confirmOkBtn');
    okBtn.textContent = okText;
    okBtn.className = 'btn ' + (danger ? 'btn--danger' : 'btn--primary');
    document.getElementById('confirmCancelBtn').textContent = cancelText;
    const modal = document.getElementById('confirmModal');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  });
}

function closeConfirm(result) {
  const modal = document.getElementById('confirmModal');
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  if (confirmResolver) {
    confirmResolver(result);
    confirmResolver = null;
  }
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
/* ===========================================
   DATA — Turso API
   =========================================== */
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (e) {
    toast('Không kết nối được máy chủ dữ liệu.', 'error');
    throw e;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `HTTP ${response.status}`);
    toast(err.message, 'error');
    throw err;
  }
  return data;
}

/* ===========================================
   SAMPLE DATA
   =========================================== */
function getSampleQuizzes() {
  const now = Date.now();
  return [
    {
      id: 'sample_1',
      mine: false,
      isFromAdmin: true,
      isSample: true,
      ownerName: 'Admin',
      ownerRole: 'admin',
      title: 'Kiến thức tổng quát cơ bản',
      description: 'Bộ câu hỏi vui về thế giới xung quanh: địa lý, khoa học và đời sống.',
      category: 'Kiến thức chung',
      coverImage: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=70',
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
      questions: [
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'Hành tinh nào được gọi là "Hành tinh Đỏ"?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: 'Sao Kim', isCorrect: false },
            { id: uid('o'), text: 'Sao Hỏa', isCorrect: true },
            { id: uid('o'), text: 'Sao Mộc', isCorrect: false },
            { id: uid('o'), text: 'Sao Thủy', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'true-false',
          question: 'Hãy xác định các nhận định sau là Đúng hay Sai:',
          image: '',
          points: 1,
          statements: [
            { id: uid('s'), text: 'Nước sôi ở 100°C tại mực nước biển.', isCorrect: true },
            { id: uid('s'), text: 'Cá voi là một loài cá.', isCorrect: false },
            { id: uid('s'), text: 'Ánh sáng di chuyển nhanh hơn âm thanh.', isCorrect: true }
          ]
        },
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Thủ đô của Việt Nam là gì?',
          image: '',
          points: 1,
          answerType: 'text',
          acceptedAnswers: ['Hà Nội', 'Ha Noi', 'Hanoi'],
          caseSensitive: false
        },
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'Đại dương nào lớn nhất trên Trái Đất?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: 'Đại Tây Dương', isCorrect: false },
            { id: uid('o'), text: 'Ấn Độ Dương', isCorrect: false },
            { id: uid('o'), text: 'Thái Bình Dương', isCorrect: true },
            { id: uid('o'), text: 'Bắc Băng Dương', isCorrect: false }
          ]
        }
      ]
    },
    {
      id: 'sample_2',
      mine: false,
      isFromAdmin: true,
      isSample: true,
      ownerName: 'Admin',
      ownerRole: 'admin',
      title: 'Toán học vui',
      description: 'Luyện tư duy nhanh với các câu hỏi toán đơn giản, phù hợp mọi lứa tuổi.',
      category: 'Toán học',
      coverImage: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=1200&q=70',
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
      questions: [
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Kết quả của 15 × 8 là bao nhiêu?',
          image: '',
          points: 1,
          answerType: 'number',
          acceptedAnswers: ['120'],
          caseSensitive: false
        },
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'Số nào sau đây là số nguyên tố?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: '21', isCorrect: false },
            { id: uid('o'), text: '29', isCorrect: true },
            { id: uid('o'), text: '33', isCorrect: false },
            { id: uid('o'), text: '39', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'true-false',
          question: 'Đánh giá các phát biểu sau:',
          image: '',
          points: 1,
          statements: [
            { id: uid('s'), text: 'Tổng ba góc trong một tam giác bằng 180°.', isCorrect: true },
            { id: uid('s'), text: 'Số 0 là số nguyên dương.', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Căn bậc hai của 81 là bao nhiêu?',
          image: '',
          points: 1,
          answerType: 'number',
          acceptedAnswers: ['9'],
          caseSensitive: false
        }
      ]
    },
    {
      id: 'sample_3',
      mine: false,
      isFromAdmin: true,
      isSample: true,
      ownerName: 'Admin',
      ownerRole: 'admin',
      title: 'Kiến thức công nghệ',
      description: 'Kiểm tra hiểu biết của bạn về Internet, máy tính và công nghệ hiện đại.',
      category: 'Công nghệ',
      coverImage: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=70',
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
      questions: [
        {
          id: uid('q'),
          type: 'multiple-choice',
          question: 'HTML là viết tắt của cụm từ nào?',
          image: '',
          points: 1,
          options: [
            { id: uid('o'), text: 'HyperText Markup Language', isCorrect: true },
            { id: uid('o'), text: 'High Transfer Machine Language', isCorrect: false },
            { id: uid('o'), text: 'Hyperlink and Text Management Language', isCorrect: false },
            { id: uid('o'), text: 'Home Tool Markup Language', isCorrect: false }
          ]
        },
        {
          id: uid('q'),
          type: 'true-false',
          question: 'Chọn Đúng hoặc Sai cho các nhận định sau:',
          image: '',
          points: 1,
          statements: [
            { id: uid('s'), text: 'CPU được xem là "bộ não" của máy tính.', isCorrect: true },
            { id: uid('s'), text: 'RAM lưu trữ dữ liệu vĩnh viễn ngay cả khi tắt máy.', isCorrect: false },
            { id: uid('s'), text: 'HTTPS an toàn hơn HTTP.', isCorrect: true }
          ]
        },
        {
          id: uid('q'),
          type: 'short-answer',
          question: 'Hệ điều hành mã nguồn mở phổ biến trên máy chủ có tên là gì?',
          image: '',
          points: 1,
          answerType: 'text',
          acceptedAnswers: ['Linux', 'GNU/Linux'],
          caseSensitive: false
        }
      ]
    }
  ];
}
/* ===========================================
   INITIALIZATION
   =========================================== */
async function reloadBootstrap() {
  try {
    const data = await api('/bootstrap');
    currentUser = data.user || null;
    quizzes = (data.quizzes || []).map(normalizeQuiz);
    favorites = (data.favorites || []).filter(id => quizzes.some(q => q.id === id));
    return true;
  } catch (e) {
    return false;
  }
}

async function init() {
  applyTheme();
  const ok = await reloadBootstrap();
  if (!ok) {
    quizzes = getSampleQuizzes();
    favorites = [];
  }

  // Initial render
  updateAuthUI();
  renderThemeUI();
  bindGlobalEvents();

  // Handle hash routing
  handleHashRoute();
  window.addEventListener('hashchange', handleHashRoute);
}


function bindGlobalEvents() {
  // Close modal on escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('confirmModal');
      if (modal.classList.contains('is-open')) closeConfirm(false);
      const themeModal = document.getElementById('themeModal');
      if (themeModal?.classList.contains('is-open')) closeThemeModal();
      const authModal = document.getElementById('authModal');
      if (authModal?.classList.contains('is-open')) closeAuthModal();
      closePlayMap();
      toggleSidebar(false);
    }
  });
}

/* ===========================================
   THEME — Dark mode & Accent color
   =========================================== */
function parseHex(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 31, g: 138, b: 112 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function rgbToHex({ r, g, b }) {
  const toHex = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function mixRgb(a, b, t) {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  };
}

function relativeLuminance({ r, g, b }) {
  const lin = c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function applyTheme() {
  const root = document.documentElement;
  const isDark = themeMode === 'dark';
  if (isDark) root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');

  const rgb = parseHex(themeAccent);
  const dark = mixRgb(rgb, { r: 0, g: 0, b: 0 }, 0.18);
  const light = mixRgb(rgb, { r: 255, g: 255, b: 255 }, isDark ? 0.30 : 0.18);
  const ink = isDark
    ? mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.38)
    : mixRgb(rgb, { r: 0, g: 0, b: 0 }, 0.22);
  const soft = isDark
    ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.18)`
    : rgbToHex(mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.88));
  const glow = isDark
    ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.34)`
    : rgbToHex(mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.72));
  const onPrimary = relativeLuminance(rgb) > 0.52 ? '#14201E' : '#FFFFFF';

  root.style.setProperty('--primary', themeAccent);
  root.style.setProperty('--primary-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
  root.style.setProperty('--primary-dark', rgbToHex(dark));
  root.style.setProperty('--primary-light', rgbToHex(light));
  root.style.setProperty('--primary-ink', rgbToHex(ink));
  root.style.setProperty('--primary-soft', soft);
  root.style.setProperty('--primary-glow', glow);
  root.style.setProperty('--on-primary', onPrimary);
}

function renderThemeUI() {
  const isDark = themeMode === 'dark';
  const modeIcon = document.getElementById('themeModeIcon');
  const modeLabel = document.getElementById('themeModeLabel');
  const topbarModeBtn = document.getElementById('topbarThemeModeBtn');
  if (modeIcon) modeIcon.innerHTML = iconSvg(isDark ? 'sun' : 'moon');
  if (modeLabel) modeLabel.textContent = isDark ? 'Chế độ sáng' : 'Chế độ tối';
  if (topbarModeBtn) {
    topbarModeBtn.innerHTML = iconSvg(isDark ? 'sun' : 'moon');
    topbarModeBtn.title = isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối';
  }

  document.getElementById('themeOptLight')?.classList.toggle('is-active', !isDark);
  document.getElementById('themeOptDark')?.classList.toggle('is-active', isDark);

  const customInput = document.getElementById('themeCustomColor');
  const hexLabel = document.getElementById('themeHexLabel');
  if (customInput) customInput.value = themeAccent;
  if (hexLabel) hexLabel.textContent = themeAccent;

  const swatchesWrap = document.getElementById('themeSwatches');
  if (swatchesWrap) {
    swatchesWrap.innerHTML = THEME_PRESETS.map(p => `
      <button type="button" class="theme-swatch ${p.color.toUpperCase() === themeAccent ? 'is-active' : ''}" onclick="setThemeAccent('${p.color}')">
        <span class="theme-swatch__dot" style="background:${p.color};"></span>
        <span class="theme-swatch__name">${escapeHtml(p.name)}</span>
      </button>
    `).join('');
  }
}

function setThemeMode(mode) {
  themeMode = mode === 'dark' ? 'dark' : 'light';
  try { localStorage.setItem(THEME_MODE_KEY, themeMode); } catch {}
  applyTheme();
  renderThemeUI();
}

function toggleDarkMode() {
  setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
}

function setThemeAccent(hex) {
  const clean = String(hex || '').trim().toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(clean)) return;
  themeAccent = clean;
  try { localStorage.setItem(THEME_ACCENT_KEY, themeAccent); } catch {}
  applyTheme();
  renderThemeUI();
}

function resetTheme() {
  themeMode = 'light';
  themeAccent = DEFAULT_THEME_ACCENT;
  try {
    localStorage.removeItem(THEME_MODE_KEY);
    localStorage.removeItem(THEME_ACCENT_KEY);
  } catch {}
  applyTheme();
  renderThemeUI();
  toast('Đã khôi phục giao diện mặc định.', 'info');
}

function openThemeModal() {
  renderThemeUI();
  const modal = document.getElementById('themeModal');
  if (!modal) return;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
}

function closeThemeModal() {
  const modal = document.getElementById('themeModal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
}

function handleHashRoute() {
  const hash = (location.hash || '#home').replace('#', '').trim();
  // support routes like play:<id>
  if (hash.startsWith('play:')) {
    const id = hash.slice(5);
    const quiz = quizzes.find(q => q.id === id);
    if (quiz) {
      startPlay(id, { silent: true });
      return;
    }
  }
  if (hash.startsWith('edit:')) {
    const id = hash.slice(5);
    const quiz = quizzes.find(q => q.id === id);
    if (quiz) {
      editQuiz(id, { silent: true });
      return;
    }
  }
  const allowed = ['home', 'explore', 'create', 'favorites', 'myquizzes', 'admin', 'play', 'result'];
  const page = allowed.includes(hash) ? hash : 'home';
  // don't jump to restricted pages without auth or state
  if (page === 'favorites' && !canFavorite()) { navigate('explore'); return; }
  if (page === 'myquizzes' && isGuest()) { navigate('explore'); return; }
  if (page === 'admin' && !isAdmin()) { navigate('explore'); return; }
  if (page === 'play' && !playState) { navigate('explore'); return; }
  if (page === 'result' && !playState) { navigate('explore'); return; }
  showPage(page, { updateHash: false });
}

/* ===========================================
   NAVIGATION
   =========================================== */
function navigate(page, options = {}) {
  if (page === 'favorites' && !canFavorite()) {
    toast('Hãy đăng nhập để xem quiz yêu thích.', 'info');
    openAuthModal();
    page = 'explore';
  }
  if (page === 'myquizzes' && isGuest()) {
    toast('Hãy đăng nhập để quản lý Quiz của tôi. Khách vẫn có thể tạo quiz để đóng góp.', 'info');
    openAuthModal();
    page = 'explore';
  }
  if (page === 'admin' && !isAdmin()) {
    toast('Chỉ quản trị viên mới truy cập được mục này.', 'error');
    page = 'explore';
  }
  if (page === 'create' && !options.keepEditing) {
    // If navigating to create fresh (not editing), reset builder when not already editing
    // but keep draft if user was in middle of creating
  }
  if (page === 'play' && !playState) { page = 'explore'; }
  if (page === 'result' && !playState) { page = 'explore'; }
  showPage(page, { updateHash: true });
}

function showPage(page, { updateHash = true } = {}) {
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('is-active', p.id === 'page-' + page));
  document.querySelectorAll('.nav__item[data-page]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.page === page);
  });

  // Close mobile sidebar
  toggleSidebar(false);

  // Update hash
  if (updateHash) {
    const desired = '#' + page;
    if (location.hash !== desired) {
      // Avoid pushing play/result generic hash when we have better ones
      history.replaceState(null, '', desired);
    }
  }

  // Render page content
  if (page === 'home') renderHome();
  if (page === 'explore') renderExplore();
  if (page === 'favorites') renderFavorites();
  if (page === 'myquizzes') renderMyQuizzes();
  if (page === 'admin') renderAdminQuizzes();
  if (page === 'create') renderBuilderMeta();

  scrollToTop();
}

function toggleSidebar(force) {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const isOpen = typeof force === 'boolean' ? force : !sidebar.classList.contains('is-open');
  sidebar.classList.toggle('is-open', isOpen);
  overlay.classList.toggle('is-open', isOpen);
}

function goHome() { navigate('home'); }
/* ===========================================
   NORMALIZATION
   =========================================== */
const VISIBILITY_LABELS = {
  public: 'Mọi người',
  users: 'Chỉ người dùng',
  private: 'Chỉ riêng tôi'
};

function normalizeQuiz(q) {
  const isFromAdmin = !!(q.isFromAdmin ?? q.isSample);
  const visibility = ['public', 'users', 'private'].includes(q.visibility) ? q.visibility : 'public';
  const quiz = {
    id: typeof q.id === 'string' ? q.id : uid('quiz'),
    mine: !!q.mine,
    isFromAdmin,
    isSample: !!q.isSample,
    visibility,
    ownerId: q.ownerId || null,
    ownerName: String(q.ownerName || (isFromAdmin ? 'Admin' : 'Khách')).trim(),
    ownerRole: String(q.ownerRole || (isFromAdmin ? 'admin' : 'guest')).trim(),
    title: String(q.title ?? 'Quiz chưa đặt tên').trim() || 'Quiz chưa đặt tên',
    description: String(q.description ?? '').trim(),
    category: String(q.category ?? 'Chung').trim() || 'Chung',
    coverImage: String(q.coverImage ?? q.cover ?? '').trim(),
    createdAt: Number(q.createdAt) || Date.now(),
    updatedAt: Number(q.updatedAt) || Date.now(),
    questions: Array.isArray(q.questions) ? q.questions.map(normalizeQuestion).filter(Boolean) : []
  };
  return quiz;
}

function getExploreQuizzes() {
  return quizzes;
}

function normalizeQuestion(q) {
  if (!q || typeof q !== 'object') return null;
  const type = ['multiple-choice', 'true-false', 'short-answer'].includes(q.type) ? q.type : 'multiple-choice';
  const base = {
    id: typeof q.id === 'string' ? q.id : uid('q'),
    type,
    question: String(q.question ?? '').trim(),
    image: String(q.image ?? q.imageUrl ?? '').trim(),
    points: Math.max(0, Number(q.points) || 1)
  };

  if (type === 'multiple-choice') {
    let options = Array.isArray(q.options) ? q.options : [];
    options = options.map((o, i) => {
      if (typeof o === 'string') return { id: uid('o'), text: o, isCorrect: false };
      return {
        id: typeof o.id === 'string' ? o.id : uid('o'),
        text: String(o.text ?? o.label ?? '').trim(),
        isCorrect: !!o.isCorrect
      };
    });
    if (options.length < 2) {
      while (options.length < 4) options.push({ id: uid('o'), text: '', isCorrect: false });
    }
    // Ensure at least one correct if all false? keep as-is but builder will warn
    base.options = options;
  }

  if (type === 'true-false') {
    let statements = Array.isArray(q.statements) ? q.statements : [];
    // Also accept "items" or "options" with boolean
    if (!statements.length && Array.isArray(q.items)) statements = q.items;
    statements = statements.map(s => {
      if (typeof s === 'string') return { id: uid('s'), text: s, isCorrect: true };
      return {
        id: typeof s.id === 'string' ? s.id : uid('s'),
        text: String(s.text ?? s.statement ?? '').trim(),
        isCorrect: typeof s.isCorrect === 'boolean' ? s.isCorrect : !!s.answer
      };
    });
    if (statements.length === 0) {
      statements = [{ id: uid('s'), text: '', isCorrect: true }];
    }
    base.statements = statements;
  }

  if (type === 'short-answer') {
    base.answerType = q.answerType === 'number' ? 'number' : 'text';
    let accepted = q.acceptedAnswers ?? q.answers ?? q.answer ?? [];
    if (typeof accepted === 'string' || typeof accepted === 'number') accepted = [String(accepted)];
    if (!Array.isArray(accepted)) accepted = [];
    accepted = accepted.map(a => String(a ?? '').trim()).filter(a => a !== '');
    base.acceptedAnswers = accepted;
    base.caseSensitive = !!q.caseSensitive;
  }

  return base;
}

function getQuestionCount(quiz) {
  return Array.isArray(quiz.questions) ? quiz.questions.length : 0;
}

function getTotalPoints(quiz) {
  return (quiz.questions || []).reduce((sum, q) => sum + (Number(q.points) || 0), 0);
}

function getCategories() {
  const map = new Map();
  getExploreQuizzes().forEach(q => {
    const cat = (q.category || 'Chung').trim();
    if (!cat) return;
    const key = cat.toLowerCase();
    if (!map.has(key)) map.set(key, cat);
  });
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'vi'));
}

function getCoverFallback(category, title) {
  const icons = {
    'toán': 'math', 'toán học': 'math', 'khoa học': 'science', 'lịch sử': 'history',
    'địa lý': 'globe', 'ngôn ngữ': 'language', 'công nghệ': 'tech', 'giải trí': 'media',
    'kiến thức chung': 'lightbulb', 'âm nhạc': 'music', 'thể thao': 'sports', 'nghệ thuật': 'art'
  };
  const key = (category || '').toLowerCase().trim();
  return iconSvg(icons[key] || 'book');
}
/* ===========================================
   RENDERING
   =========================================== */
function renderAll() {
  renderStats();
  renderFavBadge();
  renderAdminBadge();
  renderHome();
  renderCategoryOptions();
  renderExplore();
  renderFavorites();
  renderMyQuizzes();
  renderAdminQuizzes();
}

function renderStats() {
  const exploreList = getExploreQuizzes();
  const totalQuizzes = exploreList.length;
  const totalQuestions = exploreList.reduce((sum, q) => sum + getQuestionCount(q), 0);
  const elQ = document.getElementById('statQuizzes');
  const elQs = document.getElementById('statQuestions');
  if (elQ) elQ.textContent = totalQuizzes;
  if (elQs) elQs.textContent = totalQuestions;
}

function renderFavBadge() {
  const badge = document.getElementById('favCountBadge');
  if (badge) badge.textContent = favorites.length;
}

function renderAdminBadge() {
  const badge = document.getElementById('adminCountBadge');
  if (badge) badge.textContent = quizzes.length;
}

function quizCardHTML(quiz, options = {}) {
  const { showActions = false, showSource = false } = options;
  const count = getQuestionCount(quiz);
  const isFav = favorites.includes(quiz.id);
  const cover = quiz.coverImage && isLikelyImageSrc(quiz.coverImage) ? quiz.coverImage : '';
  const safeTitle = escapeHtml(quiz.title);
  const safeDesc = escapeHtml(quiz.description || 'Chưa có mô tả.');
  const safeCat = escapeHtml(quiz.category || 'Chung');
  const icon = getCoverFallback(quiz.category, quiz.title);
  const authorName = quiz.ownerName || (quiz.isFromAdmin ? 'Admin' : 'Khách');
  const dateLabel = showSource
    ? `Tạo bởi: ${authorName}`
    : (quiz.mine
      ? (quiz.updatedAt ? `Cập nhật ${formatDate(quiz.updatedAt)}` : 'Quiz của bạn')
      : (quiz.updatedAt ? `${authorName} · ${formatDate(quiz.updatedAt)}` : authorName));
  const canDelete = isAdmin() || (quiz.mine && !!currentUser);
  const canEdit = isAdmin() || quiz.mine;
  const sourceBadge = showSource
    ? `<span class="quiz-card__source ${quiz.isFromAdmin ? 'quiz-card__source--admin' : 'quiz-card__source--user'}">${quiz.isFromAdmin ? 'Admin' : escapeHtml(authorName)}</span>`
    : ((isAdmin() || quiz.visibility !== 'public')
      ? `<span class="quiz-card__vis quiz-card__vis--${quiz.visibility}">${escapeHtml(VISIBILITY_LABELS[quiz.visibility] || 'Mọi người')}</span>`
      : '');
  const visControl = showSource && isAdmin()
    ? `<div class="quiz-vis-bar" onclick="event.stopPropagation()">
         <span class="quiz-vis-bar__label">Truy cập:</span>
         <select class="select quiz-vis-select" aria-label="Quyền truy cập" onchange="changeQuizVisibility('${quiz.id}', this.value)">
           <option value="public" ${quiz.visibility === 'public' ? 'selected' : ''}>Mọi người</option>
           <option value="users" ${quiz.visibility === 'users' ? 'selected' : ''}>Chỉ người dùng</option>
           <option value="private" ${quiz.visibility === 'private' ? 'selected' : ''}>Chỉ riêng tôi</option>
         </select>
       </div>`
    : '';

  const coverInner = cover
    ? `<img src="${escapeHtml(cover)}" alt="${safeTitle}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
       <div class="quiz-card__cover-pattern" style="display:none">
         <span class="deco-bubble" style="width:120px;height:120px;top:-20px;left:-10px"></span>
         <span class="deco-bubble" style="width:80px;height:80px;right:20px;bottom:10px"></span>
         <div class="quiz-card__cover-icon">${icon}</div>
       </div>`
    : `<div class="quiz-card__cover-pattern">
         <span class="deco-bubble" style="width:120px;height:120px;top:-20px;left:-10px"></span>
         <span class="deco-bubble" style="width:80px;height:80px;right:20px;bottom:10px"></span>
         <div class="quiz-card__cover-icon">${icon}</div>
       </div>`;

  const actions = showActions ? `
    <div class="quiz-card__actions">
      ${canEdit ? `<button class="icon-btn" title="Chỉnh sửa" aria-label="Chỉnh sửa" onclick="event.stopPropagation(); editQuiz('${quiz.id}')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
      </button>` : ''}
      <button class="icon-btn" title="Xuất JSON" aria-label="Xuất JSON" onclick="event.stopPropagation(); exportQuiz('${quiz.id}')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/></svg>
      </button>
      ${canDelete ? `<button class="icon-btn icon-btn--danger" title="Xóa" aria-label="Xóa" onclick="event.stopPropagation(); deleteQuiz('${quiz.id}')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
      </button>` : ''}
    </div>` : (isAdmin() ? `
    <div class="quiz-card__actions">
      <button class="icon-btn" title="Chỉnh sửa" aria-label="Chỉnh sửa" onclick="event.stopPropagation(); editQuiz('${quiz.id}')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
      </button>
      <button class="icon-btn icon-btn--danger" title="Xóa" aria-label="Xóa" onclick="event.stopPropagation(); deleteQuiz('${quiz.id}')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
      </button>
      <span class="quiz-card__play">Chơi ngay
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      </span>
    </div>` : `
    <span class="quiz-card__play">Chơi ngay
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
    </span>`);

  return `
    <article class="quiz-card" onclick="startPlay('${quiz.id}')" role="button" tabindex="0">
      <div class="quiz-card__cover">
        ${coverInner}
        ${canFavorite() ? `<button class="quiz-card__fav ${isFav ? 'is-active' : ''}" aria-label="${isFav ? 'Bỏ yêu thích' : 'Yêu thích'}" aria-pressed="${isFav ? 'true' : 'false'}" onclick="event.stopPropagation(); toggleFavorite('${quiz.id}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 8.6a4.5 4.5 0 0 0-7.8-3L12 6.6l-1-1a4.5 4.5 0 0 0-7.8 3c0 1.4.6 2.7 1.6 3.6L12 19l7.2-6.8c1-.9 1.6-2.2 1.6-3.6Z"/></svg>
        </button>` : ''}
      </div>
      <div class="quiz-card__body">
        <div class="quiz-card__meta">
          <span class="quiz-card__category">${safeCat}</span>
          <span class="quiz-card__count">${count} câu hỏi</span>
          ${sourceBadge}
        </div>
        <h3 class="quiz-card__title">${safeTitle}</h3>
        <p class="quiz-card__desc">${safeDesc}</p>
        ${visControl}
        <div class="quiz-card__foot">
          <span class="quiz-card__author">${escapeHtml(dateLabel)}</span>
          ${actions}
        </div>
      </div>
    </article>`;
}

function renderHome() {
  const grid = document.getElementById('homeQuizGrid');
  if (!grid) return;
  const featured = [...getExploreQuizzes()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 3);
  grid.innerHTML = featured.map(q => quizCardHTML(q)).join('');
}

function renderCategoryOptions() {
  const select = document.getElementById('exploreCategory');
  const pillsWrap = document.getElementById('categoryPills');
  const categories = getCategories();
  if (select) {
    const current = select.value || 'all';
    select.innerHTML = '<option value="all">Tất cả danh mục</option>' +
      categories.map(c => `<option value="${escapeHtml(c.toLowerCase())}">${escapeHtml(c)}</option>`).join('');
    // restore selection if possible
    if ([...select.options].some(o => o.value === current)) select.value = current;
  }
  if (pillsWrap) {
    const active = activeCategory || 'all';
    pillsWrap.innerHTML = `
      <button class="cat-pill ${active === 'all' ? 'is-active' : ''}" onclick="setCategoryFilter('all')">Tất cả</button>
      ${categories.map(c => {
        const key = c.toLowerCase();
        return `<button class="cat-pill ${active === key ? 'is-active' : ''}" onclick="setCategoryFilter('${escapeHtml(key).replace(/'/g, "\\'")}')">${escapeHtml(c)}</button>`;
      }).join('')}
    `;
  }
}

function setCategoryFilter(cat) {
  activeCategory = cat;
  const select = document.getElementById('exploreCategory');
  if (select) select.value = cat;
  renderCategoryOptions();
  renderExplore();
}

function renderExplore() {
  const grid = document.getElementById('exploreGrid');
  const empty = document.getElementById('exploreEmpty');
  if (!grid) return;
  renderCategoryOptions();

  const q = (document.getElementById('exploreSearch')?.value || '').trim().toLowerCase();
  const cat = (document.getElementById('exploreCategory')?.value || 'all').toLowerCase();
  const sort = document.getElementById('exploreSort')?.value || 'newest';
  activeCategory = cat;

  let list = getExploreQuizzes().filter(item => {
    const matchQ = !q || item.title.toLowerCase().includes(q) || (item.description || '').toLowerCase().includes(q) || (item.category || '').toLowerCase().includes(q);
    const matchCat = cat === 'all' || (item.category || '').toLowerCase() === cat;
    return matchQ && matchCat;
  });

  list.sort((a, b) => {
    if (sort === 'oldest') return (a.createdAt || 0) - (b.createdAt || 0);
    if (sort === 'most') return getQuestionCount(b) - getQuestionCount(a);
    if (sort === 'az') return a.title.localeCompare(b.title, 'vi');
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  });

  grid.innerHTML = list.map(quiz => quizCardHTML(quiz)).join('');
  if (empty) empty.style.display = list.length === 0 ? 'block' : 'none';
  // update pill active states
  document.querySelectorAll('.cat-pill').forEach(pill => {
    const text = pill.textContent.trim().toLowerCase();
    const isAll = text === 'tất cả';
    pill.classList.toggle('is-active', (isAll && cat === 'all') || (!isAll && text === cat));
  });
}

function renderFavorites() {
  const grid = document.getElementById('favoritesGrid');
  const empty = document.getElementById('favoritesEmpty');
  if (!grid) return;
  const list = quizzes.filter(q => favorites.includes(q.id));
  grid.innerHTML = list.map(q => quizCardHTML(q)).join('');
  if (empty) empty.style.display = list.length === 0 ? 'block' : 'none';
}

function renderMyQuizzes() {
  const grid = document.getElementById('myQuizzesGrid');
  const empty = document.getElementById('myQuizzesEmpty');
  if (!grid) return;
  const list = quizzes.filter(q => q.mine).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  grid.innerHTML = list.map(q => quizCardHTML(q, { showActions: true })).join('');
  if (empty) empty.style.display = list.length === 0 ? 'block' : 'none';
}

function setAdminFilter(filter) {
  adminFilter = filter || 'all';
  renderAdminQuizzes();
}

function renderAdminQuizzes() {
  const grid = document.getElementById('adminGrid');
  const empty = document.getElementById('adminEmpty');
  if (!grid) return;
  if (!isAdmin()) {
    grid.innerHTML = '';
    if (empty) empty.style.display = 'none';
    return;
  }

  document.querySelectorAll('#adminFilterPills .cat-pill').forEach(pill => {
    pill.classList.toggle('is-active', pill.dataset.filter === adminFilter);
  });

  const q = (document.getElementById('adminSearch')?.value || '').trim().toLowerCase();
  let list = quizzes.filter(item => {
    if (adminFilter === 'admin' && !item.isFromAdmin) return false;
    if (adminFilter === 'user' && item.isFromAdmin) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q) ||
      (item.category || '').toLowerCase().includes(q) ||
      (item.ownerName || '').toLowerCase().includes(q)
    );
  });

  list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  grid.innerHTML = list.map(quiz => quizCardHTML(quiz, { showActions: true, showSource: true })).join('');
  if (empty) empty.style.display = list.length === 0 ? 'block' : 'none';
}
/* ===========================================
   FAVORITES
   =========================================== */
async function toggleFavorite(id) {
  if (!canFavorite()) {
    toast('Hãy đăng nhập để dùng mục yêu thích.', 'info');
    openAuthModal();
    return;
  }
  try {
    const data = await api('/favorites', { method: 'POST', body: { quizId: id } });
    favorites = data.favorites || [];
    renderFavBadge();
    renderHome();
    renderExplore();
    renderFavorites();
    renderMyQuizzes();
    renderAdminQuizzes();
  } catch (e) {}
}


/* ===========================================
   QUIZ ACTIONS
   =========================================== */
async function deleteQuiz(id) {
  const quiz = quizzes.find(q => q.id === id);
  if (!quiz) return;
  if (!(isAdmin() || (quiz.mine && currentUser))) {
    toast('Bạn không có quyền xóa quiz này.', 'error');
    return;
  }
  const ok = await showConfirm({
    title: 'Xóa quiz này?',
    message: `Quiz "${quiz.title}" sẽ bị xóa khỏi cơ sở dữ liệu. Hành động này không thể hoàn tác.`,
    okText: 'Xóa quiz',
    cancelText: 'Hủy',
    icon: 'trash',
    danger: true
  });
  if (!ok) return;
  try {
    await api('/quizzes/' + encodeURIComponent(id), { method: 'DELETE' });
  } catch (e) { return; }
  quizzes = quizzes.filter(q => q.id !== id);
  favorites = favorites.filter(fid => fid !== id);
  renderAll();
  toast('Đã xóa quiz.', 'success');
}

function editQuiz(id, options = {}) {
  const quiz = quizzes.find(q => q.id === id);
  if (!quiz) { toast('Không tìm thấy quiz.', 'error'); return; }
  if (!(isAdmin() || quiz.mine)) {
    toast('Bạn không có quyền sửa quiz này.', 'error');
    return;
  }
  builderEditingId = id;
  document.getElementById('createPageTitle').textContent = 'Chỉnh sửa Quiz';
  document.getElementById('cancelEditBtn').style.display = 'inline-flex';
  document.getElementById('quizTitle').value = quiz.title || '';
  document.getElementById('quizCategory').value = quiz.category || '';
  document.getElementById('quizCover').value = quiz.coverImage || '';
  document.getElementById('quizDescription').value = quiz.description || '';
  const visEl = document.getElementById('quizVisibility');
  if (visEl) visEl.value = quiz.visibility || 'public';
  builderQuestions = deepClone(quiz.questions || []).map(normalizeQuestion).filter(Boolean);
  renderBuilderQuestions();
  if (!options.silent) {
    history.replaceState(null, '', '#edit:' + id);
  }
  showPage('create', { updateHash: false });
}

function cancelEdit() {
  resetBuilder();
  showPage('create');
  toast('Đã hủy chỉnh sửa.', 'info');
}

function resetBuilder() {
  builderEditingId = null;
  builderQuestions = [];
  document.getElementById('createPageTitle').textContent = 'Tạo Quiz mới';
  document.getElementById('cancelEditBtn').style.display = 'none';
  document.getElementById('quizTitle').value = '';
  document.getElementById('quizCategory').value = '';
  document.getElementById('quizCover').value = '';
  document.getElementById('quizDescription').value = '';
  const visEl = document.getElementById('quizVisibility');
  if (visEl) visEl.value = 'public';
  renderBuilderQuestions();
}

async function changeQuizVisibility(id, visibility) {
  if (!isAdmin()) {
    toast('Chỉ quản trị viên mới có quyền đổi quyền truy cập.', 'error');
    return;
  }
  try {
    const data = await api('/quizzes/' + encodeURIComponent(id) + '/visibility', {
      method: 'POST',
      body: { visibility }
    });
    const updated = normalizeQuiz(data.quiz);
    const idx = quizzes.findIndex(q => q.id === id);
    if (idx >= 0) quizzes[idx] = updated;
    renderAll();
    toast(`Đã đổi quyền truy cập sang "${VISIBILITY_LABELS[updated.visibility] || updated.visibility}".`, 'success');
  } catch (e) {
    renderAll();
  }
}

async function duplicateQuiz(id) {
  const quiz = quizzes.find(q => q.id === id);
  if (!quiz) return;
  const copy = deepClone(quiz);
  copy.id = uid('quiz');
  copy.title = copy.title + ' (Bản sao)';
  copy.createdAt = Date.now();
  copy.updatedAt = Date.now();
  copy.questions = (copy.questions || []).map(q => {
    const nq = normalizeQuestion(q);
    nq.id = uid('q');
    if (nq.options) nq.options = nq.options.map(o => ({ ...o, id: uid('o') }));
    if (nq.statements) nq.statements = nq.statements.map(x => ({ ...x, id: uid('s') }));
    return nq;
  });
  delete copy.mine;
  delete copy.isFromAdmin;
  delete copy.isSample;
  delete copy.ownerId;
  delete copy.ownerName;
  delete copy.ownerRole;
  try {
    const data = await api('/quizzes', { method: 'POST', body: copy });
    const saved = normalizeQuiz(data.quiz);
    if (!currentUser) {
      saved.mine = true;
      saved.isFromAdmin = false;
    }
    quizzes.unshift(saved);
    renderAll();
    toast('Đã tạo bản sao quiz.', 'success');
  } catch (e) {}
}


/* ===========================================
   BUILDER
   =========================================== */
function newQuestion(type = 'multiple-choice') {
  const base = {
    id: uid('q'),
    type,
    question: '',
    image: '',
    points: 1
  };
  if (type === 'multiple-choice') {
    base.options = [
      { id: uid('o'), text: '', isCorrect: true },
      { id: uid('o'), text: '', isCorrect: false },
      { id: uid('o'), text: '', isCorrect: false },
      { id: uid('o'), text: '', isCorrect: false }
    ];
  } else if (type === 'true-false') {
    base.statements = [
      { id: uid('s'), text: '', isCorrect: true },
      { id: uid('s'), text: '', isCorrect: false }
    ];
  } else if (type === 'short-answer') {
    base.answerType = 'text';
    base.acceptedAnswers = [''];
    base.caseSensitive = false;
  }
  return base;
}

function addQuestion(type = 'multiple-choice') {
  builderQuestions.push(newQuestion(type));
  renderBuilderQuestions();
  // scroll to the new question
  setTimeout(() => {
    const cards = document.querySelectorAll('.question-card');
    const last = cards[cards.length - 1];
    if (last) last.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 50);
}

function removeQuestion(index) {
  builderQuestions.splice(index, 1);
  renderBuilderQuestions();
}

function moveQuestion(index, dir) {
  const newIndex = index + dir;
  if (newIndex < 0 || newIndex >= builderQuestions.length) return;
  const [item] = builderQuestions.splice(index, 1);
  builderQuestions.splice(newIndex, 0, item);
  renderBuilderQuestions();
}

function changeQuestionType(index, newType) {
  const q = builderQuestions[index];
  if (!q || q.type === newType) return;
  const fresh = newQuestion(newType);
  // preserve common fields
  fresh.id = q.id;
  fresh.question = q.question;
  fresh.image = q.image;
  fresh.points = q.points;
  builderQuestions[index] = fresh;
  renderBuilderQuestions();
}

function updateQuestionField(index, field, value) {
  const q = builderQuestions[index];
  if (!q) return;
  q[field] = value;
  if (field === 'points') {
    q.points = Math.max(0, Number(value) || 0);
    renderBuilderSummary();
  }
}

function addOption(qIndex) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'multiple-choice') return;
  q.options.push({ id: uid('o'), text: '', isCorrect: false });
  renderBuilderQuestions();
}

function removeOption(qIndex, optIndex) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'multiple-choice') return;
  if (q.options.length <= 2) return;
  q.options.splice(optIndex, 1);
  renderBuilderQuestions();
}

function updateOption(qIndex, optIndex, field, value) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'multiple-choice') return;
  const opt = q.options[optIndex];
  if (!opt) return;
  opt[field] = value;
}

function addStatement(qIndex) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'true-false') return;
  q.statements.push({ id: uid('s'), text: '', isCorrect: true });
  renderBuilderQuestions();
}

function removeStatement(qIndex, sIndex) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'true-false') return;
  if (q.statements.length <= 1) return;
  q.statements.splice(sIndex, 1);
  renderBuilderQuestions();
}

function updateStatement(qIndex, sIndex, field, value) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'true-false') return;
  const st = q.statements[sIndex];
  if (!st) return;
  st[field] = value;
}

function setStatementAnswer(qIndex, sIndex, val) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'true-false') return;
  const st = q.statements[sIndex];
  if (!st) return;
  st.isCorrect = !!val;
  renderBuilderQuestions();
}

function addAcceptedAnswer(qIndex) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'short-answer') return;
  q.acceptedAnswers.push('');
  renderBuilderQuestions();
}

function removeAcceptedAnswer(qIndex, aIndex) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'short-answer') return;
  if (q.acceptedAnswers.length <= 1) return;
  q.acceptedAnswers.splice(aIndex, 1);
  renderBuilderQuestions();
}

function updateAcceptedAnswer(qIndex, aIndex, value) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'short-answer') return;
  q.acceptedAnswers[aIndex] = value;
}

function setAnswerType(qIndex, type) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'short-answer') return;
  q.answerType = type === 'number' ? 'number' : 'text';
  renderBuilderQuestions();
}

function toggleCaseSensitive(qIndex, checked) {
  const q = builderQuestions[qIndex];
  if (!q || q.type !== 'short-answer') return;
  q.caseSensitive = !!checked;
}

function handleImageUpload(qIndex, input) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    toast('Vui lòng chọn tệp hình ảnh.', 'error');
    return;
  }
  // Limit size to ~1.5MB to keep localStorage reasonable
  if (file.size > 1.5 * 1024 * 1024) {
    toast('Ảnh quá lớn (tối đa 1.5MB). Hãy dùng ảnh nhỏ hơn hoặc dán link.', 'error');
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const q = builderQuestions[qIndex];
    if (!q) return;
    q.image = String(reader.result || '');
    renderBuilderQuestions();
    toast('Đã thêm ảnh cho câu hỏi.', 'success');
  };
  reader.onerror = () => toast('Không đọc được file ảnh.', 'error');
  reader.readAsDataURL(file);
}

function clearQuestionImage(qIndex) {
  const q = builderQuestions[qIndex];
  if (!q) return;
  q.image = '';
  renderBuilderQuestions();
}
function renderBuilderMeta() {
  renderBuilderSummary();
}

function renderBuilderSummary() {
  const total = builderQuestions.length;
  const mc = builderQuestions.filter(q => q.type === 'multiple-choice').length;
  const tf = builderQuestions.filter(q => q.type === 'true-false').length;
  const sa = builderQuestions.filter(q => q.type === 'short-answer').length;
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set('questionCountPill', total + ' câu hỏi');
  set('summaryCount', total);
  set('summaryMC', mc);
  set('summaryTF', tf);
  set('summarySA', sa);
}

function renderBuilderQuestions() {
  const list = document.getElementById('questionsList');
  if (!list) return;

  if (builderQuestions.length === 0) {
    list.innerHTML = `
      <div class="empty" style="margin-top:0;">
        <div class="empty__icon">${iconSvg('puzzle')}</div>
        <h3 class="empty__title">Chưa có câu hỏi nào</h3>
        <p class="empty__text">Bấm một trong các nút bên dưới để thêm câu hỏi đầu tiên.</p>
      </div>`;
    renderBuilderSummary();
    return;
  }

  list.innerHTML = builderQuestions.map((q, index) => questionCardHTML(q, index)).join('');
  renderBuilderSummary();
}

function questionCardHTML(q, index) {
  const typeOptions = `
    <select class="question-card__type" onchange="changeQuestionType(${index}, this.value)">
      <option value="multiple-choice" ${q.type === 'multiple-choice' ? 'selected' : ''}>Trắc nghiệm</option>
      <option value="true-false" ${q.type === 'true-false' ? 'selected' : ''}>Đúng / Sai</option>
      <option value="short-answer" ${q.type === 'short-answer' ? 'selected' : ''}>Trả lời ngắn</option>
    </select>`;

  const imagePreview = q.image && isLikelyImageSrc(q.image)
    ? `<div class="play-q-image" style="margin-top:10px; max-width:360px;">
         <img src="${escapeHtml(q.image)}" alt="Ảnh câu hỏi" onerror="this.parentElement.style.display='none'">
       </div>
       <button type="button" class="btn-add-opt" style="margin-top:8px; border-color:var(--danger-border); color:var(--danger);" onclick="clearQuestionImage(${index})">Gỡ ảnh</button>`
    : '';

  const commonFields = `
    <div class="q-grid">
      <label class="field field--full">
        <span class="field__label">Nội dung câu hỏi <span class="req">*</span></span>
        <textarea class="input input--textarea" rows="2" placeholder="Nhập nội dung câu hỏi..." oninput="updateQuestionField(${index}, 'question', this.value)">${escapeHtml(q.question)}</textarea>
      </label>
      <label class="field">
        <span class="field__label">Ảnh minh họa (URL hoặc data:image...)</span>
        <input type="text" class="input" placeholder="https://... hoặc dán data:image/..." value="${escapeHtml(q.image || '')}" oninput="updateQuestionField(${index}, 'image', this.value)">
        <span class="field__hint">Có thể dán link ảnh hoặc chuỗi base64 (data:image/...).</span>
      </label>
      <div class="field">
        <span class="field__label">Tải ảnh từ máy</span>
        <input type="file" accept="image/*" class="input" style="padding:9px 12px;" onchange="handleImageUpload(${index}, this)">
        <span class="field__hint">Ảnh sẽ được nhúng vào quiz (tối đa 1.5MB).</span>
      </div>
      ${q.image ? `<div class="field field--full"><span class="field__label">Xem trước ảnh</span>${imagePreview}</div>` : ''}
    </div>`;

  let typeBody = '';
  if (q.type === 'multiple-choice') typeBody = multipleChoiceEditorHTML(q, index);
  if (q.type === 'true-false') typeBody = trueFalseEditorHTML(q, index);
  if (q.type === 'short-answer') typeBody = shortAnswerEditorHTML(q, index);

  return `
    <article class="question-card">
      <div class="question-card__head">
        <div class="question-card__head-left">
          <span class="question-card__num">${index + 1}</span>
          ${typeOptions}
        </div>
        <div class="question-card__head-actions">
          <button type="button" class="q-action-btn" title="Di chuyển lên" aria-label="Di chuyển lên" onclick="moveQuestion(${index}, -1)" ${index === 0 ? 'disabled' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>
          </button>
          <button type="button" class="q-action-btn" title="Di chuyển xuống" aria-label="Di chuyển xuống" onclick="moveQuestion(${index}, 1)" ${index === builderQuestions.length - 1 ? 'disabled' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <button type="button" class="q-action-btn q-action-btn--danger" title="Xóa câu hỏi" aria-label="Xóa câu hỏi" onclick="removeQuestion(${index})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
      <div class="question-card__body">
        ${commonFields}
        ${typeBody}
      </div>
      <div class="question-card__foot">
        <label class="points-field">
          <span>Điểm:</span>
          <input type="number" class="input input--sm" min="0" step="1" value="${escapeHtml(String(q.points ?? 1))}" oninput="updateQuestionField(${index}, 'points', this.value)">
        </label>
        <span style="font-size:12px;color:var(--ink-soft);">ID: ${escapeHtml(q.id)}</span>
      </div>
    </article>`;
}

function multipleChoiceEditorHTML(q, index) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const options = q.options || [];
  const optionRows = options.map((opt, oi) => `
    <div class="option-row">
      <input class="option-row__check" type="checkbox" ${opt.isCorrect ? 'checked' : ''} title="Đáp án đúng" onchange="updateOption(${index}, ${oi}, 'isCorrect', this.checked)">
      <span class="option-row__marker">${letters[oi] || (oi + 1)}</span>
      <input type="text" class="input input--sm option-row__input" placeholder="Nội dung phương án ${letters[oi] || (oi + 1)}" value="${escapeHtml(opt.text || '')}" oninput="updateOption(${index}, ${oi}, 'text', this.value)">
      <button type="button" class="option-row__remove" title="Xóa phương án" aria-label="Xóa phương án" onclick="removeOption(${index}, ${oi})" ${options.length <= 2 ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>`).join('');

  return `
    <div class="field field--full">
      <span class="field__label">Các phương án (tích vào ô để đánh dấu đáp án đúng)</span>
      <div class="options-editor">
        ${optionRows}
        <div class="options-editor__foot">
          <button type="button" class="btn-add-opt" onclick="addOption(${index})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            Thêm phương án
          </button>
          <span class="options-editor__hint">Cần ít nhất 2 phương án. Có thể chọn nhiều đáp án đúng.</span>
        </div>
      </div>
    </div>`;
}
function trueFalseEditorHTML(q, index) {
  const statements = q.statements || [];
  const rows = statements.map((st, si) => `
    <div class="tf-row">
      <input type="text" class="input input--sm tf-row__input" placeholder="Nhận định ${si + 1}..." value="${escapeHtml(st.text || '')}" oninput="updateStatement(${index}, ${si}, 'text', this.value)">
      <div class="tf-toggle" aria-label="Đáp án đúng">
        <button type="button" class="tf-toggle__btn is-true ${st.isCorrect ? 'is-active' : ''}" onclick="setStatementAnswer(${index}, ${si}, true)">Đúng</button>
        <button type="button" class="tf-toggle__btn is-false ${!st.isCorrect ? 'is-active' : ''}" onclick="setStatementAnswer(${index}, ${si}, false)">Sai</button>
      </div>
      <button type="button" class="option-row__remove" title="Xóa ý" aria-label="Xóa ý" onclick="removeStatement(${index}, ${si})" ${statements.length <= 1 ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>`).join('');

  return `
    <div class="field field--full">
      <span class="field__label">Các nhận định (mỗi ý chọn Đúng hoặc Sai)</span>
      <div class="options-editor">
        ${rows}
        <div class="options-editor__foot">
          <button type="button" class="btn-add-opt" onclick="addStatement(${index})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            Thêm nhận định
          </button>
          <span class="options-editor__hint">Mỗi nhận định có đáp án Đúng hoặc Sai.</span>
        </div>
      </div>
    </div>`;
}

function shortAnswerEditorHTML(q, index) {
  const answers = (q.acceptedAnswers && q.acceptedAnswers.length) ? q.acceptedAnswers : [''];
  const answerRows = answers.map((ans, ai) => `
    <div class="answer-row">
      <input type="${q.answerType === 'number' ? 'number' : 'text'}" class="input input--sm" placeholder="${q.answerType === 'number' ? 'Ví dụ: 120' : 'Ví dụ: Hà Nội'}" value="${escapeHtml(ans || '')}" oninput="updateAcceptedAnswer(${index}, ${ai}, this.value)">
      <button type="button" class="option-row__remove" title="Xóa đáp án" aria-label="Xóa đáp án" onclick="removeAcceptedAnswer(${index}, ${ai})" ${answers.length <= 1 ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>`).join('');

  return `
    <div class="field field--full">
      <div class="sa-config">
        <label class="field">
          <span class="field__label">Kiểu đáp án</span>
          <select class="select" style="width:100%;" onchange="setAnswerType(${index}, this.value)">
            <option value="text" ${q.answerType !== 'number' ? 'selected' : ''}>Nhập chữ</option>
            <option value="number" ${q.answerType === 'number' ? 'selected' : ''}>Nhập số</option>
          </select>
        </label>
        <label class="field" style="display:flex; align-items:flex-end; padding-bottom:10px;">
          <span style="display:inline-flex; align-items:center; gap:10px; font-size:14px; color:var(--ink-2); cursor:pointer;">
            <input type="checkbox" ${q.caseSensitive ? 'checked' : ''} onchange="toggleCaseSensitive(${index}, this.checked)" style="width:18px;height:18px;accent-color:var(--primary);">
            Phân biệt hoa/thường
          </span>
        </label>
      </div>
    </div>
    <div class="field field--full">
      <span class="field__label">Đáp án chấp nhận (có thể nhập nhiều đáp án đúng)</span>
      <div class="accepted-answers">
        ${answerRows}
        <div>
          <button type="button" class="btn-add-opt" onclick="addAcceptedAnswer(${index})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            Thêm đáp án
          </button>
        </div>
      </div>
      <span class="field__hint">${q.answerType === 'number' ? 'Người chơi sẽ nhập số. Hệ thống so sánh theo giá trị số.' : 'Người chơi sẽ nhập chữ. Bạn có thể thêm nhiều cách viết đúng.'}</span>
    </div>`;
}
/* ===========================================
   SAVE / VALIDATE
   =========================================== */
function collectBuilderData() {
  const title = document.getElementById('quizTitle').value.trim();
  const category = document.getElementById('quizCategory').value.trim() || 'Chung';
  const coverImage = document.getElementById('quizCover').value.trim();
  const description = document.getElementById('quizDescription').value.trim();
  const visibility = isAdmin() ? (document.getElementById('quizVisibility')?.value || 'public') : 'public';

  // Sync any live inputs that might not have fired oninput in some cases? We rely on oninput.
  const questions = builderQuestions.map(q => normalizeQuestion(deepClone(q))).filter(Boolean);

  return { title, category, coverImage, description, visibility, questions };
}

function validateQuiz(data) {
  const errors = [];
  if (!data.title) errors.push('Vui lòng nhập tên quiz.');
  if (!data.questions.length) errors.push('Quiz cần có ít nhất 1 câu hỏi.');

  data.questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.question) errors.push(`Câu ${n}: chưa có nội dung câu hỏi.`);
    if (q.type === 'multiple-choice') {
      const validOpts = (q.options || []).filter(o => o.text.trim() !== '');
      if (validOpts.length < 2) errors.push(`Câu ${n}: cần ít nhất 2 phương án có nội dung.`);
      if (!validOpts.some(o => o.isCorrect)) errors.push(`Câu ${n}: cần chọn ít nhất 1 đáp án đúng.`);
    }
    if (q.type === 'true-false') {
      const validSt = (q.statements || []).filter(s => s.text.trim() !== '');
      if (validSt.length < 1) errors.push(`Câu ${n}: cần ít nhất 1 nhận định.`);
    }
    if (q.type === 'short-answer') {
      const validAns = (q.acceptedAnswers || []).map(a => String(a).trim()).filter(a => a !== '');
      if (validAns.length < 1) errors.push(`Câu ${n}: cần ít nhất 1 đáp án chấp nhận.`);
      if (q.answerType === 'number') {
        const bad = validAns.find(a => !Number.isFinite(Number(a)));
        if (bad !== undefined) errors.push(`Câu ${n}: đáp án số không hợp lệ ("${bad}").`);
      }
    }
  });
  return errors;
}

function cleanQuizForSave(data) {
  // remove empty options/statements/answers but keep structure valid
  const questions = data.questions.map(q => {
    const out = { ...q };
    if (out.type === 'multiple-choice') {
      out.options = (out.options || []).filter(o => o.text.trim() !== '').map(o => ({ ...o, text: o.text.trim() }));
      // If somehow empty after trim, keep originals trimmed
      if (out.options.length < 2) {
        out.options = (q.options || []).map(o => ({ ...o, text: o.text.trim() }));
      }
    }
    if (out.type === 'true-false') {
      out.statements = (out.statements || []).filter(s => s.text.trim() !== '').map(s => ({ ...s, text: s.text.trim() }));
      if (out.statements.length < 1) out.statements = (q.statements || []).map(s => ({ ...s, text: s.text.trim() }));
    }
    if (out.type === 'short-answer') {
      out.acceptedAnswers = (out.acceptedAnswers || []).map(a => String(a).trim()).filter(a => a !== '');
    }
    out.question = (out.question || '').trim();
    out.image = (out.image || '').trim();
    return out;
  });
  return { ...data, questions };
}

async function saveQuiz() {
  const raw = collectBuilderData();
  const errors = validateQuiz(raw);
  if (errors.length) {
    toast(errors[0], 'error');
    if (errors.length > 1) {
      setTimeout(() => alert('Vui lòng kiểm tra:\n\n- ' + errors.join('\n- ')), 50);
    }
    return;
  }
  const data = cleanQuizForSave(raw);
  const now = Date.now();
  const payload = { ...data, createdAt: now, updatedAt: now };

  if (builderEditingId) {
    payload.id = builderEditingId;
    const existing = quizzes.find(q => q.id === builderEditingId);
    if (existing) payload.createdAt = existing.createdAt || now;
  }

  try {
    const result = await api('/quizzes', { method: 'POST', body: payload });
    const saved = normalizeQuiz(result.quiz);

    if (builderEditingId) {
      const idx = quizzes.findIndex(q => q.id === builderEditingId);
      if (idx >= 0) quizzes[idx] = saved;
      else quizzes.unshift(saved);
      renderAll();
      toast('Đã cập nhật quiz.', 'success');
      showPage(!saved.mine && isAdmin() ? 'admin' : 'myquizzes');
    } else if (!currentUser) {
      // Khách chỉ tạo quiz để đóng góp (hiển thị trong Kho Quiz, không có mục Quiz của tôi)
      quizzes.unshift(saved);
      resetBuilder();
      renderAll();
      toast('Cảm ơn bạn đã đóng góp quiz! Quiz đã có trong Kho Quiz.', 'success');
      showPage('explore');
    } else {
      quizzes.unshift(saved);
      renderAll();
      resetBuilder();
      toast('Đã lưu quiz thành công!', 'success');
      showPage('myquizzes');
    }
  } catch (e) {}
}

/* ===========================================
   IMPORT / EXPORT
   =========================================== */
function triggerImport() {
  const input = document.getElementById('importFileInput');
  if (input) {
    input.value = '';
    input.click();
  }
}

async function handleImportFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const text = await readFileAsText(file);
    const parsed = JSON.parse(text);
    const imported = parseImportedQuiz(parsed, file.name);
    if (!imported) {
      toast('File không đúng định dạng quiz.', 'error');
      return;
    }
    // Load into builder (do not auto-save) so user can review
    builderEditingId = null;
    document.getElementById('createPageTitle').textContent = 'Tạo Quiz mới';
    document.getElementById('cancelEditBtn').style.display = 'none';
    document.getElementById('quizTitle').value = imported.title || '';
    document.getElementById('quizCategory').value = imported.category || '';
    document.getElementById('quizCover').value = imported.coverImage || '';
    document.getElementById('quizDescription').value = imported.description || '';
    const visEl = document.getElementById('quizVisibility');
    if (visEl) visEl.value = 'public';
    builderQuestions = (imported.questions || []).map(normalizeQuestion).filter(Boolean);
    renderBuilderQuestions();
    showPage('create');
    toast(`Đã nạp quiz từ file "${file.name}". Hãy kiểm tra và bấm Lưu quiz.`, 'success');
  } catch (e) {
    console.error(e);
    toast('Không đọc được file JSON. Hãy kiểm tra lại định dạng.', 'error');
  } finally {
    event.target.value = '';
  }
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Read error'));
    reader.readAsText(file, 'utf-8');
  });
}

function parseImportedQuiz(parsed, fileName = '') {
  // Accept array of quizzes -> take first
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return null;
    // If it's an array of questions (heuristic)
    if (parsed[0] && parsed[0].question && parsed[0].type) {
      return {
        title: fileName.replace(/\.json$/i, '') || 'Quiz đã nhập',
        description: '',
        category: 'Chung',
        coverImage: '',
        questions: parsed
      };
    }
    return parseImportedQuiz(parsed[0], fileName);
  }
  if (!parsed || typeof parsed !== 'object') return null;

  // Wrapper format { quiz: {...} } or { data: {...} }
  if (parsed.quiz && typeof parsed.quiz === 'object') return parseImportedQuiz(parsed.quiz, fileName);
  if (parsed.data && typeof parsed.data === 'object' && !parsed.questions) return parseImportedQuiz(parsed.data, fileName);

  // Direct quiz object
  if (Array.isArray(parsed.questions)) {
    return {
      title: String(parsed.title || parsed.name || fileName.replace(/\.json$/i, '') || 'Quiz đã nhập').trim(),
      description: String(parsed.description || '').trim(),
      category: String(parsed.category || 'Chung').trim(),
      coverImage: String(parsed.coverImage || parsed.cover || '').trim(),
      questions: parsed.questions
    };
  }

  // Maybe the object itself is a single question? no.
  return null;
}

function exportQuiz(id) {
  const quiz = quizzes.find(q => q.id === id);
  if (!quiz) { toast('Không tìm thấy quiz.', 'error'); return; }
  downloadQuizJSON(quiz);
}

function exportCurrentQuiz() {
  const data = collectBuilderData();
  if (!data.title && !data.questions.length) {
    toast('Chưa có nội dung để xuất.', 'error');
    return;
  }
  const quiz = {
    format: 'freequiz-v1',
    title: data.title || 'Quiz chưa đặt tên',
    description: data.description,
    category: data.category || 'Chung',
    coverImage: data.coverImage,
    exportedAt: new Date().toISOString(),
    questions: cleanQuizForSave(data).questions
  };
  downloadJSON(quiz, slugify(quiz.title) + '.freequiz.json');
  toast('Đã xuất file JSON.', 'success');
}

function downloadQuizJSON(quiz) {
  const payload = {
    format: 'freequiz-v1',
    title: quiz.title,
    description: quiz.description || '',
    category: quiz.category || 'Chung',
    coverImage: quiz.coverImage || '',
    exportedAt: new Date().toISOString(),
    questions: (quiz.questions || []).map(q => {
      const out = {
        type: q.type,
        question: q.question,
        image: q.image || '',
        points: q.points ?? 1
      };
      if (q.type === 'multiple-choice') {
        out.options = (q.options || []).map(o => ({ text: o.text, isCorrect: !!o.isCorrect }));
      }
      if (q.type === 'true-false') {
        out.statements = (q.statements || []).map(s => ({ text: s.text, isCorrect: !!s.isCorrect }));
      }
      if (q.type === 'short-answer') {
        out.answerType = q.answerType || 'text';
        out.acceptedAnswers = (q.acceptedAnswers || []).slice();
        out.caseSensitive = !!q.caseSensitive;
      }
      return out;
    })
  };
  downloadJSON(payload, slugify(quiz.title) + '.freequiz.json');
  toast('Đã xuất file JSON.', 'success');
}

function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function slugify(str) {
  return String(str || 'quiz')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'quiz';
}

function downloadTemplate() {
  const template = {
    format: 'freequiz-v1',
    title: 'Tên quiz của bạn',
    description: 'Mô tả ngắn về quiz.',
    category: 'Kiến thức chung',
    coverImage: 'https://example.com/cover.jpg',
    questions: [
      {
        type: 'multiple-choice',
        question: 'Câu hỏi trắc nghiệm? (chọn 1 hoặc nhiều đáp án đúng)',
        image: '',
        points: 1,
        options: [
          { text: 'Phương án A', isCorrect: false },
          { text: 'Phương án B', isCorrect: true },
          { text: 'Phương án C', isCorrect: false },
          { text: 'Phương án D', isCorrect: false }
        ]
      },
      {
        type: 'true-false',
        question: 'Xác định các nhận định sau là Đúng hay Sai:',
        image: '',
        points: 1,
        statements: [
          { text: 'Nhận định 1', isCorrect: true },
          { text: 'Nhận định 2', isCorrect: false }
        ]
      },
      {
        type: 'short-answer',
        question: 'Câu hỏi trả lời ngắn? (nhập chữ)',
        image: '',
        points: 1,
        answerType: 'text',
        acceptedAnswers: ['Đáp án đúng', 'Dap an dung'],
        caseSensitive: false
      },
      {
        type: 'short-answer',
        question: '2 + 2 = ? (nhập số)',
        image: '',
        points: 1,
        answerType: 'number',
        acceptedAnswers: ['4'],
        caseSensitive: false
      }
    ]
  };
  downloadJSON(template, 'freequiz-mau.json');
  toast('Đã tải file mẫu.', 'success');
}
/* ===========================================
   PLAY
   =========================================== */
function startPlay(id, options = {}) {
  const quiz = quizzes.find(q => q.id === id);
  if (!quiz) { toast('Không tìm thấy quiz.', 'error'); return; }
  if (!quiz.questions || quiz.questions.length === 0) {
    toast('Quiz này chưa có câu hỏi.', 'error');
    return;
  }
  playState = {
    quizId: quiz.id,
    quiz: deepClone(quiz),
    index: 0,
    answers: quiz.questions.map(() => ({ checked: false, correct: false, value: null })),
    finished: false,
    mode: 'play',
    mapFilter: 'all',
    mapType: 'all'
  };
  if (!options.silent) {
    history.replaceState(null, '', '#play:' + id);
  }
  showPage('play', { updateHash: false });
  renderPlay();
}

function exitPlay() {
  closePlayMap();
  playState = null;
  navigate('explore');
}

function retryQuiz() {
  if (!playState) { navigate('explore'); return; }
  startPlay(playState.quizId);
}

function renderPlay() {
  if (!playState) return;
  const quiz = playState.quiz;
  const total = quiz.questions.length;
  const idx = playState.index;
  const q = quiz.questions[idx];

  const titleEl = document.getElementById('playTitle');
  const descEl = document.getElementById('playDesc');
  const metaEl = document.getElementById('playQuizMeta');
  const eyebrowEl = document.getElementById('playEyebrow');
  const headerEl = document.getElementById('playHeader');

  // Focus on the question: don't repeat quiz title/description in the play body.
  if (titleEl) {
    titleEl.textContent = quiz.title || 'Quiz';
    titleEl.style.display = 'none';
  }
  if (descEl) {
    descEl.textContent = '';
    descEl.style.display = 'none';
  }
  if (eyebrowEl) eyebrowEl.style.display = 'none';
  if (metaEl) {
    // Category is already shown in the top bar; keep this area minimal.
    metaEl.innerHTML = `<span class="play-meta-chip play-meta-chip--muted">${total} câu hỏi</span>`;
    metaEl.style.display = '';
  }
  if (headerEl) headerEl.classList.add('play-header--compact');

  // Use cover image as subtle background when available.
  const playPage = document.getElementById('page-play');
  const cover = (quiz.coverImage || '').trim();
  if (playPage) {
    if (isLikelyImageSrc(cover)) {
      playPage.style.setProperty('--play-cover', `url("${cover.replace(/"/g, '\\"')}")`);
      playPage.classList.add('has-cover');
    } else {
      playPage.style.removeProperty('--play-cover');
      playPage.classList.remove('has-cover');
    }
  }

  const categoryEl = document.getElementById('playCategory');
  if (categoryEl) categoryEl.textContent = quiz.category || 'Chung';
  document.getElementById('playCounter').textContent = `Câu ${idx + 1}/${total}`;

  const answeredCount = playState.answers.filter(a => a.checked).length;
  const pct = Math.round((answeredCount / total) * 100);
  document.getElementById('playProgressFill').style.width = pct + '%';
  document.getElementById('playProgressText').textContent = pct + '%';

  const body = document.getElementById('playBody');
  body.innerHTML = renderPlayQuestion(q, idx);
  renderMathInElementSafe(body);

  // nav buttons
  const prevBtn = document.getElementById('playPrevBtn');
  prevBtn.disabled = idx === 0;
  prevBtn.style.opacity = idx === 0 ? '0.5' : '1';

  const ans = playState.answers[idx];
  const isLast = idx === total - 1;
  const checked = ans.checked;
  const allChecked = playState.answers.every(a => a && a.checked);

  document.getElementById('playCheckBtn').style.display = checked ? 'none' : 'inline-flex';
  // Allow free navigation (question map/jump). Keep Next visible when not last.
  const nextBtn = document.getElementById('playNextBtn');
  nextBtn.style.display = !isLast ? 'inline-flex' : 'none';
  nextBtn.disabled = isLast;
  // Show finish when everything is checked, or when at last question.
  const showFinish = allChecked || isLast;
  const finishBtn = document.getElementById('playFinishBtn');
  finishBtn.style.display = showFinish ? 'inline-flex' : 'none';
  finishBtn.textContent = '';
  finishBtn.innerHTML = allChecked
    ? 'Xem kết quả <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="btn__icon"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
    : 'Nộp bài <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="btn__icon"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  renderPlayMap();
}

function renderPlayQuestion(q, index) {
  const typeLabel = TYPE_LABELS[q.type] || 'Câu hỏi';
  const typeClass = TYPE_PILL_CLASS[q.type] || 'play-q-type--mc';
  const points = Number(q.points) || 1;
  const ans = playState.answers[index];
  const checked = ans.checked;

  const imageHTML = (q.image && isLikelyImageSrc(q.image))
    ? `<div class="play-q-image"><img src="${escapeHtml(q.image)}" alt="Ảnh minh họa" onerror="this.parentElement.style.display='none'"></div>`
    : '';

  let inner = '';
  if (q.type === 'multiple-choice') inner = renderPlayMC(q, index, ans);
  if (q.type === 'true-false') inner = renderPlayTF(q, index, ans);
  if (q.type === 'short-answer') inner = renderPlaySA(q, index, ans);

  let feedback = '';
  if (checked) {
    if (q.type === 'short-answer') {
      // feedback is embedded in SA renderer
    } else {
      feedback = ans.correct
        ? `<div class="play-feedback play-feedback--correct"><span class="play-feedback__icon">${iconSvg('checkCircle')}</span><span>Chính xác! Bạn trả lời đúng rồi.</span></div>`
        : `<div class="play-feedback play-feedback--wrong"><span class="play-feedback__icon">${iconSvg('lightbulb')}</span><span>Chưa chính xác. Hãy xem đáp án đúng được đánh dấu bên trên.</span></div>`;
    }
  }

  const hint = getQuestionHint(q);

  return `
    <div class="play-question-card">
      <div class="play-q-meta">
        <span class="play-q-type ${typeClass}">${escapeHtml(typeLabel)}</span>
        <span class="play-q-points">${points} điểm</span>
      </div>
      <p class="play-q-text">${escapeHtml(q.question || '(Chưa có nội dung câu hỏi)')}</p>
      ${imageHTML}
      <p class="play-q-hint">${escapeHtml(hint)}</p>
      ${inner}
      ${feedback}
    </div>`;
}

function getQuestionHint(q) {
  if (q.type === 'multiple-choice') {
    const correctCount = (q.options || []).filter(o => o.isCorrect).length;
    return correctCount > 1 ? `Chọn ${correctCount} đáp án đúng.` : 'Chọn 1 đáp án đúng.';
  }
  if (q.type === 'true-false') {
    const n = (q.statements || []).length;
    return `Xác định Đúng hoặc Sai cho ${n} nhận định.`;
  }
  if (q.type === 'short-answer') {
    return q.answerType === 'number' ? 'Nhập câu trả lời bằng số.' : 'Nhập câu trả lời của bạn vào ô bên dưới.';
  }
  return '';
}
function renderPlayMC(q, index, ans) {
  const options = q.options || [];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const selected = Array.isArray(ans.value) ? ans.value : [];
  const checked = ans.checked;
  const correctCount = options.filter(o => o.isCorrect).length;
  const multi = correctCount > 1;

  return `
    <div class="play-options" role="${multi ? 'group' : 'radiogroup'}" aria-label="Các phương án">
      ${options.map((opt, oi) => {
        const isSelected = selected.includes(opt.id);
        const isCorrectOpt = !!opt.isCorrect;
        let cls = 'play-option';
        if (isSelected) cls += ' is-selected';
        if (checked) {
          cls += ' is-disabled';
          if (isCorrectOpt) cls += ' is-correct';
          else if (isSelected && !isCorrectOpt) cls += ' is-wrong';
          else cls += ' is-dim';
        }
        const icon = checked
          ? (isCorrectOpt ? `<svg class="play-option__icon play-option__icon--correct" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4 10-9"/></svg>`
            : (isSelected ? `<svg class="play-option__icon play-option__icon--wrong" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>` : ''))
          : '';
        return `
          <button type="button" class="${cls}" onclick="selectMCOption(${index}, '${opt.id}', ${multi ? 'true' : 'false'})" ${checked ? 'disabled' : ''}>
            <span class="play-option__marker">${letters[oi] || (oi + 1)}</span>
            <span class="play-option__text">${escapeHtml(opt.text || '(Trống)')}</span>
            ${icon}
          </button>`;
      }).join('')}
    </div>`;
}

function selectMCOption(qIndex, optionId, multi) {
  const ans = playState.answers[qIndex];
  if (!ans || ans.checked) return;
  let selected = Array.isArray(ans.value) ? [...ans.value] : [];
  if (multi) {
    if (selected.includes(optionId)) selected = selected.filter(id => id !== optionId);
    else selected.push(optionId);
  } else {
    selected = [optionId];
  }
  ans.value = selected;
  // re-render just play body to update selection
  renderPlay();
}

function renderPlayTF(q, index, ans) {
  const statements = q.statements || [];
  const valMap = (ans.value && typeof ans.value === 'object') ? ans.value : {};
  const checked = ans.checked;

  return `
    <div class="tf-play-list">
      ${statements.map((st, si) => {
        const picked = valMap[st.id]; // true/false/undefined
        const isCorrectPick = checked ? (picked === !!st.isCorrect) : null;
        let rowClass = 'tf-play-row';
        if (checked) rowClass += isCorrectPick ? ' is-correct' : ' is-wrong';
        return `
          <div class="${rowClass}">
            <div class="tf-play-row__text">${escapeHtml(st.text || `(Nhận định ${si + 1})`)}</div>
            <div class="tf-play-row__controls">
              <button type="button" class="tf-choice ${picked === true ? 'is-picked-true' : ''}" onclick="selectTF(${index}, '${st.id}', true)" ${checked ? 'disabled' : ''}>Đúng</button>
              <button type="button" class="tf-choice ${picked === false ? 'is-picked-false' : ''}" onclick="selectTF(${index}, '${st.id}', false)" ${checked ? 'disabled' : ''}>Sai</button>
              ${checked ? `<span class="tf-answer-badge ${st.isCorrect ? 'tf-answer-badge--true' : 'tf-answer-badge--false'}">Đáp án: ${st.isCorrect ? 'Đúng' : 'Sai'}</span>` : ''}
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

function selectTF(qIndex, statementId, value) {
  const ans = playState.answers[qIndex];
  if (!ans || ans.checked) return;
  const map = (ans.value && typeof ans.value === 'object') ? { ...ans.value } : {};
  map[statementId] = !!value;
  ans.value = map;
  renderPlay();
}

function renderPlaySA(q, index, ans) {
  const checked = ans.checked;
  const val = typeof ans.value === 'string' ? ans.value : '';
  const inputType = q.answerType === 'number' ? 'number' : 'text';
  const placeholder = q.answerType === 'number' ? 'Nhập số...' : 'Nhập câu trả lời...';

  let feedback = '';
  if (checked) {
    if (ans.correct) {
      feedback = `<div class="sa-play__feedback sa-play__feedback--correct">${iconSvg('checkCircle')}<span>Chính xác!</span></div>`;
    } else {
      const accepted = (q.acceptedAnswers || []).filter(a => String(a).trim() !== '');
      const answerText = accepted.length ? escapeHtml(accepted.join(' / ')) : '(không có)';
      feedback = `<div class="sa-play__feedback sa-play__feedback--wrong">Chưa đúng. Đáp án chấp nhận: <strong>${answerText}</strong></div>`;
    }
  }

  return `
    <div class="sa-play">
      <input type="${inputType}" class="input" id="saInput_${index}" placeholder="${placeholder}" value="${escapeHtml(val)}" ${checked ? 'disabled' : ''} oninput="updateSA(${index}, this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();checkCurrentAnswer();}">
      ${feedback}
    </div>`;
}

function updateSA(qIndex, value) {
  const ans = playState.answers[qIndex];
  if (!ans || ans.checked) return;
  ans.value = value;
}
function checkCurrentAnswer() {
  if (!playState) return;
  const idx = playState.index;
  const q = playState.quiz.questions[idx];
  const ans = playState.answers[idx];
  if (!ans || ans.checked) return;

  // Validate that user provided an answer
  if (q.type === 'multiple-choice') {
    const selected = Array.isArray(ans.value) ? ans.value : [];
    if (selected.length === 0) { toast('Hãy chọn một đáp án.', 'info'); return; }
    const correctIds = (q.options || []).filter(o => o.isCorrect).map(o => o.id).sort();
    const picked = [...selected].sort();
    ans.correct = correctIds.length > 0 && correctIds.length === picked.length && correctIds.every((v, i) => v === picked[i]);
  }

  if (q.type === 'true-false') {
    const statements = q.statements || [];
    const map = (ans.value && typeof ans.value === 'object') ? ans.value : {};
    // require all answered
    const allAnswered = statements.every(st => typeof map[st.id] === 'boolean');
    if (!allAnswered) { toast('Hãy chọn Đúng/Sai cho tất cả nhận định.', 'info'); return; }
    ans.correct = statements.every(st => map[st.id] === !!st.isCorrect);
  }

  if (q.type === 'short-answer') {
    const raw = typeof ans.value === 'string' ? ans.value.trim() : '';
    if (!raw) { toast('Hãy nhập câu trả lời.', 'info'); return; }
    const accepted = (q.acceptedAnswers || []).map(a => String(a).trim()).filter(a => a !== '');
    if (q.answerType === 'number') {
      const num = Number(raw);
      ans.correct = Number.isFinite(num) && accepted.some(a => Number.isFinite(Number(a)) && Number(a) === num);
    } else {
      if (q.caseSensitive) {
        ans.correct = accepted.some(a => a === raw);
      } else {
        const norm = normalizeText(raw);
        ans.correct = accepted.some(a => normalizeText(a) === norm);
      }
    }
  }

  ans.checked = true;
  renderPlay();
}

function jumpToQuestion(index) {
  if (!playState) return;
  const total = playState.quiz.questions.length;
  const next = Math.max(0, Math.min(total - 1, Number(index) || 0));
  closePlayMap();
  if (next === playState.index) return;
  playState.index = next;
  renderPlay();
  scrollToTop();
}

function playNext() {
  if (!playState) return;
  const total = playState.quiz.questions.length;
  if (playState.index < total - 1) {
    playState.index++;
    renderPlay();
    scrollToTop();
  }
}

function playPrev() {
  if (!playState) return;
  if (playState.index > 0) {
    playState.index--;
    renderPlay();
    scrollToTop();
  }
}

function openPlayMap() {
  if (!playState) return;
  renderPlayMap();
  const modal = document.getElementById('playMapModal');
  if (modal) {
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }
}

function closePlayMap() {
  const modal = document.getElementById('playMapModal');
  if (modal) {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }
}

function setPlayMapFilter(filter) {
  if (!playState) return;
  playState.mapFilter = filter || 'all';
  renderPlayMap();
}

function setPlayMapTypeFilter(type) {
  if (!playState) return;
  playState.mapType = type || 'all';
  renderPlayMap();
}

function renderPlayMap() {
  if (!playState) return;
  const grid = document.getElementById('playMapGrid');
  const statusFilters = document.getElementById('playMapStatusFilters');
  const typeFilters = document.getElementById('playMapTypeFilters');
  const countEl = document.getElementById('playMapOpenCount');
  if (!grid || !statusFilters || !typeFilters) return;

  const filter = playState.mapFilter || 'all';
  const typeFilter = playState.mapType || 'all';
  const total = playState.quiz.questions.length;
  const counts = {
    all: total, unanswered: 0, answered: 0, correct: 0, wrong: 0,
    'multiple-choice': 0, 'true-false': 0, 'short-answer': 0
  };

  const items = playState.quiz.questions.map((q, i) => {
    const ans = playState.answers[i] || { checked: false, correct: false };
    const checked = !!ans.checked;
    const correct = checked && !!ans.correct;
    const wrong = checked && !ans.correct;
    if (checked) counts.answered++; else counts.unanswered++;
    if (correct) counts.correct++;
    if (wrong) counts.wrong++;
    if (counts[q.type] !== undefined) counts[q.type]++;
    return { q, i, checked, correct, wrong, current: i === playState.index };
  });

  if (countEl) countEl.textContent = `${counts.answered}/${total}`;

  statusFilters.querySelectorAll('[data-filter]').forEach(btn => {
    const key = btn.dataset.filter;
    const labelBase = btn.dataset.label || btn.textContent.replace(/\s*\(\d+\)\s*$/, '').trim();
    btn.dataset.label = labelBase;
    btn.textContent = `${labelBase} (${counts[key] ?? 0})`;
    btn.classList.toggle('is-active', key === filter);
  });
  typeFilters.querySelectorAll('[data-type]').forEach(btn => {
    const key = btn.dataset.type;
    const labelBase = btn.dataset.label || btn.textContent.replace(/\s*\(\d+\)\s*$/, '').trim();
    btn.dataset.label = labelBase;
    btn.textContent = `${labelBase} (${counts[key] ?? 0})`;
    btn.classList.toggle('is-active', key === typeFilter);
  });

  const filtered = items.filter(item => {
    if (typeFilter !== 'all' && item.q.type !== typeFilter) return false;
    switch (filter) {
      case 'unanswered': return !item.checked;
      case 'answered': return item.checked;
      case 'correct': return item.correct;
      case 'wrong': return item.wrong;
      default: return true;
    }
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="play-map__empty">Không có câu nào phù hợp với bộ lọc này.</div>`;
    return;
  }

  const typeShort = { 'multiple-choice': 'TN', 'true-false': 'Đ/S', 'short-answer': 'TLN' };
  grid.innerHTML = filtered.map(item => {
    const n = item.i + 1;
    const status = item.current ? 'current' : item.correct ? 'correct' : item.wrong ? 'wrong' : item.checked ? 'answered' : 'todo';
    const kind = item.q.type || 'multiple-choice';
    const typeLabel = typeShort[kind] || 'Câu';
    const statusLabel = item.current ? 'Đang xem' : item.correct ? 'Đúng' : item.wrong ? 'Sai' : item.checked ? 'Đã làm' : 'Chưa làm';
    return `
      <button type="button" class="play-map-item is-${status} kind-${kind}" onclick="jumpToQuestion(${item.i})" aria-label="Câu ${n}, ${statusLabel}" title="Câu ${n} • ${statusLabel} • ${TYPE_LABELS[kind] || ''}">
        <span class="play-map-item__num">${n}</span>
        <span class="play-map-item__type">${typeLabel}</span>
      </button>`;
  }).join('');
}

async function finishPlay() {
  if (!playState) return;
  const idx = playState.index;
  // If current is not checked, try to check it first (helps normal flow).
  if (!playState.answers[idx].checked) {
    checkCurrentAnswer();
  }

  const total = playState.quiz.questions.length;
  const checkedCount = playState.answers.filter(a => a && a.checked).length;
  const unanswered = total - checkedCount;
  if (unanswered > 0) {
    const ok = await showConfirm({
      title: 'Nộp bài?',
      message: `Bạn còn ${unanswered} câu chưa kiểm tra. Nếu nộp bây giờ, các câu chưa kiểm tra sẽ tính là chưa đúng.`,
      okText: 'Nộp bài',
      cancelText: 'Làm tiếp',
      icon: 'info',
      danger: false
    });
    if (!ok) return;
  }

  playState.finished = true;
  renderResult();
  showPage('result', { updateHash: true });
}

function computeResult() {
  const quiz = playState.quiz;
  const total = quiz.questions.length;
  let correct = 0;
  let earned = 0;
  let possible = 0;
  quiz.questions.forEach((q, i) => {
    const ans = playState.answers[i];
    const pts = Number(q.points) || 0;
    possible += pts;
    if (ans && ans.correct) {
      correct++;
      earned += pts;
    }
  });
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  return { total, correct, wrong: total - correct, earned, possible, percent };
}

function renderResult() {
  if (!playState) return;
  const r = computeResult();

  document.getElementById('resultPercent').textContent = r.percent + '%';
  document.getElementById('resultCorrect').textContent = r.correct;
  document.getElementById('resultWrong').textContent = r.wrong;
  document.getElementById('resultTotal').textContent = r.total;

  const titleEl = document.getElementById('resultTitle');
  const msgEl = document.getElementById('resultMessage');
  if (r.percent === 100) {
    titleEl.textContent = 'Tuyệt vời! Hoàn hảo!';
    msgEl.textContent = 'Bạn đã trả lời đúng tất cả câu hỏi. Xuất sắc!';
  } else if (r.percent >= 80) {
    titleEl.textContent = 'Làm rất tốt!';
    msgEl.textContent = 'Bạn nắm kiến thức rất chắc. Chỉ còn một vài câu nhỏ thôi.';
  } else if (r.percent >= 50) {
    titleEl.textContent = 'Khá tốt!';
    msgEl.textContent = 'Bạn đã vượt qua một nửa. Ôn thêm một chút nữa là tuyệt vời.';
  } else {
    titleEl.textContent = 'Cố lên nhé!';
    msgEl.textContent = 'Đừng nản, hãy xem lại đáp án và thử lại lần nữa.';
  }

  // ring
  const ring = document.getElementById('resultRingFill');
  const circumference = 2 * Math.PI * 52; // 326.7
  const offset = circumference - (r.percent / 100) * circumference;
  // animate
  ring.style.strokeDasharray = circumference.toFixed(1);
  ring.style.strokeDashoffset = circumference.toFixed(1);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      ring.style.strokeDashoffset = offset.toFixed(1);
    });
  });

  // hide review by default
  document.getElementById('resultReview').style.display = 'none';
  document.getElementById('resultReviewList').innerHTML = '';
}

function reviewAnswers() {
  if (!playState) return;
  const container = document.getElementById('resultReview');
  const list = document.getElementById('resultReviewList');
  const quiz = playState.quiz;

  const items = quiz.questions.map((q, i) => {
    const ans = playState.answers[i];
    const correct = ans && ans.correct;
    const badge = correct
      ? '<span class="review-item__badge review-item__badge--correct">Đúng</span>'
      : '<span class="review-item__badge review-item__badge--wrong">Sai</span>';
    return `
      <div class="review-item ${correct ? 'is-correct' : 'is-wrong'}">
        <div class="review-item__head">
          <span class="review-item__num">${i + 1}</span>
          <p class="review-item__q">${escapeHtml(q.question || '')}</p>
          ${badge}
        </div>
        <div class="review-item__body">
          ${renderReviewAnswer(q, ans)}
        </div>
      </div>`;
  }).join('');

  list.innerHTML = items;
  container.style.display = 'block';
  container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderReviewAnswer(q, ans) {
  if (q.type === 'multiple-choice') {
    const selected = Array.isArray(ans?.value) ? ans.value : [];
    const correctOpts = (q.options || []).filter(o => o.isCorrect).map(o => o.text);
    const pickedOpts = (q.options || []).filter(o => selected.includes(o.id)).map(o => o.text);
    return `
      <p><span class="review-ans-muted">Bạn chọn:</span> <span class="${ans?.correct ? 'review-ans-correct' : 'review-ans-wrong'}">${pickedOpts.length ? escapeHtml(pickedOpts.join(', ')) : '(Không chọn)'}</span></p>
      <p><span class="review-ans-muted">Đáp án đúng:</span> <span class="review-ans-correct">${escapeHtml(correctOpts.join(', ') || '(Không có)')}</span></p>`;
  }
  if (q.type === 'true-false') {
    const map = (ans?.value && typeof ans.value === 'object') ? ans.value : {};
    const rows = (q.statements || []).map(st => {
      const picked = map[st.id];
      const pickedText = typeof picked === 'boolean' ? (picked ? 'Đúng' : 'Sai') : 'Chưa chọn';
      const ok = picked === !!st.isCorrect;
      return `<p><span class="review-ans-muted">${escapeHtml(st.text)}:</span> <span class="${ok ? 'review-ans-correct' : 'review-ans-wrong'}">${pickedText}</span> <span class="review-ans-muted">(đáp án: ${st.isCorrect ? 'Đúng' : 'Sai'})</span></p>`;
    }).join('');
    return rows || '<p class="review-ans-muted">Không có nhận định.</p>';
  }
  if (q.type === 'short-answer') {
    const val = typeof ans?.value === 'string' ? ans.value : '';
    const accepted = (q.acceptedAnswers || []).filter(a => String(a).trim() !== '');
    return `
      <p><span class="review-ans-muted">Bạn trả lời:</span> <span class="${ans?.correct ? 'review-ans-correct' : 'review-ans-wrong'}">${val ? escapeHtml(val) : '(Trống)'}</span></p>
      <p><span class="review-ans-muted">Đáp án chấp nhận:</span> <span class="review-ans-correct">${escapeHtml(accepted.join(' / ') || '(Không có)')}</span></p>`;
  }
  return '';
}
/* ===========================================
   GLOBAL EXPORTS (for inline handlers)
   =========================================== */
window.navigate = navigate;
window.toggleSidebar = toggleSidebar;
window.startPlay = startPlay;
window.toggleFavorite = toggleFavorite;
window.renderExplore = renderExplore;
window.renderAdminQuizzes = renderAdminQuizzes;
window.setAdminFilter = setAdminFilter;
window.setCategoryFilter = setCategoryFilter;
window.addQuestion = addQuestion;
window.removeQuestion = removeQuestion;
window.moveQuestion = moveQuestion;
window.changeQuestionType = changeQuestionType;
window.updateQuestionField = updateQuestionField;
window.addOption = addOption;
window.removeOption = removeOption;
window.updateOption = updateOption;
window.addStatement = addStatement;
window.removeStatement = removeStatement;
window.updateStatement = updateStatement;
window.setStatementAnswer = setStatementAnswer;
window.addAcceptedAnswer = addAcceptedAnswer;
window.removeAcceptedAnswer = removeAcceptedAnswer;
window.updateAcceptedAnswer = updateAcceptedAnswer;
window.setAnswerType = setAnswerType;
window.toggleCaseSensitive = toggleCaseSensitive;
window.handleImageUpload = handleImageUpload;
window.clearQuestionImage = clearQuestionImage;
window.saveQuiz = saveQuiz;
window.exportCurrentQuiz = exportCurrentQuiz;
window.exportQuiz = exportQuiz;
window.downloadTemplate = downloadTemplate;
window.triggerImport = triggerImport;
window.handleImportFile = handleImportFile;
window.editQuiz = editQuiz;
window.deleteQuiz = deleteQuiz;
window.changeQuizVisibility = changeQuizVisibility;
window.cancelEdit = cancelEdit;
window.duplicateQuiz = duplicateQuiz;
window.checkCurrentAnswer = checkCurrentAnswer;
window.playNext = playNext;
window.playPrev = playPrev;
window.finishPlay = finishPlay;
window.exitPlay = exitPlay;
window.jumpToQuestion = jumpToQuestion;
window.openPlayMap = openPlayMap;
window.closePlayMap = closePlayMap;
window.setPlayMapFilter = setPlayMapFilter;
window.setPlayMapTypeFilter = setPlayMapTypeFilter;
window.retryQuiz = retryQuiz;
window.reviewAnswers = reviewAnswers;
window.selectMCOption = selectMCOption;
window.selectTF = selectTF;
window.updateSA = updateSA;
window.closeConfirm = closeConfirm;
window.toggleDarkMode = toggleDarkMode;
window.setThemeMode = setThemeMode;
window.setThemeAccent = setThemeAccent;
window.resetTheme = resetTheme;
window.openThemeModal = openThemeModal;
window.closeThemeModal = closeThemeModal;
window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuthTab = switchAuthTab;
window.submitAuth = submitAuth;
window.verifyRegistration = verifyRegistration;
window.resendVerification = resendVerification;
window.backToAuthForm = backToAuthForm;
window.logout = logout;
window.continueAsGuest = continueAsGuest;
window.isGuest = isGuest;
window.isUser = isUser;
window.isAdmin = isAdmin;
window.canFavorite = canFavorite;

// Keyboard support for quiz cards (delegation)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('quiz-card')) {
    e.target.click();
  }
});

// When clicking "Tạo Quiz" in nav, start fresh unless already editing via explicit edit action
const originalNavigate = navigate;
window.navigate = function(page, options = {}) {
  if (page === 'create' && !options.keepEditing) {
    // If user explicitly clicked "Tạo quiz mới" buttons we reset before calling navigate in some places.
    // But nav click should open builder; if not editing, keep current draft state.
    // If we want a fresh create from nav while editing a saved quiz, reset.
    // We'll only reset if coming from an explicit "new" action: handled by resetBuilder() calls.
  }
  return originalNavigate(page, options);
};

// Make "Tạo quiz mới" buttons reset builder first
function newQuiz() {
  resetBuilder();
  showPage('create');
}
window.newQuiz = newQuiz;

// Patch buttons that should create new quiz (home/create page CTA already goes to create; good)
// Also the "Tạo quiz mới" in myquizzes header should reset.
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="new-quiz"]');
  if (btn) {
    e.preventDefault();
    newQuiz();
  }
});

// Start
document.addEventListener('DOMContentLoaded', init);

/* ===========================================
   AUTH & ROLES (client-side demo auth)
   Roles: guest | user | admin
   - guest: xem + tạo quiz (không có yêu thích)
   - user: xem + tạo + yêu thích
   - admin: xem + tạo + xóa mọi quiz
   =========================================== */
/* ===========================================
   AUTH & ROLES (xác thực qua Turso API)
   Roles: guest | user | admin
   - guest: xem + tạo quiz (không có yêu thích)
   - user: xem + tạo + yêu thích
   - admin: xem + tạo + xóa mọi quiz
   =========================================== */
let currentUser = null; // null = guest
let authMode = 'login';
let pendingVerification = null; // { token, code, email, username, displayName }

function formatOtpExpiry(minutes = OTP_TTL_MINUTES) {
  const d = new Date(Date.now() + minutes * 60 * 1000);
  return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}

async function sendOtpEmail({ toEmail, toName, passcode }) {
  const emailjs = window.emailjs;
  if (!emailjs || typeof emailjs.send !== 'function') {
    throw new Error('Dịch vụ gửi email chưa sẵn sàng. Vui lòng tải lại trang và thử lại.');
  }
  if (!emailjs.__fq_inited) {
    emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
    emailjs.__fq_inited = true;
  }
  const templateParams = {
    to_email: toEmail,
    email: toEmail, // fallback for common EmailJS template naming
    to_name: toName || toEmail,
    passcode,
    time: formatOtpExpiry(OTP_TTL_MINUTES)
  };
  await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams);
}

function isGuest() { return !currentUser; }
function isUser() { return !!currentUser && currentUser.role === 'user'; }
function isAdmin() { return !!currentUser && currentUser.role === 'admin'; }
function canFavorite() { return !!currentUser; }
function canDeleteAny() { return isAdmin(); }

function saveSession(user, token) {
  if (token) {
    sessionToken = token;
    try { localStorage.setItem(TOKEN_KEY, token); } catch {}
  } else {
    sessionToken = '';
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
  }
}

function updateAuthUI() {
  const card = document.getElementById('authCard');
  const name = document.getElementById('authName');
  const role = document.getElementById('authRole');
  const avatar = document.getElementById('authAvatar');
  const hello = document.getElementById('authHello');
  const actionText = document.getElementById('authActionText');
  const actionBtn = document.getElementById('authActionBtn');
  const navFavorites = document.getElementById('navFavorites');
  const navMyQuizzes = document.getElementById('navMyQuizzes');
  const navAdmin = document.getElementById('navAdmin');
  const quizVisibilityField = document.getElementById('quizVisibilityField');
  const topbarAuthBtn = document.getElementById('topbarAuthBtn');

  if (card) card.classList.toggle('is-logged', !!currentUser);
  if (navAdmin) navAdmin.style.display = isAdmin() ? '' : 'none';
  if (quizVisibilityField) quizVisibilityField.style.display = isAdmin() ? '' : 'none';

  if (currentUser) {
    name.textContent = currentUser.displayName || currentUser.username;
    role.textContent = currentUser.role === 'admin'
      ? 'Quản trị viên'
      : (currentUser.verified ? 'Người dùng · Đã xác thực' : 'Người dùng · Chưa xác thực');
    avatar.innerHTML = iconSvg(currentUser.role === 'admin' ? 'shield' : 'user');
    hello.textContent = 'Xin chào';
    actionText.textContent = 'Đăng xuất';
    actionBtn.onclick = logout;
    if (navFavorites) navFavorites.style.display = '';
    if (navMyQuizzes) navMyQuizzes.style.display = '';
    if (topbarAuthBtn) {
      topbarAuthBtn.title = 'Đăng xuất';
      topbarAuthBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg><span id="topbarAuthLabel"></span>';
      document.getElementById('topbarAuthLabel').textContent = currentUser.displayName || currentUser.username;
      topbarAuthBtn.onclick = logout;
    }
  } else {
    name.textContent = 'Khách';
    role.textContent = 'Chưa đăng nhập';
    avatar.innerHTML = iconSvg('user');
    hello.textContent = 'Chào bạn';
    actionText.textContent = 'Đăng nhập / Đăng ký';
    actionBtn.onclick = openAuthModal;
    if (navFavorites) navFavorites.style.display = 'none';
    if (navMyQuizzes) navMyQuizzes.style.display = 'none';
    if (topbarAuthBtn) {
      topbarAuthBtn.title = 'Đăng nhập';
      topbarAuthBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21a8 8 0 1 0-16 0"/><circle cx="12" cy="7" r="4"/></svg><span id="topbarAuthLabel">Đăng nhập</span>';
      topbarAuthBtn.onclick = openAuthModal;
    }
  }
  // Re-render grids so delete/fav buttons reflect permissions
  renderAll();
}

function openAuthModal() {
  authMode = 'login';
  const modal = document.getElementById('authModal');
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  switchAuthTab('login');
  setTimeout(() => document.getElementById('authUsername')?.focus(), 50);
}

function closeAuthModal() {
  const modal = document.getElementById('authModal');
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
}

function switchAuthTab(mode) {
  authMode = mode;
  pendingVerification = null;
  const isRegister = mode === 'register';
  document.querySelectorAll('.auth-tab').forEach(btn => btn.classList.toggle('is-active', btn.dataset.tab === mode));
  document.getElementById('authNameField').style.display = isRegister ? 'block' : 'none';
  document.getElementById('authEmailField').style.display = isRegister ? 'block' : 'none';
  document.getElementById('authEmail').required = isRegister;
  document.getElementById('authFormArea').style.display = '';
  document.getElementById('authVerifyBox').style.display = 'none';
  document.getElementById('authModalTitle').textContent = isRegister ? 'Tạo tài khoản' : 'Chào mừng trở lại';
  document.getElementById('authModalSub').textContent = isRegister
    ? 'Đăng ký để lưu quiz yêu thích và quản lý bộ sưu tập của bạn.'
    : 'Đăng nhập để lưu quiz yêu thích và tiếp tục học tập.';
  document.getElementById('authSubmitBtn').textContent = isRegister ? 'Đăng ký' : 'Đăng nhập';
  document.getElementById('authPassword').autocomplete = isRegister ? 'new-password' : 'current-password';
  document.getElementById('authError').style.display = 'none';
}

function showAuthError(message) {
  const el = document.getElementById('authError');
  el.textContent = message;
  el.style.display = 'block';
}

async function finishLogin() {
  closeAuthModal();
  await reloadBootstrap();
  updateAuthUI();
  toast(`Xin chào, ${currentUser.displayName || currentUser.username}!`, 'success');
}

async function submitAuth(event) {
  event.preventDefault();
  const username = document.getElementById('authUsername').value.trim().toLowerCase();
  const password = document.getElementById('authPassword').value;
  document.getElementById('authError').style.display = 'none';

  if (!username || !password) {
    showAuthError('Vui lòng nhập tên đăng nhập và mật khẩu.');
    return;
  }

  const submitBtn = document.getElementById('authSubmitBtn');
  const oldBtnText = submitBtn ? submitBtn.textContent : '';

  try {
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = authMode === 'login' ? 'Đang đăng nhập...' : 'Đang tạo tài khoản...'; }

    if (authMode === 'login') {
      const data = await api('/auth/login', {
        method: 'POST',
        auth: false,
        body: { username, password }
      });
      currentUser = data.user;
      saveSession(data.user, data.token);
      await finishLogin();
    } else {
      const email = document.getElementById('authEmail').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showAuthError('Vui lòng nhập email hợp lệ để xác thực.');
        return;
      }
      const displayName = document.getElementById('authDisplayName').value.trim() || username;
      const data = await api('/auth/register', {
        method: 'POST',
        auth: false,
        body: { username, password, email, displayName }
      });
      pendingVerification = {
        token: data.token,
        code: data.code,
        email: data.user?.email || email,
        username,
        displayName
      };

      // Send OTP email via EmailJS
      await sendOtpEmail({
        toEmail: pendingVerification.email,
        toName: pendingVerification.displayName,
        passcode: pendingVerification.code
      });

      document.getElementById('authVerifyEmail').textContent = pendingVerification.email;
      document.getElementById('authVerifyInput').value = '';
      document.getElementById('authVerifyError').style.display = 'none';
      document.getElementById('authFormArea').style.display = 'none';
      document.getElementById('authVerifyBox').style.display = 'block';
      setTimeout(() => document.getElementById('authVerifyInput')?.focus(), 50);
      toast('Đã gửi mã OTP tới email của bạn.', 'success');
    }
  } catch (e) {
    // If account was created but email sending failed, keep the session token so user can resend.
    if (authMode === 'register' && pendingVerification?.token) {
      document.getElementById('authVerifyEmail').textContent = pendingVerification.email || '';
      document.getElementById('authFormArea').style.display = 'none';
      document.getElementById('authVerifyBox').style.display = 'block';
      const errEl = document.getElementById('authVerifyError');
      errEl.textContent = 'Tài khoản đã tạo nhưng gửi email OTP thất bại. Hãy bấm "Gửi lại mã".';
      errEl.style.display = 'block';
      return;
    }
    showAuthError(e?.message || 'Không thể xử lý yêu cầu.');
  } finally {
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = oldBtnText || (authMode === 'login' ? 'Đăng nhập' : 'Đăng ký'); }
  }
}

async function verifyRegistration() {
  const errorEl = document.getElementById('authVerifyError');
  errorEl.style.display = 'none';
  if (!pendingVerification) return;
  const code = document.getElementById('authVerifyInput').value.trim();
  try {
    const data = await api('/auth/verify', {
      method: 'POST',
      auth: false,
      body: { token: pendingVerification.token, code }
    });
    currentUser = data.user;
    saveSession(data.user, data.token);
    pendingVerification = null;
    await finishLogin();
    toast('Email đã được xác thực. Chào mừng bạn!', 'success');
  } catch (e) {
    errorEl.textContent = e.message || 'Mã xác thực không đúng.';
    errorEl.style.display = 'block';
  }
}

async function resendVerification() {
  if (!pendingVerification) return;
  const errEl = document.getElementById('authVerifyError');
  errEl.style.display = 'none';
  try {
    const data = await api('/auth/resend', {
      method: 'POST',
      body: { token: pendingVerification.token }
    });
    pendingVerification.code = data.code;
    await sendOtpEmail({
      toEmail: pendingVerification.email,
      toName: pendingVerification.displayName || pendingVerification.username,
      passcode: pendingVerification.code
    });
    document.getElementById('authVerifyInput').value = '';
    toast('Đã gửi lại mã OTP. Vui lòng kiểm tra email.', 'success');
  } catch (e) {
    errEl.textContent = e?.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại.';
    errEl.style.display = 'block';
  }
}

function backToAuthForm() {
  pendingVerification = null;
  document.getElementById('authVerifyBox').style.display = 'none';
  document.getElementById('authFormArea').style.display = '';
  setTimeout(() => document.getElementById('authUsername')?.focus(), 50);
}

async function logout() {
  if (sessionToken) {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
  }
  saveSession(null);
  currentUser = null;
  favorites = [];
  await reloadBootstrap();
  updateAuthUI();
  toast('Đã đăng xuất.', 'info');
  if (currentPage === 'favorites' || currentPage === 'myquizzes' || currentPage === 'admin') navigate('home');
}

async function continueAsGuest() {
  await logout();
  closeAuthModal();
  toast('Bạn đang dùng chế độ khách: khám phá và tạo quiz dễ dàng.', 'info');
}
