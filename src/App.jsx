import React, { useState, useEffect, useMemo, useRef } from 'react';

const CATEGORIES = [
  { id: 'work', label: '업무', color: '#4f46e5', bg: '#eef2ff' },
  { id: 'personal', label: '개인', color: '#059669', bg: '#ecfdf5' },
  { id: 'study', label: '공부', color: '#d97706', bg: '#fffbeb' },
  { id: 'health', label: '운동/건강', color: '#e11d48', bg: '#fff1f2' },
];

const PRIORITIES = [
  { id: 'high', label: '높음', badgeColor: '#ef4444' },
  { id: 'medium', label: '보통', badgeColor: '#f59e0b' },
  { id: 'low', label: '낮음', badgeColor: '#6b7280' },
];

const DOW_KR = ['일', '월', '화', '수', '목', '금', '토'];
const DOW_ICAL = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const REPEAT_OPTIONS = [
  { id: 'none', label: '반복 안함' },
  { id: 'daily', label: '매일 반복' },
  { id: 'until_date', label: '정해진 날짜까지 매일' },
  { id: 'weekly', label: '매주 요일 반복' },
  { id: 'weekdays', label: '평일 매일 (월~금)' },
  { id: 'monthly', label: '매월 반복' },
];

function getRepeatBadgeText(todo) {
  const rType = todo.repeatType || 'none';
  if (rType === 'none') return '';
  if (rType === 'daily') return '매일 반복';
  if (rType === 'until_date') {
    return todo.dueDate ? `${todo.dueDate}까지 매일` : '정해진 날짜까지 매일';
  }
  if (rType === 'weekly') {
    const dayIdx = typeof todo.repeatDay === 'number' ? todo.repeatDay : 3;
    return `매주 ${DOW_KR[dayIdx] || '수'}요일 반복`;
  }
  if (rType === 'weekdays') return '평일(월~금) 매일';
  if (rType === 'monthly') {
    const dayNum = todo.dueDate ? Number(todo.dueDate.split('-')[2]) : '';
    return dayNum ? `매월 ${dayNum}일 반복` : '매월 반복';
  }
  return '';
}

function doesTodoApplyToDate(todo, targetDateStr) {
  if (!targetDateStr) return true;
  const rType = todo.repeatType || 'none';
  const itemDate = todo.dueDate || '';
  const startStr = todo.repeatStartDate || itemDate || '';

  if (rType === 'none') {
    return itemDate === targetDateStr;
  }
  if (rType === 'daily') {
    return !startStr || targetDateStr >= startStr;
  }
  if (rType === 'until_date') {
    const afterStart = !startStr || targetDateStr >= startStr;
    const beforeEnd = !itemDate || targetDateStr <= itemDate;
    return afterStart && beforeEnd;
  }
  if (rType === 'weekly') {
    if (startStr && targetDateStr < startStr) return false;
    const parts = targetDateStr.split('-').map(Number);
    if (parts.length !== 3) return false;
    const dObj = new Date(parts[0], parts[1] - 1, parts[2]);
    const rDay = typeof todo.repeatDay === 'number' ? todo.repeatDay : 3;
    return dObj.getDay() === rDay;
  }
  if (rType === 'weekdays') {
    if (startStr && targetDateStr < startStr) return false;
    const parts = targetDateStr.split('-').map(Number);
    if (parts.length !== 3) return false;
    const dObj = new Date(parts[0], parts[1] - 1, parts[2]);
    const dow = dObj.getDay();
    return dow >= 1 && dow <= 5;
  }
  if (rType === 'monthly') {
    if (startStr && targetDateStr < startStr) return false;
    if (!itemDate) return false;
    return targetDateStr.slice(8, 10) === itemDate.slice(8, 10);
  }
  return itemDate === targetDateStr;
}

function doesTodoMatchDateRange(todo, startStr, endStr) {
  if (!startStr && !endStr) return true;
  const rType = todo.repeatType || 'none';
  const itemDate = todo.dueDate || '';

  if (rType === 'none') {
    if (startStr && (!itemDate || itemDate < startStr)) return false;
    if (endStr && (!itemDate || itemDate > endStr)) return false;
    return true;
  }

  if (startStr && endStr && startStr === endStr) {
    return doesTodoApplyToDate(todo, startStr);
  }

  const sParts = (startStr || endStr).split('-').map(Number);
  const eParts = (endStr || startStr).split('-').map(Number);
  if (sParts.length !== 3 || eParts.length !== 3) return true;

  const cur = new Date(sParts[0], sParts[1] - 1, sParts[2]);
  const end = new Date(eParts[0], eParts[1] - 1, eParts[2]);
  let guard = 0;
  while (cur <= end && guard < 62) {
    if (doesTodoApplyToDate(todo, formatLocalDate(cur))) return true;
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return false;
}

// 오늘 할 일 + 기한 지남 할 일 여부 판별
function isTodoTodayOrOverdue(todo, todayStr) {
  const itemDate = todo.dueDate || '';
  if (!itemDate) return true;
  return itemDate <= todayStr;
}

// 오늘 이후(내일~) 예정된 할 일 여부 판별
function isTodoUpcomingAfterToday(todo, todayStr) {
  const itemDate = todo.dueDate || '';
  return Boolean(itemDate && itemDate > todayStr);
}

function formatMonthDayDow(dateObj) {
  const m = dateObj.getMonth() + 1;
  const d = dateObj.getDate();
  const dow = DOW_KR[dateObj.getDay()];
  return `${m}/${d}(${dow})`;
}

function getEffectiveStartDateStr(todo) {
  const baseStr = todo.dueDate || formatLocalDate(new Date());
  if (todo.repeatType === 'weekly') {
    const parts = baseStr.split('-').map(Number);
    if (parts.length === 3) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      const targetDow = typeof todo.repeatDay === 'number' ? todo.repeatDay : 3;
      const diff = (targetDow - d.getDay() + 7) % 7;
      d.setDate(d.getDate() + diff);
      return formatLocalDate(d);
    }
  }
  if (todo.repeatType === 'until_date' && todo.repeatStartDate) {
    return todo.repeatStartDate;
  }
  return baseStr;
}

function buildGoogleCalendarRRule(todo) {
  const rType = todo.repeatType || 'none';
  if (rType === 'daily') return 'RRULE:FREQ=DAILY';
  if (rType === 'until_date') {
    if (todo.dueDate) {
      const untilCompact = todo.dueDate.replace(/-/g, '') + 'T235959Z';
      return `RRULE:FREQ=DAILY;UNTIL=${untilCompact}`;
    }
    return 'RRULE:FREQ=DAILY';
  }
  if (rType === 'weekly') {
    const dayIdx = typeof todo.repeatDay === 'number' ? todo.repeatDay : 3;
    return `RRULE:FREQ=WEEKLY;BYDAY=${DOW_ICAL[dayIdx] || 'WE'}`;
  }
  if (rType === 'weekdays') {
    return 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
  }
  if (rType === 'monthly') {
    return 'RRULE:FREQ=MONTHLY';
  }
  return '';
}

function buildGoogleCalendarUrl(todo) {
  const catObj = CATEGORIES.find((c) => c.id === todo.category) || CATEGORIES[0];
  const priObj = PRIORITIES.find((p) => p.id === todo.priority) || PRIORITIES[1];
  const repeatText = getRepeatBadgeText(todo);

  const eventTitle = `[${catObj.label}] ${todo.title}`;
  const startDateStr = getEffectiveStartDateStr(todo);
  const parts = startDateStr.split('-').map(Number);
  const y = parts[0] || new Date().getFullYear();
  const m = parts[1] || (new Date().getMonth() + 1);
  const d = parts[2] || new Date().getDate();

  const pad2 = (n) => String(n).padStart(2, '0');
  let datesParam = '';

  if (todo.reminderTime && /^\d{2}:\d{2}$/.test(todo.reminderTime)) {
    const [hh, mm] = todo.reminderTime.split(':').map(Number);
    const startObj = new Date(y, m - 1, d, hh, mm, 0);
    const endObj = new Date(startObj.getTime() + 60 * 60 * 1000);
    const fmtDT = (dt) =>
      `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
    datesParam = `${fmtDT(startObj)}/${fmtDT(endObj)}`;
  } else {
    const startObj = new Date(y, m - 1, d);
    const endObj = new Date(y, m - 1, d + 1);
    const fmtD = (dt) =>
      `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
    datesParam = `${fmtD(startObj)}/${fmtD(endObj)}`;
  }

  const detailLines = [
    `• 카테고리: ${catObj.label}`,
    `• 우선순위: ${priObj.label}`,
  ];
  if (repeatText) detailLines.push(`• 반복 설정: ${repeatText}`);
  if (todo.dueDate) detailLines.push(`• 마감일: ${todo.dueDate}`);
  if (todo.memo && todo.memo.trim()) {
    detailLines.push('', '[상세 메모]', todo.memo.trim());
  }

  const params = new URLSearchParams();
  params.set('action', 'TEMPLATE');
  params.set('text', eventTitle);
  params.set('dates', datesParam);
  params.set('details', detailLines.join('\n'));
  params.set('ctz', 'Asia/Seoul');

  const rrule = buildGoogleCalendarRRule(todo);
  if (rrule) {
    params.set('recur', rrule);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function buildIcsFileContent(todoList) {
  const pad2 = (n) => String(n).padStart(2, '0');
  const nowUtc = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const events = todoList.map((todo) => {
    const catObj = CATEGORIES.find((c) => c.id === todo.category) || CATEGORIES[0];
    const priObj = PRIORITIES.find((p) => p.id === todo.priority) || PRIORITIES[1];
    const repeatText = getRepeatBadgeText(todo);
    const summary = `[${catObj.label}] ${todo.title}`.replace(/\r?\n/g, ' ');
    const startDateStr = getEffectiveStartDateStr(todo);
    const [y, m, d] = startDateStr.split('-').map(Number);

    let dtStartLine = '';
    let dtEndLine = '';

    if (todo.reminderTime && /^\d{2}:\d{2}$/.test(todo.reminderTime)) {
      const [hh, mm] = todo.reminderTime.split(':').map(Number);
      const startObj = new Date(y, m - 1, d, hh, mm, 0);
      const endObj = new Date(startObj.getTime() + 60 * 60 * 1000);
      const fmtLocal = (dt) =>
        `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
      dtStartLine = `DTSTART;TZID=Asia/Seoul:${fmtLocal(startObj)}`;
      dtEndLine = `DTEND;TZID=Asia/Seoul:${fmtLocal(endObj)}`;
    } else {
      const startObj = new Date(y, m - 1, d);
      const endObj = new Date(y, m - 1, d + 1);
      const fmtDate = (dt) =>
        `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
      dtStartLine = `DTSTART;VALUE=DATE:${fmtDate(startObj)}`;
      dtEndLine = `DTEND;VALUE=DATE:${fmtDate(endObj)}`;
    }

    const descParts = [
      `카테고리: ${catObj.label}`,
      `우선순위: ${priObj.label}`,
    ];
    if (repeatText) descParts.push(`반복: ${repeatText}`);
    if (todo.memo && todo.memo.trim()) descParts.push(`메모: ${todo.memo.trim()}`);
    const description = descParts.join('\\n').replace(/\r?\n/g, '\\n');

    const rrule = buildGoogleCalendarRRule(todo);
    const lines = [
      'BEGIN:VEVENT',
      `UID:sanghyuk-todo-${todo.id}@ecis-cosmetic.local`,
      `DTSTAMP:${nowUtc}`,
      dtStartLine,
      dtEndLine,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
    ];
    if (rrule) lines.push(rrule);
    lines.push('END:VEVENT');
    return lines.join('\r\n');
  });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sanghyuk Todo App v2.0//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}

const CURATION_DATA = [
  {
    quote: {
      text: '“성공은 매일 반복되는 작은 노력들의 합이다.”',
      author: '로버트 콜리어 (Robert Collier)',
    },
    news: {
      title: 'K-뷰티 & 화장품 업계, 맞춤형 스킨케어·클린뷰티 글로벌 수출 호조',
      summary: '친환경 패키징과 기능성 원료 중심의 화장품 라인업이 글로벌 시장에서 지속적인 성장세를 기록하고 있습니다.',
    },
    knowledge: {
      title: '집중력을 높이는 25분 포모도로 법칙과 수분 섭취',
      summary: '업무 시작 전 물 한 잔은 뇌 혈류량을 높여주며, 25분 집중 후 5분 휴식을 취하면 피로도를 40% 이상 줄일 수 있습니다.',
    },
  },
  {
    quote: {
      text: '“계획 없는 목표는 단지 바램에 불과하다. 오늘 끝낼 한 가지에 집중하라.”',
      author: '앙투안 드 생텍쥐페리',
    },
    news: {
      title: 'AI 기반 스마트 워크플레이스 도입 확산… 개인 생산성 35% 향상',
      summary: '일정 자동 분류와 우선순위 알림 도구를 활용하는 직장인들의 업무 마감 준수율이 크게 높아진 것으로 나타났습니다.',
    },
    knowledge: {
      title: '눈의 피로를 풀어주는 20-20-20 건강 상식',
      summary: '모니터를 20분 본 뒤에는 20피트(약 6m) 먼 곳을 20초 동안 바라보면 안구 건조증과 거북목 예방에 큰 도움이 됩니다.',
    },
  },
  {
    quote: {
      text: '“시작하는 방법은 그만 말하고 이제 행동으로 옮기는 것이다.”',
      author: '월트 디즈니 (Walt Disney)',
    },
    news: {
      title: '글로벌 코스메틱 트렌드: 피부 장벽 강화(Skin Barrier) 키워드 급부상',
      summary: '자극을 줄이고 본연의 건강함을 회복하는 저자극 더마 코스메틱 제품군이 전 연령층에서 높은 선호도를 보이고 있습니다.',
    },
    knowledge: {
      title: '할 일 목록은 전날 저녁이나 아침 첫 10분에 정리할 때 가장 효과적',
      summary: '가장 중요한 일(MIT, Most Important Task) 3가지를 먼저 정해두면 하루의 성취감과 완료율이 2배 이상 높아집니다.',
    },
  },
];

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatOffsetDate(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatLocalDate(d);
}

function getDaysDiff(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return 0;
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  if (!y1 || !y2) return 0;
  const dt1 = new Date(y1, m1 - 1, d1);
  const dt2 = new Date(y2, m2 - 1, d2);
  return Math.round((dt2 - dt1) / (1000 * 60 * 60 * 24));
}

function formatCurrentHHMM() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getDateRangeForPreset(preset) {
  const now = new Date();
  const todayStr = formatLocalDate(now);

  if (preset === 'today') {
    return { start: todayStr, end: todayStr };
  }
  if (preset === 'tomorrow') {
    const tmr = new Date(now);
    tmr.setDate(now.getDate() + 1);
    const tmrStr = formatLocalDate(tmr);
    return { start: tmrStr, end: tmrStr };
  }
  if (preset === 'week') {
    const day = now.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMon);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { start: formatLocalDate(monday), end: formatLocalDate(sunday) };
  }
  if (preset === 'month') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: formatLocalDate(firstDay), end: formatLocalDate(lastDay) };
  }
  return { start: '', end: '' };
}

// 부드러운 차임벨 알림음 재생 (Web Audio API)
function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.12 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.48);
    });
  } catch (e) {
    console.warn('Audio play failed', e);
  }
}

const REMOVED_TODO_PATTERNS = [
  '성혜치과',
  '새로운 기능',
  'React 할 일 관리 앱',
  '주간 업무 보고서',
  'xptmxm',
];

function isRemovedTodo(t) {
  if (!t || !t.title) return false;
  return REMOVED_TODO_PATTERNS.some((pat) => t.title.includes(pat));
}

const INITIAL_TODOS = [
  {
    id: 'init_1',
    title: '제조,생산계획 확인하기.',
    memo: '생산관리팀에서 보내는 제조계획, 생산계획에서 내가 맡은 업체가 있는지 매일 확인한다.',
    category: 'work',
    priority: 'high',
    repeatType: 'daily',
    dueDate: formatLocalDate(new Date()),
    reminderTime: '16:15',
    completed: false,
    createdAt: Date.now() - 7200000,
  },
  {
    id: 'init_2',
    title: 'ERP 실적 확인하기.',
    memo: 'ERP 생산실적조회에서 내가 맡은 업체 생산실적을 확인한다.\nERP 소요량계산에서 내가 맡은 업체 결품 부자재가 있는지 확인한다.\n(부족자재가 있다면 고객사와 일정확인 한다)',
    category: 'work',
    priority: 'high',
    repeatType: 'daily',
    dueDate: formatLocalDate(new Date()),
    reminderTime: '10:00',
    completed: false,
    createdAt: Date.now() - 5400000,
  },
  {
    id: 'init_3',
    title: '저녁 30분 가벼운 산책 및 스트레칭',
    memo: '물 500ml 챙겨서 공원 한 바퀴 걷기',
    category: 'health',
    priority: 'low',
    repeatType: 'daily',
    dueDate: formatLocalDate(new Date()),
    reminderTime: '19:30',
    completed: false,
    createdAt: Date.now() - 3600000,
  },
];

export default function App() {
  const [todos, setTodos] = useState(() => {
    try {
      const saved = localStorage.getItem('agy-react-todos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((t) => !isRemovedTodo(t));
          return cleaned.length > 0 ? cleaned : INITIAL_TODOS;
        }
      }
      return INITIAL_TODOS;
    } catch {
      return INITIAL_TODOS;
    }
  });

  // 다크 모드 상태
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('agy-react-todos-dark') === 'true';
    } catch {
      return false;
    }
  });

  // 알림 활성화 상태
  const [notifyEnabled, setNotifyEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('agy-react-todos-notify');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // 🚀 윈도우 시작 시 자동 실행 상태
  const [startupEnabled, setStartupEnabled] = useState(() => {
    try {
      return localStorage.getItem('agy-react-todos-startup') === 'true';
    } catch {
      return false;
    }
  });

  // 버전 2: 현재 페이지 상태 ('dashboard': 1페이지 등록/차트/일자별현황, 'list': 2페이지 할일목록)
  const [activePage, setActivePage] = useState('dashboard');
  const [dayOffset, setDayOffset] = useState(0);
  const [curationIdx, setCurationIdx] = useState(0);

  // 📌 할 일 위젯 상태 (기한지남 -> 오늘할일 -> 내일할일, 위에서 아래로 스크롤)
  const [isWidgetWindowMode, setIsWidgetWindowMode] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('widget') === '1';
    } catch {
      return false;
    }
  });
  const [floatingWidgetOpen, setFloatingWidgetOpen] = useState(false);
  const [widgetAutoScroll, setWidgetAutoScroll] = useState(true);
  const [widgetScrollSpeed, setWidgetScrollSpeed] = useState(1); // 1: 보통, 2: 빠름
  const [widgetHideCompleted, setWidgetHideCompleted] = useState(false);
  const [widgetQuickTitle, setWidgetQuickTitle] = useState('');
  const [widgetQuickTarget, setWidgetQuickTarget] = useState('today'); // 'today' | 'tomorrow'
  const [isDashWidgetHovered, setIsDashWidgetHovered] = useState(false);
  const [isFloatWidgetHovered, setIsFloatWidgetHovered] = useState(false);
  const [isSoloWidgetHovered, setIsSoloWidgetHovered] = useState(false);

  const dashWidgetScrollRef = useRef(null);
  const floatWidgetScrollRef = useRef(null);
  const soloWidgetScrollRef = useRef(null);

  // 인앱 토스트 알림 목록 및 화면 중앙 알람 팝업 모달
  const [toasts, setToasts] = useState([]);
  const [alarmModal, setAlarmModal] = useState(null);
  const [bgServiceActive, setBgServiceActive] = useState(false);
  const notifiedKeysRef = useRef(new Set());
  const skipNextSyncRef = useRef(false);
  const initialSyncDoneRef = useRef(false);

  // 새 할 일 입력 상태
  const [title, setTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [showMemoInput, setShowMemoInput] = useState(false);
  const [category, setCategory] = useState('work');
  const [priority, setPriority] = useState('medium');
  const [repeatType, setRepeatType] = useState('none');
  const [repeatDay, setRepeatDay] = useState(3); // 기본 수요일(3)
  const [dueDate, setDueDate] = useState(() => formatLocalDate(new Date()));
  const [reminderTime, setReminderTime] = useState('');

  // 필터 및 검색 상태
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // 기간별 검색 상태
  const [datePreset, setDatePreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // 상세 메모 접힘 상태 (기본값: 모든 메모가 펼쳐진 상태로 표시)
  const [collapsedMemoIds, setCollapsedMemoIds] = useState([]);

  // 구글 캘린더 선택 등록 상태 (2페이지)
  const [selectedGcalIds, setSelectedGcalIds] = useState([]);
  const [gcalModalTodos, setGcalModalTodos] = useState(null);
  const [openedGcalIds, setOpenedGcalIds] = useState([]);

  // 2페이지 스크롤 시 하단 TOP 버튼 표시 상태
  const [showTopBtn, setShowTopBtn] = useState(false);

  useEffect(() => {
    const checkScrollable = () => {
      const scrolled = window.scrollY > 120 || document.documentElement.scrollTop > 120;
      const hasOverflow =
        document.documentElement.scrollHeight > window.innerHeight + 60;
      setShowTopBtn(scrolled || hasOverflow);
    };
    checkScrollable();
    window.addEventListener('scroll', checkScrollable, { passive: true });
    window.addEventListener('resize', checkScrollable);
    return () => {
      window.removeEventListener('scroll', checkScrollable);
      window.removeEventListener('resize', checkScrollable);
    };
  }, [activePage, todos.length, filterStatus, filterCategory, datePreset]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // 수정 모드 상태
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingMemo, setEditingMemo] = useState('');
  const [editingCategory, setEditingCategory] = useState('work');
  const [editingPriority, setEditingPriority] = useState('medium');
  const [editingRepeatType, setEditingRepeatType] = useState('none');
  const [editingRepeatDay, setEditingRepeatDay] = useState(3);
  const [editingDueDate, setEditingDueDate] = useState('');
  const [editingReminderTime, setEditingReminderTime] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('agy-react-todos', JSON.stringify(todos));
    } catch (e) {
      console.error('Failed to save todos to localStorage', e);
    }
  }, [todos]);

  useEffect(() => {
    try {
      localStorage.setItem('agy-react-todos-dark', String(darkMode));
    } catch (e) {
      console.error(e);
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('agy-react-todos-notify', String(notifyEnabled));
    } catch (e) {
      console.error(e);
    }
  }, [notifyEnabled]);

  // 백그라운드 윈도우 알람 서비스(/api/state)와 실시간 동기화 (창을 닫아도 알람 작동 + 데이터 영구 보존)
  useEffect(() => {
    if (!location.protocol.startsWith('http')) return;

    const loadFromBgService = async () => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        setBgServiceActive(true);

        if (data && Array.isArray(data.todos) && data.todos.length > 0) {
          const cleaned = data.todos.filter((t) => !isRemovedTodo(t));
          const finalTodos = cleaned.length > 0 ? cleaned : INITIAL_TODOS;
          skipNextSyncRef.current = true;
          setTodos(finalTodos);
          if (typeof data.notifyEnabled === 'boolean') {
            setNotifyEnabled(data.notifyEnabled);
          }
          initialSyncDoneRef.current = true;

          if (cleaned.length !== data.todos.length) {
            fetch('/api/state', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
              body: JSON.stringify({ todos: finalTodos, notifyEnabled: data.notifyEnabled ?? notifyEnabled }),
            }).catch(() => {});
          }
        } else if (!initialSyncDoneRef.current) {
          initialSyncDoneRef.current = true;
          await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ todos, notifyEnabled }),
          });
        }

        // 윈도우 시작 시 자동 실행 등록 여부 조회
        try {
          const sRes = await fetch('/api/startup', { cache: 'no-store' });
          if (sRes.ok) {
            const sData = await sRes.json();
            if (typeof sData.registered === 'boolean') {
              setStartupEnabled(sData.registered);
            }
          }
        } catch {}
      } catch {
        // Standalone browser without C# background host
      }
    };

    loadFromBgService();

    const pollTimer = setInterval(loadFromBgService, 4000);
    window.addEventListener('focus', loadFromBgService);
    return () => {
      clearInterval(pollTimer);
      window.removeEventListener('focus', loadFromBgService);
    };
  }, []);

  useEffect(() => {
    if (!bgServiceActive || !initialSyncDoneRef.current) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ todos, notifyEnabled }),
    }).catch(() => {});
  }, [todos, notifyEnabled, bgServiceActive]);

  const addToast = (toastTitle, toastBody) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, title: toastTitle, body: toastBody }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const triggerAlarmPopup = ({ todoId = null, headerTitle, timeLabel, todoTitle, todoMemo }) => {
    // 화면 정중앙 알람 팝업 모달 표시
    setAlarmModal({
      todoId,
      headerTitle: headerTitle || '⏰ 오늘의 할 일 알람',
      timeLabel: timeLabel || formatCurrentHHMM(),
      title: todoTitle,
      memo: todoMemo || '',
    });

    // 윈도우 백그라운드 서비스가 연결되어 있으면 네이티브 윈도우 중앙 팝업창이 소리와 함께 뜹니다.
    // 브라우저 단독 실행일 때만 브라우저 알림음을 재생합니다.
    if (!bgServiceActive) {
      playNotificationSound();
    }
  };

  const triggerNotification = (notifyTitle, notifyBody) => {
    playNotificationSound();
    addToast(notifyTitle, notifyBody);

    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        try {
          new Notification(notifyTitle, { body: notifyBody, icon: './icon.svg' });
        } catch (e) {
          console.warn(e);
        }
      }
    }
  };

  const handleToggleNotify = async () => {
    const next = !notifyEnabled;
    setNotifyEnabled(next);
    if (next && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch (e) {
        console.warn(e);
      }
    }
    if (next) {
      triggerNotification('🔔 알림이 켜졌습니다', '창을 닫아도 지정한 알림 시간에 화면 중앙 팝업창으로 알려드립니다.');
    }
  };

  const handleToggleStartup = async () => {
    const next = !startupEnabled;
    setStartupEnabled(next);
    try {
      localStorage.setItem('agy-react-todos-startup', String(next));
    } catch {}

    if (bgServiceActive) {
      try {
        await fetch('/api/startup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ enabled: next }),
        });
      } catch (e) {
        console.warn('Startup setting failed', e);
      }
    }

    if (next) {
      addToast(
        '🚀 윈도우 시작 시 자동 실행 설정 완료',
        '컴퓨터 부팅 시 [상혁이의 할 일]이 자동으로 시작되어 백그라운드 알림 및 위젯이 작동합니다.'
      );
    } else {
      addToast(
        '⚪ 윈도우 시작 시 자동 실행 해제',
        '윈도우 시작 프로그램 등록이 해제되었습니다.'
      );
    }
  };

  const handleTestNotify = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch (e) {
        console.warn(e);
      }
    }
    const activeCount = todos.filter((t) => !t.completed).length;
    const sampleTodo = todos.find((t) => !t.completed) || todos[0];

    if (bgServiceActive) {
      fetch('/api/test-alarm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          id: sampleTodo ? sampleTodo.id : '',
          title: sampleTodo ? sampleTodo.title : `현재 남은 할 일이 ${activeCount}개 있습니다!`,
          memo: sampleTodo && sampleTodo.memo
            ? sampleTodo.memo
            : '프로그램 창을 닫아두어도 지정된 알람 시간에 이 윈도우 중앙 팝업창이 화면 한가운데에 나타납니다.',
          reminderTime: formatCurrentHHMM(),
        }),
      }).catch(() => {});
    }

    triggerAlarmPopup({
      todoId: sampleTodo ? sampleTodo.id : null,
      headerTitle: '⏰ [오늘의 할 일] 정중앙 알람 팝업 테스트',
      timeLabel: formatCurrentHHMM(),
      todoTitle: sampleTodo ? sampleTodo.title : `현재 남은 할 일이 ${activeCount}개 있습니다.`,
      todoMemo:
        sampleTodo && sampleTodo.memo
          ? sampleTodo.memo
          : '지정한 알림 시간이 되면 화면 정중앙에 팝업창이 뜨며, 프로그램 창을 닫아두어도 백그라운드에서 알람이 실행됩니다!',
    });
  };

  // 지정된 알림 시간 체크 타이머 (10초 주기)
  useEffect(() => {
    if (!notifyEnabled) return;

    const checkReminders = () => {
      const nowDate = formatLocalDate(new Date());
      const nowTime = formatCurrentHHMM();

      todos.forEach((todo) => {
        if (todo.completed || !todo.reminderTime) return;
        const targetDate = todo.dueDate || nowDate;
        if (targetDate === nowDate && todo.reminderTime === nowTime) {
          const key = `${todo.id}_${nowDate}_${todo.reminderTime}`;
          if (!notifiedKeysRef.current.has(key)) {
            notifiedKeysRef.current.add(key);
            triggerAlarmPopup({
              todoId: todo.id,
              headerTitle: '⏰ 오늘의 할 일 알람 도착!',
              timeLabel: `${todo.reminderTime} 알림`,
              todoTitle: todo.title,
              todoMemo: todo.memo || '',
            });
          }
        }
      });
    };

    checkReminders();
    const timer = setInterval(checkReminders, 10000);
    return () => clearInterval(timer);
  }, [todos, notifyEnabled, bgServiceActive]);

  const handlePresetChange = (preset) => {
    setDatePreset(preset);
    if (preset === 'all' || preset === 'overdue') {
      setStartDate('');
      setEndDate('');
    } else {
      const { start, end } = getDateRangeForPreset(preset);
      setStartDate(start);
      setEndDate(end);
    }
    setActivePage('list');
  };

  const handleStartDateChange = (val) => {
    setStartDate(val);
    setDatePreset(val || endDate ? 'custom' : 'all');
  };

  const handleEndDateChange = (val) => {
    setEndDate(val);
    setDatePreset(startDate || val ? 'custom' : 'all');
  };

  const resetDateFilter = () => {
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
  };

  const handleAddTodo = (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const newId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const todayNow = formatLocalDate(new Date());
    const newTodo = {
      id: newId,
      title: trimmed,
      memo: memo.trim(),
      category,
      priority,
      repeatType,
      repeatDay: Number(repeatDay),
      repeatStartDate: todayNow,
      dueDate,
      reminderTime,
      completed: false,
      createdAt: Date.now(),
    };

    setTodos((prev) => [newTodo, ...prev]);
    setCollapsedMemoIds((prev) => prev.filter((item) => item !== newId));
    setTitle('');
    setMemo('');
    setRepeatType('none');
    setReminderTime('');
    setShowMemoInput(false);
    addToast('✅ 할 일이 등록되었습니다', '차트와 일자별 현황에 반영되었으며 [할 일 보기]에서 전체 목록을 확인할 수 있습니다.');
  };

  const toggleTodo = (id) => {
    setTodos((prev) =>
      prev.map((todo) =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      )
    );
  };

  const deleteTodo = (id) => {
    setTodos((prev) => prev.filter((todo) => todo.id !== id));
  };

  const toggleMemoExpand = (id) => {
    setCollapsedMemoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const collapseAllMemos = () => {
    setCollapsedMemoIds(todos.map((t) => t.id));
  };

  const expandAllMemos = () => {
    setCollapsedMemoIds([]);
  };

  const startEditing = (todo) => {
    setEditingId(todo.id);
    setEditingTitle(todo.title);
    setEditingMemo(todo.memo || '');
    setEditingCategory(todo.category || 'work');
    setEditingPriority(todo.priority || 'medium');
    setEditingRepeatType(todo.repeatType || 'none');
    setEditingRepeatDay(typeof todo.repeatDay === 'number' ? todo.repeatDay : 3);
    setEditingDueDate(todo.dueDate || '');
    setEditingReminderTime(todo.reminderTime || '');
  };

  const saveEdit = (id) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) return;
    setTodos((prev) =>
      prev.map((todo) =>
        todo.id === id
          ? {
              ...todo,
              title: trimmed,
              memo: editingMemo.trim(),
              category: editingCategory,
              priority: editingPriority,
              repeatType: editingRepeatType,
              repeatDay: Number(editingRepeatDay),
              dueDate: editingDueDate,
              reminderTime: editingReminderTime,
            }
          : todo
      )
    );
    if (editingMemo.trim()) {
      setCollapsedMemoIds((prev) => prev.filter((item) => item !== id));
    }
    setEditingId(null);
  };

  const clearCompleted = () => {
    setTodos((prev) => prev.filter((todo) => !todo.completed));
  };

  const todayStr = formatLocalDate(new Date());

  // 기간 + 카테고리 + 검색어(제목+메모)가 적용된 목록
  const periodAndSearchFiltered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return todos.filter((todo) => {
      const matchesCategory =
        filterCategory === 'all' || todo.category === filterCategory;

      const matchesSearch =
        todo.title.toLowerCase().includes(q) ||
        (todo.memo && todo.memo.toLowerCase().includes(q));

      let matchesDate = true;
      const itemDate = todo.dueDate || '';

      if (datePreset === 'overdue') {
        matchesDate = Boolean(itemDate && itemDate < todayStr && !todo.completed);
      } else if (datePreset === 'today_overdue') {
        matchesDate = isTodoTodayOrOverdue(todo, todayStr);
      } else if (datePreset === 'upcoming') {
        matchesDate = isTodoUpcomingAfterToday(todo, todayStr);
      } else {
        matchesDate = doesTodoMatchDateRange(todo, startDate, endDate);
      }

      return matchesCategory && matchesSearch && matchesDate;
    });
  }, [todos, filterCategory, searchQuery, datePreset, startDate, endDate, todayStr]);

  // 최종 표시 목록
  const filteredTodos = useMemo(() => {
    return periodAndSearchFiltered.filter((todo) => {
      return (
        filterStatus === 'all' ||
        (filterStatus === 'active' && !todo.completed) ||
        (filterStatus === 'completed' && todo.completed)
      );
    });
  }, [periodAndSearchFiltered, filterStatus]);

  // 엑셀(CSV) 내보내기 (2페이지에 표시된 할 일 목록만 변환, UTF-8 BOM 적용으로 엑셀에서 한글 깨짐 완벽 방지)
  const handleExportExcel = () => {
    const targetList = filteredTodos;
    if (targetList.length === 0) {
      addToast('📊 내보낼 항목 없음', '현재 두 번째 페이지에 표시된 할 일이 없습니다.');
      return;
    }

    const headers = [
      '번호',
      '상태',
      '할 일 제목',
      '카테고리',
      '우선순위',
      '반복 설정',
      '마감일',
      '알림 시간',
      '상세 메모',
      '등록일시',
    ];

    const escapeCsv = (val) => {
      const str = val === null || val === undefined ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = targetList.map((todo, idx) => {
      const catLabel =
        (CATEGORIES.find((c) => c.id === todo.category) || CATEGORIES[0]).label;
      const priLabel =
        (PRIORITIES.find((p) => p.id === todo.priority) || PRIORITIES[1]).label;
      const repeatLabel = getRepeatBadgeText(todo) || '반복 안함';
      const createdDate = todo.createdAt
        ? new Date(todo.createdAt).toLocaleString('ko-KR')
        : '';

      return [
        idx + 1,
        todo.completed ? '완료' : '진행중',
        todo.title,
        catLabel,
        priLabel,
        repeatLabel,
        todo.dueDate || '-',
        todo.reminderTime || '-',
        todo.memo || '',
        createdDate,
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `상혁이의할일_목록_${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addToast(
      '📊 엑셀 파일 내보내기 완료',
      `두 번째 페이지의 할 일 목록(총 ${targetList.length}건)이 엑셀(CSV) 파일로 저장되었습니다.`
    );
  };

  // 상단 전체 통계 및 오늘/기한지남 요약
  const stats = useMemo(() => {
    const total = todos.length;
    const completed = todos.filter((t) => t.completed).length;
    const active = total - completed;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
    const dueTodayCount = todos.filter(
      (t) => !t.completed && t.dueDate === todayStr
    ).length;
    const overdueCount = todos.filter(
      (t) => !t.completed && t.dueDate && t.dueDate < todayStr
    ).length;
    const todayOrOverdueCount = todos.filter((t) =>
      isTodoTodayOrOverdue(t, todayStr)
    ).length;
    const upcomingCount = todos.filter((t) =>
      isTodoUpcomingAfterToday(t, todayStr)
    ).length;
    return {
      total,
      completed,
      active,
      percent,
      dueTodayCount,
      overdueCount,
      todayOrOverdueCount,
      upcomingCount,
    };
  }, [todos, todayStr]);

  const filteredCounts = useMemo(() => {
    const total = periodAndSearchFiltered.length;
    const completed = periodAndSearchFiltered.filter((t) => t.completed).length;
    const active = total - completed;
    return { total, active, completed };
  }, [periodAndSearchFiltered]);

  // 버전 2: 카테고리별 할 일 갯수 및 달성률 + 도넛 차트 그라데이션 계산
  const categoryStats = useMemo(() => {
    const list = CATEGORIES.map((cat) => {
      const items = todos.filter((t) => t.category === cat.id);
      const total = items.length;
      const completed = items.filter((t) => t.completed).length;
      const active = total - completed;
      const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
      return { ...cat, total, completed, active, percent };
    });

    const totalAll = todos.length;
    let gradient = 'conic-gradient(#e2e8f0 0% 100%)';
    if (totalAll > 0) {
      let acc = 0;
      const stops = [];
      list.forEach((c) => {
        if (c.total > 0) {
          const share = (c.total / totalAll) * 100;
          const next = acc + share;
          stops.push(`${c.color} ${acc.toFixed(1)}% ${next.toFixed(1)}%`);
          acc = next;
        }
      });
      if (stops.length > 0) {
        gradient = `conic-gradient(${stops.join(', ')})`;
      }
    }

    return { list, gradient };
  }, [todos]);

  // 버전 2: 일자별 완료 / 할 일 현황 (예: 11/1(일) -> 완료/할일 3 / 5)
  const dailyMatrix = useMemo(() => {
    const base = new Date();
    const days = [];
    for (let i = -2 + dayOffset; i <= 4 + dayOffset; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const dateStr = formatLocalDate(d);
      const label = formatMonthDayDow(d);
      const dayTodos = todos.filter((t) => doesTodoApplyToDate(t, dateStr));
      const total = dayTodos.length;
      const completed = dayTodos.filter((t) => t.completed).length;
      const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
      days.push({
        dateStr,
        label,
        total,
        completed,
        percent,
        isToday: dateStr === todayStr,
      });
    }
    return days;
  }, [todos, dayOffset, todayStr]);

  const currentCuration = CURATION_DATA[curationIdx % CURATION_DATA.length];

  const openListForCategory = (catId) => {
    setFilterCategory(catId);
    setFilterStatus('all');
    resetDateFilter();
    setActivePage('list');
  };

  const openListForDate = (targetDateStr) => {
    setFilterCategory('all');
    setFilterStatus('all');
    setStartDate(targetDateStr);
    setEndDate(targetDateStr);
    setDatePreset(targetDateStr === todayStr ? 'today' : 'custom');
    setActivePage('list');
  };

  const openListForTodayAndOverdue = () => {
    setFilterCategory('all');
    setFilterStatus('all');
    setDatePreset('today_overdue');
    setStartDate('');
    setEndDate(todayStr);
    setActivePage('list');
  };

  const openListForUpcomingAfterToday = () => {
    const tomorrowStr = formatOffsetDate(1);
    setFilterCategory('all');
    setFilterStatus('all');
    setDatePreset('upcoming');
    setStartDate(tomorrowStr);
    setEndDate('');
    setActivePage('list');
  };

  const openListForAll = () => {
    setFilterCategory('all');
    setFilterStatus('all');
    resetDateFilter();
    setActivePage('list');
  };

  // 현재 화면에 보이는 진행 중(미완료) 할 일 목록
  const visibleActiveTodos = useMemo(() => {
    return filteredTodos.filter((t) => !t.completed);
  }, [filteredTodos]);

  const isAllVisibleActiveSelected =
    visibleActiveTodos.length > 0 &&
    visibleActiveTodos.every((t) => selectedGcalIds.includes(t.id));

  const toggleGcalSelect = (id) => {
    setSelectedGcalIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllActiveForGcal = () => {
    if (visibleActiveTodos.length === 0) {
      addToast('📅 선택 가능한 진행 중 할 일 없음', '현재 필터에 진행 중인 할 일이 없습니다.');
      return;
    }
    if (isAllVisibleActiveSelected) {
      const visibleIds = new Set(visibleActiveTodos.map((t) => t.id));
      setSelectedGcalIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedGcalIds, ...visibleActiveTodos.map((t) => t.id)]);
      setSelectedGcalIds(Array.from(merged));
    }
  };

  const openSingleGcal = (todo) => {
    const url = buildGoogleCalendarUrl(todo);
    window.open(url, '_blank', 'noopener,noreferrer');
    setOpenedGcalIds((prev) => (prev.includes(todo.id) ? prev : [...prev, todo.id]));
    addToast(
      '📅 구글 캘린더 일정 등록 창 열림',
      `'${todo.title}' 일정이 구글 캘린더에 자동 입력되었습니다. [저장]만 누르시면 등록됩니다.`
    );
  };

  const handleRegisterSelectedToGcal = () => {
    const selectedTodos = todos.filter((t) => selectedGcalIds.includes(t.id) && !t.completed);
    if (selectedTodos.length === 0) {
      addToast(
        '📅 할 일을 먼저 선택해 주세요',
        '진행 중인 할 일 좌측의 [📅 선택] 버튼이나 상단 [진행 중인 할 일 전체 선택]을 눌러주세요.'
      );
      return;
    }

    if (selectedTodos.length === 1) {
      openSingleGcal(selectedTodos[0]);
      return;
    }

    // 여러 개 선택한 경우: 첫 번째 일정은 즉시 새 창으로 열고, 전체 선택 목록 모달도 띄워 팝업 차단 없이 모두 등록 가능하게 지원
    openSingleGcal(selectedTodos[0]);
    setGcalModalTodos(selectedTodos);
  };

  const handleDownloadSelectedIcs = (targetList) => {
    const listToExport =
      Array.isArray(targetList) && targetList.length > 0
        ? targetList
        : todos.filter((t) => selectedGcalIds.includes(t.id) && !t.completed);

    if (listToExport.length === 0) {
      addToast('📅 내보낼 할 일을 선택해 주세요', '진행 중인 할 일을 1개 이상 선택해 주세요.');
      return;
    }

    const icsContent = buildIcsFileContent(listToExport);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `상혁이의할일_구글캘린더일괄등록_${todayStr}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addToast(
      '📥 구글 캘린더 일괄 등록 파일(.ics) 저장 완료',
      `총 ${listToExport.length}건의 할 일이 담긴 .ics 파일이 다운로드되었습니다. 구글 캘린더 [가져오기]에서 한 번에 등록할 수 있습니다.`
    );
  };

  const tomorrowStr = useMemo(() => formatOffsetDate(1), [todayStr]);

  // 📌 위젯 전용 데이터: 1. 기한지남 -> 2. 오늘할일 -> 3. 내일할일 순서 정렬
  const widgetData = useMemo(() => {
    const priOrder = { high: 0, medium: 1, low: 2 };
    const sortList = (arr, isOverdueSec = false) => {
      return [...arr].sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (isOverdueSec) {
          const da = a.dueDate || '';
          const db = b.dueDate || '';
          if (da !== db) return da.localeCompare(db);
        }
        const pa = priOrder[a.priority] ?? 1;
        const pb = priOrder[b.priority] ?? 1;
        if (pa !== pb) return pa - pb;
        const ta = a.reminderTime || '99:99';
        const tb = b.reminderTime || '99:99';
        return ta.localeCompare(tb);
      });
    };

    const overdueRaw = todos.filter(
      (t) => !t.completed && t.dueDate && t.dueDate < todayStr
    );
    const overdueIds = new Set(overdueRaw.map((t) => t.id));

    const todayRaw = todos.filter((t) => {
      if (overdueIds.has(t.id)) return false;
      if (widgetHideCompleted && t.completed) return false;
      return doesTodoApplyToDate(t, todayStr);
    });

    const tomorrowRaw = todos.filter((t) => {
      if (overdueIds.has(t.id)) return false;
      if (widgetHideCompleted && t.completed) return false;
      return doesTodoApplyToDate(t, tomorrowStr);
    });

    const overdueList = sortList(overdueRaw, true);
    const todayList = sortList(todayRaw, false);
    const tomorrowList = sortList(tomorrowRaw, false);

    return {
      overdueList,
      todayList,
      tomorrowList,
      totalCount: overdueList.length + todayList.length + tomorrowList.length,
    };
  }, [todos, todayStr, tomorrowStr, widgetHideCompleted]);

  // 위젯 할 일 목록 위에서 아래로 자동 스크롤 타이머 (마우스 올리면 일시정지, 수동 스크롤 완벽 지원)
  useEffect(() => {
    if (!widgetAutoScroll) return;

    const pauseCounters = new Map();
    const stepPx = widgetScrollSpeed === 2 ? 1.6 : 0.9;

    const timer = setInterval(() => {
      const targets = [
        { el: dashWidgetScrollRef.current, hovered: isDashWidgetHovered, key: 'dash' },
        { el: floatWidgetScrollRef.current, hovered: isFloatWidgetHovered, key: 'float' },
        { el: soloWidgetScrollRef.current, hovered: isSoloWidgetHovered, key: 'solo' },
      ];

      targets.forEach(({ el, hovered, key }) => {
        if (!el || hovered) return;
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (maxScroll <= 4) return;

        const state = pauseCounters.get(key) || { waitTicks: 0, pos: el.scrollTop };
        if (state.waitTicks > 0) {
          state.waitTicks -= 1;
          pauseCounters.set(key, state);
          return;
        }

        // 사용자가 수동으로 스크롤 위치를 바꾼 경우 동기화
        if (Math.abs(el.scrollTop - state.pos) > 8) {
          state.pos = el.scrollTop;
        }

        if (el.scrollTop >= maxScroll - 2) {
          // 맨 아래 도달 시 잠시 대기 후 맨 위(기한지남)로 이동하여 다시 위에서 아래로 스크롤
          el.scrollTo({ top: 0, behavior: 'smooth' });
          state.pos = 0;
          state.waitTicks = 42;
          pauseCounters.set(key, state);
        } else {
          state.pos += stepPx;
          el.scrollTop = state.pos;
          if (el.scrollTop >= maxScroll - 2) {
            state.waitTicks = 38;
          }
          pauseCounters.set(key, state);
        }
      });
    }, 40);

    return () => clearInterval(timer);
  }, [
    widgetAutoScroll,
    widgetScrollSpeed,
    isDashWidgetHovered,
    isFloatWidgetHovered,
    isSoloWidgetHovered,
    widgetData.totalCount,
    floatingWidgetOpen,
    isWidgetWindowMode,
    activePage,
  ]);

  const scrollWidgetToSection = (scrollRef, secKey) => {
    const container = scrollRef.current;
    if (!container) return;
    const target = container.querySelector(`[data-widget-sec="${secKey}"]`);
    if (target) {
      const offsetTop = target.offsetTop - container.offsetTop - 6;
      container.scrollTo({ top: Math.max(0, offsetTop), behavior: 'smooth' });
    }
  };

  const scrollWidgetEdge = (scrollRef, toBottom) => {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTo({
      top: toBottom ? container.scrollHeight : 0,
      behavior: 'smooth',
    });
  };

  const handleWidgetQuickAdd = (e) => {
    e.preventDefault();
    const trimmed = widgetQuickTitle.trim();
    if (!trimmed) return;
    const targetDateStr = widgetQuickTarget === 'tomorrow' ? tomorrowStr : todayStr;
    const newId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const newTodo = {
      id: newId,
      title: trimmed,
      memo: '',
      category: 'work',
      priority: 'medium',
      repeatType: 'none',
      repeatDay: 3,
      repeatStartDate: todayStr,
      dueDate: targetDateStr,
      reminderTime: '',
      completed: false,
      createdAt: Date.now(),
    };
    setTodos((prev) => [newTodo, ...prev]);
    setWidgetQuickTitle('');
    addToast(
      '📌 위젯에서 할 일 추가 완료',
      `'${trimmed}' 항목이 [${widgetQuickTarget === 'tomorrow' ? '내일 할 일' : '오늘 할 일'}]에 등록되었습니다.`
    );
  };

  const handleOpenDesktopWidget = async () => {
    if (bgServiceActive) {
      try {
        await fetch('/api/open-widget', { method: 'POST' });
        addToast(
          '📌 바탕화면 할 일 위젯 열림',
          '윈도우 바탕화면 우측에 고정 가능한 할 일 위젯 창이 열렸습니다.'
        );
        return;
      } catch {
        // fallback below
      }
    }

    try {
      const url = new URL(window.location.href);
      url.searchParams.set('widget', '1');
      const leftPos = Math.max(20, (window.screen.availWidth || 1280) - 430);
      const win = window.open(
        url.toString(),
        'SanghyukTodoWidgetWindow',
        `width=400,height=660,left=${leftPos},top=60,resizable=yes,scrollbars=yes`
      );
      if (win) {
        win.focus();
        addToast(
          '📌 독립 위젯 창 열림',
          '기한지남 → 오늘할일 → 내일할일 순으로 스크롤되는 전용 위젯 창이 열렸습니다.'
        );
      } else {
        setFloatingWidgetOpen(true);
        addToast(
          '📌 플로팅 위젯 활성화',
          '우측 하단에 할 일 스크롤 위젯이 열렸습니다.'
        );
      }
    } catch {
      setFloatingWidgetOpen(true);
    }
  };

  const renderWidgetItemCard = (todo, sectionType) => {
    const catObj = CATEGORIES.find((c) => c.id === todo.category) || CATEGORIES[0];
    const priObj = PRIORITIES.find((p) => p.id === todo.priority) || PRIORITIES[1];
    const repeatLabel = getRepeatBadgeText(todo);
    const overdueDays =
      sectionType === 'overdue' && todo.dueDate
        ? getDaysDiff(todo.dueDate, todayStr)
        : 0;

    return (
      <div
        key={`${sectionType}_${todo.id}`}
        className={`widget-todo-card ${sectionType}-card ${
          todo.completed ? 'completed' : ''
        }`}
      >
        <label className="widget-check-wrap" title="완료 체크/해제">
          <input
            type="checkbox"
            checked={todo.completed}
            onChange={() => toggleTodo(todo.id)}
          />
        </label>

        <div className="widget-todo-main">
          <div className="widget-todo-title-line">
            {sectionType === 'overdue' && (
              <span className="widget-sec-tag overdue">
                🚨 기한지남{overdueDays > 0 ? ` D+${overdueDays}` : ''}
              </span>
            )}
            {sectionType === 'today' && (
              <span className="widget-sec-tag today">🔥 오늘할일</span>
            )}
            {sectionType === 'tomorrow' && (
              <span className="widget-sec-tag tomorrow">📅 내일할일</span>
            )}
            <span
              className="widget-todo-title"
              onClick={() => {
                if (isWidgetWindowMode) {
                  setIsWidgetWindowMode(false);
                }
                startEditing(todo);
                setActivePage('list');
              }}
              title="클릭하여 상세 보기 및 수정"
            >
              {todo.title}
            </span>
          </div>

          <div className="widget-todo-meta">
            <span
              className="widget-cat-pill"
              style={{ color: catObj.color, backgroundColor: catObj.bg }}
            >
              {catObj.label}
            </span>
            <span className="widget-pri-pill">
              <span
                className="priority-dot"
                style={{ backgroundColor: priObj.badgeColor }}
              />
              {priObj.label}
            </span>
            {todo.dueDate && (
              <span className={`widget-date-text ${sectionType === 'overdue' ? 'overdue' : ''}`}>
                📅 {todo.dueDate}
              </span>
            )}
            {todo.reminderTime && (
              <span className="widget-time-pill">⏰ {todo.reminderTime}</span>
            )}
            {repeatLabel && <span className="widget-repeat-pill">🔁 {repeatLabel}</span>}
          </div>

          {todo.memo && todo.memo.trim() && (
            <div className="widget-todo-memo">{todo.memo.trim()}</div>
          )}
        </div>
      </div>
    );
  };

  const renderTodoWidgetBox = ({
    scrollRef,
    isHovered,
    setIsHovered,
    variant = 'dashboard',
  }) => {
    return (
      <div
        className={`todo-widget-box variant-${variant}`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* 위젯 상단 헤더 */}
        <div className="todo-widget-header">
          <div className="todo-widget-title-wrap">
            <span className="todo-widget-icon">📌</span>
            <div>
              <div className="todo-widget-title">
                할 일 스크롤 위젯
                <span className="todo-widget-order-badge">
                  기한지남 → 오늘할일 → 내일할일
                </span>
              </div>
              <div className="todo-widget-subtitle">
                위에서 아래로 순서대로 표시되며 마우스 휠 또는 자동 스크롤로 확인합니다
              </div>
            </div>
          </div>

          <div className="todo-widget-header-actions">
            <button
              type="button"
              className={`widget-ctrl-btn ${widgetAutoScroll ? 'active' : ''}`}
              onClick={() => setWidgetAutoScroll((prev) => !prev)}
              title="위에서 아래로 자동 스크롤 켜기/끄기 (마우스를 올리면 일시정지됩니다)"
            >
              {widgetAutoScroll
                ? isHovered
                  ? '⏸ 마우스 올림(정지)'
                  : '🔄 자동스크롤 ON'
                : '▶️ 자동스크롤 OFF'}
            </button>

            {widgetAutoScroll && (
              <button
                type="button"
                className="widget-ctrl-btn"
                onClick={() => setWidgetScrollSpeed((prev) => (prev === 1 ? 2 : 1))}
                title="스크롤 속도 전환 (보통 / 빠름)"
              >
                ⚡ {widgetScrollSpeed === 2 ? '빠름' : '보통'}
              </button>
            )}

            <button
              type="button"
              className={`widget-ctrl-btn ${widgetHideCompleted ? 'active' : ''}`}
              onClick={() => setWidgetHideCompleted((prev) => !prev)}
              title="완료된 할 일 숨기기/표시"
            >
              {widgetHideCompleted ? '👁️ 미완료만' : '✅ 완료포함'}
            </button>

            {variant === 'dashboard' && (
              <>
                <button
                  type="button"
                  className="widget-ctrl-btn popout"
                  onClick={() => setFloatingWidgetOpen((prev) => !prev)}
                  title="우측 하단 고정 플로팅 미니 위젯 열기/닫기"
                >
                  📌 {floatingWidgetOpen ? '플로팅 닫기' : '우측 고정 위젯'}
                </button>
                <button
                  type="button"
                  className="widget-ctrl-btn popout-win"
                  onClick={handleOpenDesktopWidget}
                  title="바탕화면에 별도 위젯 창으로 띄우기"
                >
                  🗗 바탕화면 위젯 창 띄우기
                </button>
              </>
            )}

            {variant === 'floating' && (
              <>
                <button
                  type="button"
                  className="widget-ctrl-btn popout-win"
                  onClick={handleOpenDesktopWidget}
                  title="바탕화면 별도 창으로 띄우기"
                >
                  🗗 창 분리
                </button>
                <button
                  type="button"
                  className="widget-ctrl-btn close"
                  onClick={() => setFloatingWidgetOpen(false)}
                  title="플로팅 위젯 닫기"
                >
                  ✕
                </button>
              </>
            )}

            {variant === 'standalone' && (
              <>
                <button
                  type="button"
                  className="widget-ctrl-btn"
                  onClick={() => setDarkMode((prev) => !prev)}
                  title="다크 모드 전환"
                >
                  {darkMode ? '☀️' : '🌙'}
                </button>
                <button
                  type="button"
                  className="widget-ctrl-btn popout"
                  onClick={() => {
                    try {
                      const url = new URL(window.location.href);
                      url.searchParams.delete('widget');
                      window.history.replaceState({}, '', url.toString());
                    } catch {}
                    setIsWidgetWindowMode(false);
                  }}
                  title="전체 할 일 관리 화면으로 전환"
                >
                  🏠 전체 화면 보기
                </button>
              </>
            )}
          </div>
        </div>

        {/* 기한지남 -> 오늘할일 -> 내일할일 순서 탭 (클릭 시 해당 구간으로 즉시 스크롤) */}
        <div className="widget-order-nav">
          <button
            type="button"
            className="widget-order-pill overdue"
            onClick={() => scrollWidgetToSection(scrollRef, 'overdue')}
            title="클릭하여 [1. 기한 지남] 위치로 스크롤"
          >
            <span>🚨 1. 기한 지남</span>
            <strong>{widgetData.overdueList.length}건</strong>
          </button>
          <span className="widget-order-arrow">▼</span>
          <button
            type="button"
            className="widget-order-pill today"
            onClick={() => scrollWidgetToSection(scrollRef, 'today')}
            title="클릭하여 [2. 오늘 할 일] 위치로 스크롤"
          >
            <span>🔥 2. 오늘 할 일</span>
            <strong>{widgetData.todayList.length}건</strong>
          </button>
          <span className="widget-order-arrow">▼</span>
          <button
            type="button"
            className="widget-order-pill tomorrow"
            onClick={() => scrollWidgetToSection(scrollRef, 'tomorrow')}
            title="클릭하여 [3. 내일 할 일] 위치로 스크롤"
          >
            <span>📅 3. 내일 할 일</span>
            <strong>{widgetData.tomorrowList.length}건</strong>
          </button>

          <div className="widget-scroll-updown">
            <button
              type="button"
              className="widget-updown-btn"
              onClick={() => scrollWidgetEdge(scrollRef, false)}
              title="맨 위(기한지남)로 스크롤"
            >
              ▲ 맨위
            </button>
            <button
              type="button"
              className="widget-updown-btn"
              onClick={() => scrollWidgetEdge(scrollRef, true)}
              title="맨 아래(내일할일)로 스크롤"
            >
              ▼ 맨아래
            </button>
          </div>
        </div>

        {/* 위젯 내 빠른 할 일 추가 바 */}
        <form className="widget-quick-add" onSubmit={handleWidgetQuickAdd}>
          <select
            className="widget-quick-select"
            value={widgetQuickTarget}
            onChange={(e) => setWidgetQuickTarget(e.target.value)}
            title="등록할 날짜 선택 (오늘 / 내일)"
          >
            <option value="today">🔥 오늘 할 일</option>
            <option value="tomorrow">📅 내일 할 일</option>
          </select>
          <input
            type="text"
            className="widget-quick-input"
            placeholder="위젯에서 할 일 빠른 등록..."
            value={widgetQuickTitle}
            onChange={(e) => setWidgetQuickTitle(e.target.value)}
          />
          <button type="submit" className="widget-quick-btn">
            + 추가
          </button>
        </form>

        {/* 위에서 아래로 스크롤되는 할 일 뷰포트 (1. 기한지남 -> 2. 오늘할일 -> 3. 내일할일) */}
        <div className="widget-scroll-viewport" ref={scrollRef}>
          {/* 1. 기한 지남 섹션 */}
          <div className="widget-section-block overdue" data-widget-sec="overdue">
            <div className="widget-section-banner overdue">
              <span>🚨 1. 기한 지남 (마감 경과 미완료)</span>
              <span className="widget-sec-count">{widgetData.overdueList.length}건</span>
            </div>
            {widgetData.overdueList.length === 0 ? (
              <div className="widget-empty-row">
                🎉 기한이 지난 미완료 할 일이 없습니다.
              </div>
            ) : (
              <div className="widget-items-stack">
                {widgetData.overdueList.map((todo) =>
                  renderWidgetItemCard(todo, 'overdue')
                )}
              </div>
            )}
          </div>

          {/* 2. 오늘 할 일 섹션 */}
          <div className="widget-section-block today" data-widget-sec="today">
            <div className="widget-section-banner today">
              <span>🔥 2. 오늘 할 일 ({todayStr})</span>
              <span className="widget-sec-count">{widgetData.todayList.length}건</span>
            </div>
            {widgetData.todayList.length === 0 ? (
              <div className="widget-empty-row">
                ✨ 오늘 예정된 할 일이 없습니다.
              </div>
            ) : (
              <div className="widget-items-stack">
                {widgetData.todayList.map((todo) =>
                  renderWidgetItemCard(todo, 'today')
                )}
              </div>
            )}
          </div>

          {/* 3. 내일 할 일 섹션 */}
          <div className="widget-section-block tomorrow" data-widget-sec="tomorrow">
            <div className="widget-section-banner tomorrow">
              <span>📅 3. 내일 할 일 ({tomorrowStr})</span>
              <span className="widget-sec-count">{widgetData.tomorrowList.length}건</span>
            </div>
            {widgetData.tomorrowList.length === 0 ? (
              <div className="widget-empty-row">
                🌱 내일 예정된 할 일이 없습니다.
              </div>
            ) : (
              <div className="widget-items-stack">
                {widgetData.tomorrowList.map((todo) =>
                  renderWidgetItemCard(todo, 'tomorrow')
                )}
              </div>
            )}
          </div>

          <div className="widget-scroll-bottom-spacer">
            ▲ 기한지남 · 오늘할일 · 내일할일 끝 (위에서 아래로 순환 스크롤) ▲
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`app-wrapper ${darkMode ? 'dark-mode' : ''} ${
        isWidgetWindowMode ? 'widget-window-mode' : ''
      }`}
    >
      {isWidgetWindowMode ? (
        <div className="standalone-widget-shell">
          {renderTodoWidgetBox({
            scrollRef: soloWidgetScrollRef,
            isHovered: isSoloWidgetHovered,
            setIsHovered: setIsSoloWidgetHovered,
            variant: 'standalone',
          })}
        </div>
      ) : (
        <div className="todo-container">
          {activePage === 'dashboard' ? (
            <>
              {/* 상단 유틸리티 바: 다크모드, 알림, 윈도우 시작 시 자동 실행, 바탕화면 위젯 */}
              <div className="top-utility-bar">
                <div className="utility-left">
                  <span className="eyebrow">ECIS CONSMETIC</span>
                  <button
                    type="button"
                    className={`util-btn ${notifyEnabled ? 'active-notify' : ''}`}
                    onClick={handleToggleNotify}
                    title="할 일 시간 알림 켜기/끄기"
                  >
                    {notifyEnabled ? '🔔 알림 켜짐' : '🔕 알림 꺼짐'}
                  </button>
                  <button
                    type="button"
                    className={`util-btn startup-btn ${startupEnabled ? 'active-startup' : ''}`}
                    onClick={handleToggleStartup}
                    title="윈도우 부팅 시 백그라운드로 자동 실행되도록 설정합니다"
                  >
                    {startupEnabled ? '🚀 윈도우 시작 시 실행 켜짐' : '⚪ 윈도우 시작 시 실행'}
                  </button>
                  <button
                    type="button"
                    className="util-btn widget-popout-top-btn"
                    onClick={handleOpenDesktopWidget}
                    title="보라색 표시된 독립 윈도우 위젯 창을 띄웁니다 (항상 위 고정 & 자동 스크롤)"
                  >
                    📌 바탕화면 위젯 열기
                  </button>
                </div>

                <div className="utility-right">
                  <button
                    type="button"
                    className="util-btn theme-btn"
                    onClick={() => setDarkMode((prev) => !prev)}
                    title="다크 모드 / 라이트 모드 전환"
                  >
                    {darkMode ? '☀️ 라이트 모드' : '🌙 다크 모드'}
                  </button>
                </div>
              </div>

            {/* 스마트 브리핑 알림 배너 */}
            {(stats.dueTodayCount > 0 || stats.overdueCount > 0) && (
              <div className="reminder-banner">
                <div className="reminder-banner-text">
                  <span>💡</span>
                  <span>
                    오늘 마감할 일 <strong>{stats.dueTodayCount}건</strong>
                    {stats.overdueCount > 0 && (
                      <>
                        , 기한이 지난 할 일 <strong>{stats.overdueCount}건</strong>
                      </>
                    )}
                    이 있습니다.
                  </span>
                </div>
                <div className="reminder-banner-actions">
                  {stats.dueTodayCount > 0 && (
                    <button
                      type="button"
                      className="reminder-banner-btn"
                      onClick={() => handlePresetChange('today')}
                    >
                      오늘 할 일 보기
                    </button>
                  )}
                  {stats.overdueCount > 0 && (
                    <button
                      type="button"
                      className="reminder-banner-btn"
                      onClick={() => handlePresetChange('overdue')}
                    >
                      기한 지남 보기
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Header & Progress */}
            <header className="todo-header">
              <div>
                <h1>상혁이의 할 일 <span style={{ fontSize: '14px', fontWeight: 800, color: '#4f46e5', background: '#eef2ff', padding: '3px 9px', borderRadius: '999px', verticalAlign: 'middle' }}>v2.0</span></h1>
                <p className="subtitle">
                  {'중요한 일에 집중하고 성취감을 기록하세요 .\n정한 날짜까지 끝내고, 뿌듯함을 남기세요'}
                </p>
              </div>
              <div className="progress-card">
                <div className="progress-info">
                  <span className="progress-label">전체 달성률</span>
                  <span className="progress-value">{stats.percent}%</span>
                </div>
                <div className="progress-bar-bg">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${stats.percent}%` }}
                  />
                </div>
                <div className="progress-counts">
                  <span>남은 할 일 {stats.active}개</span>
                  <span>완료 {stats.completed}개</span>
                </div>
              </div>
            </header>

            {/* 버전 2: 페이지 전환 네비게이션 바 (1페이지: 등록/차트/일자별현황 <-> 2페이지: 오늘·기한지남 / 2일 이후 할일 보기) */}
            <div className="page-nav-bar">
              <div className="page-nav-tabs">
                <button
                  type="button"
                  className={`page-tab-btn ${activePage === 'dashboard' ? 'active' : ''}`}
                  onClick={() => setActivePage('dashboard')}
                >
                  🏠 첫 번째 페이지 (할 일 등록 · 차트 · 일자별 현황)
                </button>
                <div className="page-tab-target-wrap">
                  <div
                    className="finger-point-cue"
                    onClick={openListForTodayAndOverdue}
                    title="클릭하여 오늘 할 일과 기한이 지난 할 일 목록 보기"
                  >
                    <span className="finger-point-badge">할 일 목록은 여기 클릭!</span>
                    <span className="finger-point-icon">👇</span>
                  </div>
                  <button
                    type="button"
                    className={`page-tab-btn ${activePage === 'list' ? 'active' : ''}`}
                    onClick={openListForTodayAndOverdue}
                    title="오늘 할 일과 기한이 지난 할 일만 두 번째 페이지에서 보여줍니다"
                  >
                    📋 오늘·기한지남 할 일 보기 ({stats.todayOrOverdueCount}건)
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="page-QuickAction-btn"
                onClick={openListForUpcomingAfterToday}
                title="내일(오늘로부터 2일차) 이후 예정된 할 일만 두 번째 페이지에서 보여줍니다"
              >
                📅 2일 이후 할 일 보기 ({stats.upcomingCount}건) →
              </button>
            </div>

            {/* 1. 할 일 등록하는 칸 (원래대로 대시보드 바로 상단에 깔끔하게 배치) */}
            <form className="todo-form" onSubmit={handleAddTodo}>
              <div className="v2-section-header" style={{ marginBottom: '12px' }}>
                <div className="v2-section-title">
                  <span>✍️ 새로운 할 일 등록</span>
                </div>
                <button
                  type="button"
                  className="page-QuickAction-btn"
                  style={{ padding: '6px 13px', fontSize: '12.5px' }}
                  onClick={openListForAll}
                >
                  📋 등록된 할 일 목록 보기 ({stats.total}건) →
                </button>
              </div>

              <div className="form-main-row">
                <input
                  type="text"
                  className="todo-input"
                  placeholder="새로운 할 일을 입력하세요..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <button type="submit" className="add-btn">
                  추가하기
                </button>
              </div>

              <div className="form-options-row">
                <div className="option-group">
                  <label>카테고리</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="option-group">
                  <label>우선순위</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    {PRIORITIES.map((pri) => (
                      <option key={pri.id} value={pri.id}>
                        {pri.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="option-group">
                  <label>🔁 반복</label>
                  <select
                    value={repeatType}
                    onChange={(e) => setRepeatType(e.target.value)}
                    title="반복 주기 설정 (매일, 매주 요일 반복, 정해진 날짜까지 매일 등)"
                  >
                    {REPEAT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {repeatType === 'weekly' && (
                    <select
                      className="repeat-day-select"
                      value={repeatDay}
                      onChange={(e) => setRepeatDay(Number(e.target.value))}
                      title="매주 반복할 요일 선택"
                    >
                      {DOW_KR.map((dLabel, idx) => (
                        <option key={idx} value={idx}>
                          {dLabel}요일마다
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="option-group">
                  <label>{repeatType === 'until_date' ? '정해진 날짜(까지)' : '마감일'}</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>

                <div className="option-group">
                  <label>⏰ 알림시간</label>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    title="지정한 시간에 알림이 울립니다"
                  />
                </div>

                <button
                  type="button"
                  className={`memo-toggle-btn ${showMemoInput || memo ? 'active' : ''}`}
                  onClick={() => setShowMemoInput((prev) => !prev)}
                >
                  📝 {showMemoInput ? '메모 닫기' : '상세 메모 추가'}
                </button>
              </div>

              {(showMemoInput || memo) && (
                <div className="form-memo-row">
                  <textarea
                    className="todo-memo-textarea"
                    placeholder="상세 내용, 체크리스트, 참고 링크 등을 자유롭게 적어두세요..."
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                  />
                </div>
              )}
            </form>

            {/* 2. 카테고리별 할 일의 갯수와 달성률 및 꾸미기 차트 */}
            <section className="v2-section-card">
              <div className="v2-section-header">
                <div>
                  <div className="v2-section-title">
                    <span>📊 카테고리별 할 일 현황 & 달성률 차트</span>
                  </div>
                  <div className="v2-section-sub">
                    각 카테고리 카드를 클릭하면 해당 카테고리의 할 일 목록 페이지로 이동합니다.
                  </div>
                </div>
              </div>

              <div className="category-chart-layout">
                <div className="donut-chart-box">
                  <div
                    className="donut-ring"
                    style={{ background: categoryStats.gradient }}
                  >
                    <div className="donut-hole">
                      <span className="donut-percent">{stats.percent}%</span>
                      <span className="donut-caption">전체 달성률</span>
                    </div>
                  </div>
                  <div className="donut-legend-text">
                    완료 {stats.completed} / 전체 {stats.total}건
                  </div>
                </div>

                <div className="category-cards-grid">
                  {categoryStats.list.map((cat) => (
                    <div
                      key={cat.id}
                      className="cat-stat-card"
                      onClick={() => openListForCategory(cat.id)}
                      title={`${cat.label} 카테고리 할 일 목록 보기`}
                    >
                      <div className="cat-stat-top">
                        <span
                          className="cat-stat-badge"
                          style={{ color: cat.color, backgroundColor: cat.bg }}
                        >
                          {cat.label}
                        </span>
                        <span className="cat-stat-rate">{cat.percent}%</span>
                      </div>
                      <div className="cat-stat-counts">
                        <span>완료 / 할일 : <strong>{cat.completed} / {cat.total}</strong>건</span>
                        <span>남은 일 {cat.active}건</span>
                      </div>
                      <div className="cat-mini-bar-bg">
                        <div
                          className="cat-mini-bar-fill"
                          style={{
                            width: `${cat.percent}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 3. 일자별 해야 할 일의 갯수와 완료한 갯수 표 */}
            <section className="v2-section-card">
              <div className="v2-section-header">
                <div>
                  <div className="v2-section-title">
                    <span>📅 일자별 완료 / 할 일 현황</span>
                  </div>
                  <div className="v2-section-sub">
                    날짜나 숫자를 클릭하면 해당 일자의 할 일 목록을 바로 조회합니다.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="util-btn"
                    onClick={() => setDayOffset((prev) => prev - 7)}
                  >
                    ◀ 이전 7일
                  </button>
                  <button
                    type="button"
                    className="util-btn"
                    onClick={() => setDayOffset(0)}
                  >
                    오늘 기준
                  </button>
                  <button
                    type="button"
                    className="util-btn"
                    onClick={() => setDayOffset((prev) => prev + 7)}
                  >
                    다음 7일 ▶
                  </button>
                </div>
              </div>

              <div className="daily-table-wrap">
                <table className="daily-matrix-table">
                  <thead>
                    <tr>
                      <th className="row-label-col">일자</th>
                      {dailyMatrix.map((d) => (
                        <th
                          key={d.dateStr}
                          className={`daily-col-header ${d.isToday ? 'is-today' : ''}`}
                          onClick={() => openListForDate(d.dateStr)}
                          title={`${d.dateStr} 할 일 목록 보기`}
                        >
                          <div>{d.label}</div>
                          {d.isToday && (
                            <div style={{ fontSize: '10.5px', fontWeight: 700, marginTop: '2px' }}>
                              (오늘)
                            </div>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="row-label-col">완료 / 할일</td>
                      {dailyMatrix.map((d) => (
                        <td
                          key={d.dateStr}
                          className={`daily-fraction-cell ${
                            d.total > 0 && d.completed === d.total ? 'all-done' : ''
                          }`}
                          onClick={() => openListForDate(d.dateStr)}
                          title={`${d.dateStr}: 완료 ${d.completed}건 / 할 일 ${d.total}건`}
                        >
                          <div>
                            {d.completed} / {d.total}
                          </div>
                          <div className="daily-mini-bar-wrap">
                            <div
                              className="daily-mini-bar-inner"
                              style={{
                                width: `${d.percent}%`,
                                backgroundColor:
                                  d.total > 0 && d.completed === d.total ? '#059669' : '#4f46e5',
                              }}
                            />
                          </div>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* 4. 하단 추천 명언 · 뉴스 · 상식 큐레이션 */}
            <section className="v2-section-card" style={{ marginBottom: '12px' }}>
              <div className="v2-section-header">
                <div>
                  <div className="v2-section-title">
                    <span>✨ 오늘의 추천 명언 · 트렌드 뉴스 · 생활 상식</span>
                  </div>
                  <div className="v2-section-sub">
                    하루의 동기부여와 유익한 인사이트를 확인해 보세요.
                  </div>
                </div>
                <button
                  type="button"
                  className="util-btn"
                  onClick={() => setCurationIdx((prev) => prev + 1)}
                >
                  🔄 다른 추천 보기
                </button>
              </div>

              <div className="curation-grid">
                <div className="curation-card">
                  <span className="curation-tag quote">💬 오늘의 명언</span>
                  <div className="curation-content">{currentCuration.quote.text}</div>
                  <div className="curation-sub">— {currentCuration.quote.author}</div>
                </div>

                <div className="curation-card">
                  <span className="curation-tag news">📰 트렌드 & 뉴스</span>
                  <div className="curation-content">{currentCuration.news.title}</div>
                  <div className="curation-sub">{currentCuration.news.summary}</div>
                </div>

                <div className="curation-card">
                  <span className="curation-tag knowledge">🧠 알아두면 좋은 상식</span>
                  <div className="curation-content">{currentCuration.knowledge.title}</div>
                  <div className="curation-sub">{currentCuration.knowledge.summary}</div>
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            {/* 2페이지 상단 틀고정 영역 (파란색 기준선 위쪽: 제목+버튼 한 줄 배치 & 필터/기간 조회) */}
            <div className="page2-sticky-top-pane">
              <div className="page2-top-row">
                <div className="v2-section-title">
                  <span>
                    {datePreset === 'today_overdue'
                      ? '📋 오늘 · 기한지남 할 일 목록'
                      : datePreset === 'upcoming'
                      ? '📅 2일 이후(내일~) 할 일 목록'
                      : '📋 전체 할 일 목록 및 상세 관리'}
                  </span>
                </div>
                <div className="page2-header-actions">
                  <button
                    type="button"
                    className="util-btn excel-btn"
                    onClick={handleExportExcel}
                    title="현재 두 번째 페이지의 할 일 목록을 엑셀(CSV) 파일로 변환하여 저장합니다"
                  >
                    📊 엑셀 내보내기
                  </button>
                  <div
                    className="finger-point-right-cue"
                    onClick={() => setActivePage('dashboard')}
                    title="클릭하여 첫 번째 페이지(할 일 등록 · 차트)로 이동"
                  >
                    <span className="finger-point-badge">할 일 등록은 여기!</span>
                    <span className="finger-point-right-icon">👉</span>
                  </div>
                  <button
                    type="button"
                    className="page-QuickAction-btn"
                    onClick={() => setActivePage('dashboard')}
                  >
                    ⬅️ 첫 번째 페이지(할 일 등록 · 차트)로 가기
                  </button>
                </div>
              </div>

              {/* Filters & Search */}
              <section className="filter-section" style={{ marginBottom: 0 }}>
                <div className="filter-bar">
                  <div className="status-tabs">
                    {[
                      { id: 'all', label: `전체 (${filteredCounts.total})` },
                      { id: 'active', label: `진행 중 (${filteredCounts.active})` },
                      { id: 'completed', label: `완료됨 (${filteredCounts.completed})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        className={`tab-btn ${filterStatus === tab.id ? 'active' : ''}`}
                        onClick={() => setFilterStatus(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="search-and-cat">
                    <input
                      type="search"
                      className="search-input"
                      placeholder="제목 또는 메모 검색..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <select
                      className="cat-filter-select"
                      value={filterCategory}
                      onChange={(e) => setFilterCategory(e.target.value)}
                    >
                      <option value="all">모든 카테고리</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Date Range / Period Filter Bar */}
                <div className="date-filter-bar" style={{ marginBottom: 0 }}>
                  <div className="date-presets">
                    <span className="date-filter-label">📅 기간별 조회</span>
                    {[
                      { id: 'all', label: '전체 기간' },
                      { id: 'today', label: '오늘' },
                      { id: 'tomorrow', label: '내일' },
                      { id: 'week', label: '이번 주' },
                      { id: 'month', label: '이번 달' },
                      { id: 'overdue', label: '기한 지남' },
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`preset-chip ${datePreset === preset.id ? 'active' : ''} ${
                          preset.id === 'overdue' ? 'overdue-chip' : ''
                        }`}
                        onClick={() => handlePresetChange(preset.id)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="date-range-inputs">
                    <input
                      type="date"
                      className="date-input"
                      value={startDate}
                      onChange={(e) => handleStartDateChange(e.target.value)}
                      title="시작일"
                    />
                    <span className="date-tilde">~</span>
                    <input
                      type="date"
                      className="date-input"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(e) => handleEndDateChange(e.target.value)}
                      title="종료일"
                    />
                    {(startDate || endDate || datePreset !== 'all') && (
                      <button
                        type="button"
                        className="date-reset-btn"
                        onClick={resetDateFilter}
                        title="기간 필터 초기화"
                      >
                        초기화
                      </button>
                    )}
                  </div>
                </div>

                {/* 우측 전체 메모 접기 / 전체 메모 펼치기 버튼 */}
                <div className="memo-bulk-row">
                  <button
                    type="button"
                    className={`memo-bulk-btn ${
                      todos.length > 0 && collapsedMemoIds.length >= todos.length
                        ? 'active'
                        : ''
                    }`}
                    onClick={collapseAllMemos}
                    title="모든 할 일의 상세 메모를 접습니다"
                  >
                    🔼 전체 메모접기
                  </button>
                  <button
                    type="button"
                    className={`memo-bulk-btn ${
                      collapsedMemoIds.length === 0 ? 'active' : ''
                    }`}
                    onClick={expandAllMemos}
                    title="모든 할 일의 상세 메모를 펼칩니다"
                  >
                    🔽 전체 메모펼치기
                  </button>
                </div>
              </section>
            </div>

        {/* Todo List */}
        <ul className="todo-list">
          {filteredTodos.length === 0 ? (
            <li className="empty-state">
              <p>선택한 기간이나 조건에 맞는 할 일이 없습니다.</p>
              {(startDate || endDate || datePreset !== 'all') && (
                <button
                  type="button"
                  className="empty-reset-btn"
                  onClick={resetDateFilter}
                >
                  전체 기간 보기
                </button>
              )}
            </li>
          ) : (
            filteredTodos.map((todo) => {
              const catObj =
                CATEGORIES.find((c) => c.id === todo.category) || CATEGORIES[0];
              const priObj =
                PRIORITIES.find((p) => p.id === todo.priority) || PRIORITIES[1];
              const isOverdue =
                todo.dueDate && todo.dueDate < todayStr && !todo.completed;
              const isMemoExpanded = !collapsedMemoIds.includes(todo.id);
              const hasMemo = Boolean(todo.memo && todo.memo.trim());

              return (
                <li
                  key={todo.id}
                  className={`todo-item ${todo.completed ? 'completed' : ''}`}
                >
                  <div className="todo-item-main">
                    <label
                      className="checkbox-container"
                      title="할 일 완료 체크"
                    >
                      <input
                        type="checkbox"
                        checked={todo.completed}
                        onChange={() => toggleTodo(todo.id)}
                      />
                      <span className="checkmark" />
                    </label>

                    <div className="todo-content">
                      {editingId === todo.id ? (
                        <div className="edit-box">
                          <div className="edit-row">
                            <input
                              type="text"
                              className="edit-input"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              placeholder="할 일 제목"
                              autoFocus
                            />
                            <select
                              className="edit-select"
                              value={editingCategory}
                              onChange={(e) => setEditingCategory(e.target.value)}
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                            <select
                              className="edit-select"
                              value={editingPriority}
                              onChange={(e) => setEditingPriority(e.target.value)}
                            >
                              {PRIORITIES.map((p) => (
                                <option key={p.id} value={p.id}>
                                  우선순위: {p.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="edit-row">
                            <select
                              className="edit-select"
                              value={editingRepeatType}
                              onChange={(e) => setEditingRepeatType(e.target.value)}
                              title="반복 설정"
                            >
                              {REPEAT_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  🔁 {opt.label}
                                </option>
                              ))}
                            </select>
                            {editingRepeatType === 'weekly' && (
                              <select
                                className="edit-select repeat-day-select"
                                value={editingRepeatDay}
                                onChange={(e) => setEditingRepeatDay(Number(e.target.value))}
                                title="반복 요일"
                              >
                                {DOW_KR.map((dLabel, idx) => (
                                  <option key={idx} value={idx}>
                                    {dLabel}요일마다
                                  </option>
                                ))}
                              </select>
                            )}
                            <input
                              type="date"
                              className="edit-date-input"
                              value={editingDueDate}
                              onChange={(e) => setEditingDueDate(e.target.value)}
                            />
                            <input
                              type="time"
                              className="edit-time-input"
                              value={editingReminderTime}
                              onChange={(e) => setEditingReminderTime(e.target.value)}
                              title="알림 시간"
                            />
                            <button
                              type="button"
                              className="save-btn"
                              onClick={() => saveEdit(todo.id)}
                            >
                              저장
                            </button>
                            <button
                              type="button"
                              className="cancel-btn"
                              onClick={() => setEditingId(null)}
                            >
                              취소
                            </button>
                          </div>

                          <textarea
                            className="edit-memo-textarea"
                            placeholder="상세 메모 입력..."
                            value={editingMemo}
                            onChange={(e) => setEditingMemo(e.target.value)}
                          />
                        </div>
                      ) : (
                        <>
                          <div className="todo-title-row">
                            <span
                              className="todo-title"
                              onClick={() => toggleMemoExpand(todo.id)}
                              onDoubleClick={() => startEditing(todo)}
                              title="클릭하여 상세 메모 펼치기 / 더블클릭하여 수정"
                            >
                              {todo.title}
                            </span>
                          </div>
                          <div className="todo-meta">
                            <span
                              className="badge-category"
                              style={{
                                color: catObj.color,
                                backgroundColor: catObj.bg,
                              }}
                            >
                              {catObj.label}
                            </span>
                            <span className="badge-priority">
                              <span
                                className="priority-dot"
                                style={{ backgroundColor: priObj.badgeColor }}
                              />
                              우선순위 {priObj.label}
                            </span>
                            {getRepeatBadgeText(todo) && (
                              <span className="badge-repeat">
                                🔁 {getRepeatBadgeText(todo)}
                              </span>
                            )}
                            {todo.dueDate && (
                              <span
                                className={`badge-date ${
                                  isOverdue ? 'overdue-date' : ''
                                }`}
                              >
                                📅 {todo.dueDate}
                                {isOverdue ? ' (기한 지남)' : ''}
                              </span>
                            )}
                            {todo.reminderTime && (
                              <span className="badge-reminder">
                                ⏰ {todo.reminderTime} 알림
                              </span>
                            )}
                            <button
                              type="button"
                              className={`badge-memo-btn ${hasMemo ? 'has-memo' : ''}`}
                              onClick={() => toggleMemoExpand(todo.id)}
                            >
                              📝 {hasMemo ? (isMemoExpanded ? '메모 접기' : '메모 보기') : '메모 없음'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {editingId !== todo.id && (
                      <div className="todo-actions">
                        <button
                          type="button"
                          className="action-btn gcal"
                          onClick={() => openSingleGcal(todo)}
                          title="이 할 일을 구글 캘린더에 바로 등록"
                        >
                          Google
                        </button>
                        <button
                          type="button"
                          className="action-btn edit"
                          onClick={() => startEditing(todo)}
                          title="수정"
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className="action-btn delete"
                          onClick={() => deleteTodo(todo.id)}
                          title="삭제"
                        >
                          삭제
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 상세 메모 펼침 패널 */}
                  {editingId !== todo.id && isMemoExpanded && (
                    <div className="todo-memo-panel">
                      <div className="memo-panel-header">
                        <span>📌 상세 메모 / 노트</span>
                        <button
                          type="button"
                          className="action-btn edit"
                          style={{ padding: '2px 8px', fontSize: '11px' }}
                          onClick={() => startEditing(todo)}
                        >
                          {hasMemo ? '메모 수정' : '+ 메모 작성'}
                        </button>
                      </div>
                      {hasMemo ? (
                        <div className="memo-text">{todo.memo}</div>
                      ) : (
                        <div className="memo-empty-text">
                          작성된 상세 메모가 없습니다. [메모 작성]을 눌러 내용을 추가해보세요.
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })
          )}
        </ul>

        {/* Footer */}
        {stats.completed > 0 && (
          <footer className="todo-footer">
            <span>완료된 항목 {stats.completed}개</span>
            <button
              type="button"
              className="clear-btn"
              onClick={clearCompleted}
            >
              완료된 항목 모두 지우기
            </button>
          </footer>
        )}

        {/* 스크롤 발생 시 우측 하단 TOP 버튼 */}
        {showTopBtn && (
          <button
            type="button"
            className="floating-top-btn"
            onClick={scrollToTop}
            title="맨 위로 이동"
          >
            <span className="floating-top-btn-arrow">▲</span>
            <span>TOP</span>
          </button>
        )}
          </>
        )}

        <div className="contact-footer">
          If you have any question, send to mail :{' '}
          <a
            href="mailto:hsk78@outlook.kr"
            className="contact-mail-link"
            title="Outlook으로 메일 보내기 (hsk78@outlook.kr)"
          >
            hsk78@outlook.kr
          </a>
        </div>
      </div>
      )}

      {/* 구글 캘린더 다중 선택 등록 모달 */}
      {gcalModalTodos && gcalModalTodos.length > 0 && (
        <div
          className="alarm-modal-overlay"
          onClick={() => setGcalModalTodos(null)}
        >
          <div
            className="alarm-modal-card"
            style={{ maxWidth: '580px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="alarm-modal-header"
              style={{
                background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
              }}
            >
              <div className="alarm-modal-header-title">
                <span>📅 선택한 할 일 구글 캘린더 등록 ({gcalModalTodos.length}건)</span>
              </div>
              <span className="alarm-modal-time-badge">Google Calendar</span>
            </div>

            <div className="alarm-modal-body">
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#475569',
                  marginBottom: '12px',
                  lineHeight: 1.5,
                }}
              >
                첫 번째 할 일의 구글 캘린더 등록 창이 새 탭으로 열렸습니다!
                <br />
                아래 목록에서 <strong>[📅 구글 캘린더 열기 ↗]</strong>를 순서대로 눌러 바로 등록하거나,{' '}
                <strong>[📥 .ics 파일로 한 번에 등록]</strong>을 이용하실 수 있습니다.
              </div>

              <div className="gcal-modal-list">
                {gcalModalTodos.map((item, idx) => {
                  const isOpened = openedGcalIds.includes(item.id);
                  const repeatLabel = getRepeatBadgeText(item);
                  return (
                    <div key={item.id} className="gcal-modal-row">
                      <div className="gcal-modal-row-info">
                        <div className="gcal-modal-row-title">
                          {idx + 1}. {item.title}
                        </div>
                        <div className="gcal-modal-row-sub">
                          📅 {item.dueDate || todayStr}
                          {item.reminderTime ? ` · ⏰ ${item.reminderTime}` : ' · 종일 일정'}
                          {repeatLabel ? ` · 🔁 ${repeatLabel}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`gcal-modal-open-btn ${isOpened ? 'opened' : ''}`}
                        onClick={() => openSingleGcal(item)}
                      >
                        {isOpened ? '✅ 열림 (다시 열기 ↗)' : '📅 구글 캘린더 열기 ↗'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="alarm-modal-footer" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className="gcal-ics-btn"
                style={{ padding: '10px 14px', fontSize: '13px' }}
                onClick={() => {
                  handleDownloadSelectedIcs(gcalModalTodos);
                  window.open(
                    'https://calendar.google.com/calendar/u/0/r/settings/export',
                    '_blank',
                    'noopener,noreferrer'
                  );
                }}
              >
                📥 .ics 파일 저장 후 구글 캘린더 [가져오기] 열기
              </button>
              <button
                type="button"
                className="alarm-btn-close"
                onClick={() => setGcalModalTodos(null)}
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 화면 정중앙 알람 팝업 모달 */}
      {alarmModal && (
        <div className="alarm-modal-overlay" onClick={() => setAlarmModal(null)}>
          <div className="alarm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="alarm-modal-header">
              <div className="alarm-modal-header-title">
                <span>{alarmModal.headerTitle}</span>
              </div>
              <span className="alarm-modal-time-badge">{alarmModal.timeLabel}</span>
            </div>
            <div className="alarm-modal-body">
              <div className="alarm-modal-todo-title">{alarmModal.title}</div>
              {alarmModal.memo && (
                <div className="alarm-modal-memo">{alarmModal.memo}</div>
              )}
            </div>
            <div className="alarm-modal-footer">
              {alarmModal.todoId && (
                <button
                  type="button"
                  className="alarm-btn-complete"
                  onClick={() => {
                    setTodos((prev) =>
                      prev.map((t) =>
                        t.id === alarmModal.todoId ? { ...t, completed: true } : t
                      )
                    );
                    setAlarmModal(null);
                  }}
                >
                  ✅ 할 일 완료 처리
                </button>
              )}
              <button
                type="button"
                className="alarm-btn-close"
                onClick={() => setAlarmModal(null)}
              >
                확인 (닫기)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 우측 하단 인앱 알림 토스트 */}
      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className="toast-item">
              <div>
                <div className="toast-title">{t.title}</div>
                <div className="toast-body">{t.body}</div>
              </div>
              <button
                type="button"
                className="toast-close"
                onClick={() => removeToast(t.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
