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

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99];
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

const INITIAL_TODOS = [
  {
    id: '1',
    title: '새로운 기능(알림, 메모, 다크모드, 엑셀 내보내기) 확인하기',
    memo: '1. 상단 툴바에서 🌙 다크 모드와 📊 엑셀 내보내기를 테스트해보세요.\n2. 할 일의 [📝 메모 보기]를 누르면 상세 내용을 펼쳐볼 수 있습니다.\n3. 알림 시간을 설정하면 지정된 시간에 소리와 알림창이 뜹니다.',
    category: 'work',
    priority: 'high',
    dueDate: formatLocalDate(new Date()),
    reminderTime: '09:00',
    completed: false,
    createdAt: Date.now() - 3600000,
  },
  {
    id: '2',
    title: 'React 할 일 관리 앱 기능 테스트해보기',
    memo: '기간별 조회 필터(오늘/이번 주/기한 지남)와 검색 기능 점검 완료',
    category: 'study',
    priority: 'medium',
    dueDate: formatLocalDate(new Date()),
    reminderTime: '',
    completed: true,
    createdAt: Date.now() - 7200000,
  },
  {
    id: '3',
    title: '저녁 30분 가벼운 산책 및 스트레칭',
    memo: '물 500ml 챙겨서 공원 한 바퀴 걷기',
    category: 'health',
    priority: 'low',
    dueDate: formatLocalDate(new Date()),
    reminderTime: '20:00',
    completed: false,
    createdAt: Date.now() - 10800000,
  },
];

export default function App() {
  const [todos, setTodos] = useState(() => {
    try {
      const saved = localStorage.getItem('agy-react-todos');
      return saved ? JSON.parse(saved) : INITIAL_TODOS;
    } catch {
      return INITIAL_TODOS;
    }
  });

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('agy-react-todos-dark') === 'true';
    } catch {
      return false;
    }
  });

  const [notifyEnabled, setNotifyEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('agy-react-todos-notify');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [toasts, setToasts] = useState([]);
  const [alarmModal, setAlarmModal] = useState(null);
  const [bgServiceActive, setBgServiceActive] = useState(false);
  const notifiedKeysRef = useRef(new Set());
  const skipNextSyncRef = useRef(false);
  const initialSyncDoneRef = useRef(false);

  const [title, setTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [showMemoInput, setShowMemoInput] = useState(false);
  const [category, setCategory] = useState('work');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState(() => formatLocalDate(new Date()));
  const [reminderTime, setReminderTime] = useState('');

  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [datePreset, setDatePreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [expandedMemoIds, setExpandedMemoIds] = useState(['1']);

  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingMemo, setEditingMemo] = useState('');
  const [editingCategory, setEditingCategory] = useState('work');
  const [editingPriority, setEditingPriority] = useState('medium');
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

  useEffect(() => {
    if (!location.protocol.startsWith('http')) return;

    const loadFromBgService = async () => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        setBgServiceActive(true);

        if (data && Array.isArray(data.todos) && data.todos.length > 0) {
          skipNextSyncRef.current = true;
          setTodos(data.todos);
          if (typeof data.notifyEnabled === 'boolean') {
            setNotifyEnabled(data.notifyEnabled);
          }
          initialSyncDoneRef.current = true;
        } else if (!initialSyncDoneRef.current) {
          initialSyncDoneRef.current = true;
          await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ todos, notifyEnabled }),
          });
        }
      } catch {}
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
    setAlarmModal({
      todoId,
      headerTitle: headerTitle || '⏰ 오늘의 할 일 알람',
      timeLabel: timeLabel || formatCurrentHHMM(),
      title: todoTitle,
      memo: todoMemo || '',
    });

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
    const newTodo = {
      id: newId,
      title: trimmed,
      memo: memo.trim(),
      category,
      priority,
      dueDate,
      reminderTime,
      completed: false,
      createdAt: Date.now(),
    };

    setTodos((prev) => [newTodo, ...prev]);
    if (memo.trim()) {
      setExpandedMemoIds((prev) => [...prev, newId]);
    }
    setTitle('');
    setMemo('');
    setReminderTime('');
    setShowMemoInput(false);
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
    setExpandedMemoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const startEditing = (todo) => {
    setEditingId(todo.id);
    setEditingTitle(todo.title);
    setEditingMemo(todo.memo || '');
    setEditingCategory(todo.category || 'work');
    setEditingPriority(todo.priority || 'medium');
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
              dueDate: editingDueDate,
              reminderTime: editingReminderTime,
            }
          : todo
      )
    );
    if (editingMemo.trim() && !expandedMemoIds.includes(id)) {
      setExpandedMemoIds((prev) => [...prev, id]);
    }
    setEditingId(null);
  };

  const clearCompleted = () => {
    setTodos((prev) => prev.filter((todo) => !todo.completed));
  };

  const todayStr = formatLocalDate(new Date());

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
      } else {
        if (startDate && (!itemDate || itemDate < startDate)) {
          matchesDate = false;
        }
        if (endDate && (!itemDate || itemDate > endDate)) {
          matchesDate = false;
        }
      }

      return matchesCategory && matchesSearch && matchesDate;
    });
  }, [todos, filterCategory, searchQuery, datePreset, startDate, endDate, todayStr]);

  const filteredTodos = useMemo(() => {
    return periodAndSearchFiltered.filter((todo) => {
      return (
        filterStatus === 'all' ||
        (filterStatus === 'active' && !todo.completed) ||
        (filterStatus === 'completed' && todo.completed)
      );
    });
  }, [periodAndSearchFiltered, filterStatus]);

  const handleExportExcel = () => {
    const targetList = filteredTodos.length > 0 ? filteredTodos : todos;
    if (targetList.length === 0) {
      addToast('📊 내보낼 항목 없음', '현재 저장된 할 일이 없습니다.');
      return;
    }

    const headers = [
      '번호',
      '상태',
      '할 일 제목',
      '카테고리',
      '우선순위',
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
      const createdDate = todo.createdAt
        ? new Date(todo.createdAt).toLocaleString('ko-KR')
        : '';

      return [
        idx + 1,
        todo.completed ? '완료' : '진행중',
        todo.title,
        catLabel,
        priLabel,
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
    link.download = `오늘의할일_${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addToast(
      '📊 엑셀 파일 내보내기 완료',
      `오늘의할일_${todayStr}.csv 파일이 다운로드되었습니다. (총 ${targetList.length}건)`
    );
  };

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
    return { total, completed, active, percent, dueTodayCount, overdueCount };
  }, [todos, todayStr]);

  const filteredCounts = useMemo(() => {
    const total = periodAndSearchFiltered.length;
    const completed = periodAndSearchFiltered.filter((t) => t.completed).length;
    const active = total - completed;
    return { total, active, completed };
  }, [periodAndSearchFiltered]);

  return (
    <div className={`app-wrapper ${darkMode ? 'dark-mode' : ''}`}>
      <div className="todo-container">
        {/* 상단 유틸리티 바: 다크모드, 알림, 엑셀 내보내기 */}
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
              className="util-btn"
              onClick={handleTestNotify}
              title="지금 화면 정중앙 알람 팝업창과 알림음을 테스트합니다"
            >
              🔊 중앙 알람창 테스트
            </button>
            {bgServiceActive && (
              <span
                className="bg-status-pill"
                title="윈도우 트레이 백그라운드 알람 서비스가 실행 중입니다. 창을 닫아도 지정된 시간에 윈도우 중앙 팝업창이 뜹니다."
              >
                🟢 창을 닫아도 알람 작동 중
              </span>
            )}
          </div>

          <div className="utility-right">
            <button
              type="button"
              className="util-btn excel-btn"
              onClick={handleExportExcel}
              title="현재 할 일 목록을 엑셀(CSV) 파일로 저장합니다"
            >
              📊 엑셀 내보내기
            </button>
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
            <h1>오늘의 할 일</h1>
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

        {/* Add Todo Form */}
        <form className="todo-form" onSubmit={handleAddTodo}>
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
              <label>마감일</label>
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

        {/* Filters & Search */}
        <section className="filter-section">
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

          <div className="date-filter-bar">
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
        </section>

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
              const isMemoExpanded = expandedMemoIds.includes(todo.id);
              const hasMemo = Boolean(todo.memo && todo.memo.trim());

              return (
                <li
                  key={todo.id}
                  className={`todo-item ${todo.completed ? 'completed' : ''}`}
                >
                  <div className="todo-item-main">
                    <label className="checkbox-container">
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
