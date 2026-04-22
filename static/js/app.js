/* ══════════════════════════════════════════════
   StudyNotes — app.js
   Complete frontend logic
   ══════════════════════════════════════════════ */

// ─── State ────────────────────────────────────────────
const STATE = {
  notes: [],
  currentNoteId: null,
  todos: [],
  studyLogs: [],
  chatHistory: [],
  theme: localStorage.getItem('theme') || 'dark',
  apiKey: localStorage.getItem('apiKey') || '',
  autoSaveTimer: null,
  weeklyChart: null,
};

// ─── Init ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  applyTheme(STATE.theme);
  initDatePickers();
  setGreeting();

  try {
    const res = await fetch('/api/auth/me');
    const user = await res.json();
    if (user.error) { window.location.href = '/login'; return; }
    document.getElementById('userAvatar').textContent = user.username[0].toUpperCase();
    document.getElementById('accountInfo').innerHTML =
      `<div>👤 <b>${user.username}</b></div><div>📧 ${user.email}</div><div>📅 Joined: ${user.joined}</div>`;
  } catch { window.location.href = '/login'; return; }

  if (STATE.apiKey) document.getElementById('apiKeyInput').value = STATE.apiKey;

  await Promise.all([loadDashboard(), loadNotes()]);
  loadTodos();
  loadStudyLogs();
  populateAiNoteSelect();
});

// ─── Theme ─────────────────────────────────────────────
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  document.getElementById('themeToggle').textContent = t === 'dark' ? '☀️' : '🌙';
  STATE.theme = t;
  localStorage.setItem('theme', t);
}
function toggleTheme() { applyTheme(STATE.theme === 'dark' ? 'light' : 'dark'); }

// ─── Navigation ────────────────────────────────────────
const pageTitles = {
  dashboard: 'Dashboard', notes: 'My Notes',
  todos: 'Goals & Tasks', tracker: 'Study Tracker',
  ai: 'AI Assistant', settings: 'Settings'
};
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + name)?.classList.add('active');
  document.querySelector(`[data-page="${name}"]`)?.classList.add('active');
  document.getElementById('pageTitle').textContent = pageTitles[name] || name;
  if (window.innerWidth <= 700) closeSidebar();
  if (name === 'dashboard') loadDashboard();
  if (name === 'notes') loadNotes();
  if (name === 'todos') loadTodos();
  if (name === 'tracker') loadStudyLogs();
  if (name === 'ai') populateAiNoteSelect();
}
function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('sidebarOverlay');
  sb.classList.toggle('open');
  ov.classList.toggle('show');
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('show');
}

// ─── Greeting & Dates ──────────────────────────────────
function setGreeting() {
  const h = new Date().getHours();
  const g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const greetEl = document.getElementById('greeting');
  if (greetEl) greetEl.textContent = `${g}! 👋`;
  const dateEl = document.getElementById('todayDate');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
}
function initDatePickers() {
  const today = new Date().toISOString().split('T')[0];
  const tdp = document.getElementById('todoDatePicker');
  if (tdp) tdp.value = today;
  const ld = document.getElementById('logDate');
  if (ld) ld.value = today;
}
function getTodoDate() {
  return document.getElementById('todoDatePicker')?.value || new Date().toISOString().split('T')[0];
}

// ─── Toast ─────────────────────────────────────────────
function toast(msg, duration = 2800) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), duration);
}

// ─── Dashboard ─────────────────────────────────────────
async function loadDashboard() {
  try {
    const res = await fetch('/api/dashboard/stats');
    const d = await res.json();
    document.getElementById('stat-notes').textContent = d.total_notes;
    document.getElementById('stat-tasks').textContent = `${d.completed_today}/${d.total_today}`;
    document.getElementById('stat-streak').textContent = d.streak;
    document.getElementById('stat-hours').textContent = `${d.total_study_hours}h`;
    renderWeeklyChart(d.weekly_data);
  } catch {}
  loadDashTodos();
  loadDashNotes();
}

function renderWeeklyChart(data) {
  const ctx = document.getElementById('weeklyChart');
  if (!ctx) return;
  if (STATE.weeklyChart) STATE.weeklyChart.destroy();
  const isDark = STATE.theme === 'dark';
  STATE.weeklyChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => d.day),
      datasets: [{
        label: 'Minutes',
        data: data.map(d => d.minutes),
        backgroundColor: data.map((d, i) =>
          i === data.length - 1
            ? 'rgba(108,99,255,0.9)'
            : 'rgba(108,99,255,0.35)'
        ),
        borderRadius: 8,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: {
        backgroundColor: 'rgba(10,12,24,0.95)',
        titleColor: '#f0f0f0', bodyColor: '#a0a0c0',
        callbacks: { label: ctx => `${ctx.raw} min` }
      }},
      scales: {
        y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' },
             ticks: { color: isDark ? '#888' : '#666', font: { size: 11 } } },
        x: { grid: { display: false },
             ticks: { color: isDark ? '#888' : '#666', font: { size: 11 } } }
      }
    }
  });
}

async function loadDashTodos() {
  const today = new Date().toISOString().split('T')[0];
  const res = await fetch(`/api/todos?date=${today}`);
  const todos = await res.json();
  const container = document.getElementById('dash-todos-list');
  if (!container) return;
  if (!todos.length) {
    container.innerHTML = '<div class="empty-state"><p>No tasks for today yet</p></div>';
    return;
  }
  container.innerHTML = todos.slice(0, 6).map(t => `
    <div class="dash-todo-item">
      <div class="dash-check ${t.completed ? 'done' : ''}">${t.completed ? '✓' : ''}</div>
      <span style="font-size:0.85rem;${t.completed?'text-decoration:line-through;opacity:0.6':''}">
        ${escHtml(t.text)}
      </span>
    </div>`).join('');
}

async function loadDashNotes() {
  const res = await fetch('/api/notes');
  const notes = await res.json();
  const container = document.getElementById('dash-recent-notes');
  if (!container) return;
  if (!notes.length) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📝</div><p>Create your first note!</p></div>';
    return;
  }
  container.innerHTML = notes.slice(0, 6).map(n => {
    const preview = stripHtml(n.content).slice(0, 90);
    return `
      <div class="recent-note-card" onclick="openNoteFromDash(${n.id})">
        <h4>${escHtml(n.title)}</h4>
        <p>${escHtml(preview) || 'No content yet…'}</p>
        <div class="recent-note-date">${n.updated_at}</div>
      </div>`;
  }).join('');
}

function openNoteFromDash(id) {
  showPage('notes');
  setTimeout(() => openNote(id), 200);
}

// ─── Notes ─────────────────────────────────────────────
async function loadNotes() {
  const res = await fetch('/api/notes');
  STATE.notes = await res.json();
  renderNoteList();
}

function renderNoteList() {
  const container = document.getElementById('notesList');
  if (!container) return;
  if (!STATE.notes.length) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📝</div><p>No notes yet.<br>Click "+ New Note"</p></div>';
    return;
  }
  container.innerHTML = STATE.notes.map(n => `
    <div class="note-item ${n.id === STATE.currentNoteId ? 'active' : ''}" onclick="openNote(${n.id})">
      <div style="display:flex;justify-content:space-between;align-items:start">
        <div class="note-item-title">${escHtml(n.title)}</div>
        <button onclick="event.stopPropagation();deleteNote(${n.id})" style="background:none;border:none;color:var(--muted);padding:2px 5px;border-radius:5px;font-size:0.8rem;cursor:pointer" title="Delete">✕</button>
      </div>
      <div class="note-item-preview">${stripHtml(n.content).slice(0, 80) || 'Empty note'}</div>
      <div class="note-item-date">${n.updated_at}</div>
    </div>`).join('');
}

function openNote(id) {
  const note = STATE.notes.find(n => n.id === id);
  if (!note) return;
  STATE.currentNoteId = id;
  renderNoteList();
  showNoteEditor(note);
}

function showNoteEditor(note) {
  document.getElementById('noteTitle').value = note.title;
  document.getElementById('noteEditor').innerHTML = note.content;
  document.getElementById('noteEditor').setAttribute('data-placeholder', 'Start writing your note…');
  document.getElementById('noteTags').value = note.tags || '';
  document.getElementById('saveStatus').textContent = '';
  document.getElementById('editorModal').style.display = 'flex';
  setupAutoSave();
}

async function newNote() {
  const res = await fetch('/api/notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'New Note', content: '', tags: '' })
  });
  const note = await res.json();
  await loadNotes();
  openNote(note.id);
  populateAiNoteSelect();
}

async function saveNote() {
  if (!STATE.currentNoteId) return;
  const title = document.getElementById('noteTitle').value.trim() || 'Untitled';
  const content = document.getElementById('noteEditor').innerHTML;
  const tags = document.getElementById('noteTags').value.trim();
  const res = await fetch(`/api/notes/${STATE.currentNoteId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content, tags })
  });
  const data = await res.json();
  if (data.success) {
    document.getElementById('saveStatus').textContent = `✓ Saved at ${data.updated_at.split(' ')[1]}`;
    setTimeout(() => { document.getElementById('saveStatus').textContent = ''; }, 3000);
    await loadNotes();
    populateAiNoteSelect();
  }
}

function setupAutoSave() {
  const editor = document.getElementById('noteEditor');
  const titleInput = document.getElementById('noteTitle');
  const handler = () => {
    clearTimeout(STATE.autoSaveTimer);
    document.getElementById('saveStatus').textContent = '⏳ Auto-saving…';
    STATE.autoSaveTimer = setTimeout(() => saveNote(), 1500);
  };
  editor.oninput = handler;
  titleInput.oninput = handler;
}

async function deleteNote(id) {
  if (!confirm('Delete this note?')) return;
  await fetch(`/api/notes/${id}`, { method: 'DELETE' });
  if (STATE.currentNoteId === id) {
    closeEditor();
    STATE.currentNoteId = null;
  }
  await loadNotes();
  populateAiNoteSelect();
  toast('Note deleted');
}

function closeEditor() {
  document.getElementById('editorModal').style.display = 'none';
  clearTimeout(STATE.autoSaveTimer);
}

// Rich text formatting
function fmt(cmd, val = null) {
  document.getElementById('noteEditor').focus();
  document.execCommand(cmd, false, val);
}
function fmtBlock(tag) {
  document.getElementById('noteEditor').focus();
  document.execCommand('formatBlock', false, tag);
}

// Image insert
async function insertImage(input) {
  const file = input.files[0];
  if (!file) return;
  const formData = new FormData();
  formData.append('image', file);
  toast('⏳ Uploading image…');
  try {
    const res = await fetch('/api/upload-image', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.url) {
      document.getElementById('noteEditor').focus();
      document.execCommand('insertImage', false, data.url);
      toast('✓ Image inserted');
    } else { toast('❌ Upload failed: ' + (data.error || 'Unknown error')); }
  } catch { toast('❌ Upload error'); }
  input.value = '';
}

// PDF export
async function exportPDF() {
  if (!STATE.currentNoteId) { toast('No note selected'); return; }
  await saveNote();
  toast('📄 Generating PDF…');
  window.open(`/api/notes/${STATE.currentNoteId}/pdf`, '_blank');
}

// ─── Todos ─────────────────────────────────────────────
async function loadTodos() {
  const date = getTodoDate();
  const res = await fetch(`/api/todos?date=${date}`);
  STATE.todos = await res.json();
  renderTodos();
}

function renderTodos() {
  const container = document.getElementById('todoList');
  const progressWrap = document.getElementById('todoProgress');
  if (!container) return;
  const total = STATE.todos.length;
  const done = STATE.todos.filter(t => t.completed).length;

  if (total > 0) {
    progressWrap.style.display = 'block';
    document.getElementById('progressText').textContent = `${done} / ${total} completed`;
    document.getElementById('progressFill').style.width = `${(done / total) * 100}%`;
  } else {
    progressWrap.style.display = 'none';
  }

  if (!total) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div><p>No tasks for this day.<br>Add your first goal above!</p></div>';
    return;
  }
  container.innerHTML = STATE.todos.map(t => `
    <div class="todo-item ${t.completed ? 'completed' : ''}">
      <button class="todo-checkbox ${t.completed ? 'checked' : ''}" onclick="toggleTodo(${t.id})">
        ${t.completed ? '✓' : ''}
      </button>
      <span class="todo-text ${t.completed ? 'done' : ''}">${escHtml(t.text)}</span>
      <button class="todo-delete" onclick="deleteTodo(${t.id})">✕</button>
    </div>`).join('');
}

async function addTodo() {
  const input = document.getElementById('todoInput');
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  const date = getTodoDate();
  const res = await fetch('/api/todos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, date })
  });
  const todo = await res.json();
  STATE.todos.push(todo);
  renderTodos();
  input.value = '';
  input.focus();
}

async function toggleTodo(id) {
  const todo = STATE.todos.find(t => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  await fetch(`/api/todos/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ completed: todo.completed })
  });
  renderTodos();
}

async function deleteTodo(id) {
  await fetch(`/api/todos/${id}`, { method: 'DELETE' });
  STATE.todos = STATE.todos.filter(t => t.id !== id);
  renderTodos();
}

// ─── Study Tracker ─────────────────────────────────────
async function loadStudyLogs() {
  const res = await fetch('/api/study-logs');
  STATE.studyLogs = await res.json();
  renderStudyLogs();
}

function renderStudyLogs() {
  const container = document.getElementById('studyLogList');
  if (!container) return;
  if (!STATE.studyLogs.length) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📊</div><p>No study sessions logged yet.</p></div>';
    return;
  }
  container.innerHTML = STATE.studyLogs.map(l => `
    <div class="log-item">
      <div class="log-duration">${l.duration}<small>min</small></div>
      <div class="log-details">
        <div class="log-subject">${escHtml(l.subject) || 'General Study'}</div>
        <div class="log-date">${l.date}</div>
        ${l.notes ? `<div class="log-note-text">${escHtml(l.notes)}</div>` : ''}
      </div>
      <button class="log-delete" onclick="deleteStudyLog(${l.id})">✕</button>
    </div>`).join('');
}

async function addStudyLog() {
  const date = document.getElementById('logDate').value;
  const duration = parseInt(document.getElementById('logDuration').value);
  const subject = document.getElementById('logSubject').value.trim();
  const notes = document.getElementById('logNotes').value.trim();

  if (!date || !duration || duration < 1) { toast('Please enter date and duration'); return; }

  await fetch('/api/study-logs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date, duration, subject, notes })
  });

  document.getElementById('logDuration').value = '';
  document.getElementById('logSubject').value = '';
  document.getElementById('logNotes').value = '';
  toast('✓ Study session logged!');
  await loadStudyLogs();
  loadDashboard();
}

async function deleteStudyLog(id) {
  await fetch(`/api/study-logs/${id}`, { method: 'DELETE' });
  await loadStudyLogs();
  loadDashboard();
  toast('Session deleted');
}

// ─── AI Assistant ───────────────────────────────────────
function populateAiNoteSelect() {
  const sel = document.getElementById('aiNoteSelect');
  if (!sel) return;
  sel.innerHTML = '<option value="">— Select a note —</option>' +
    STATE.notes.map(n => `<option value="${n.id}">${escHtml(n.title)}</option>`).join('');
}

async function aiAction(action) {
  const apiKey = STATE.apiKey;
  if (!apiKey) { toast('⚙️ Enter your API key in Settings first!'); showPage('settings'); return; }

  const noteId = parseInt(document.getElementById('aiNoteSelect').value);
  if (!noteId) { toast('Please select a note first'); return; }

  const note = STATE.notes.find(n => n.id === noteId);
  if (!note) return;

  const resultEl = document.getElementById('aiActionResult');
  resultEl.style.display = 'block';
  resultEl.textContent = '⏳ AI is thinking…';

  const content = `Title: ${note.title}\n\nContent:\n${stripHtml(note.content)}`;
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, content, api_key: apiKey })
    });
    const data = await res.json();
    if (data.reply) resultEl.textContent = data.reply;
    else resultEl.textContent = '❌ Error: ' + (data.error || 'Unknown');
  } catch { resultEl.textContent = '❌ Network error'; }
}

async function quickAiSummarize() {
  if (!STATE.currentNoteId) return;
  const note = STATE.notes.find(n => n.id === STATE.currentNoteId);
  if (!note) return;
  const apiKey = STATE.apiKey;
  if (!apiKey) { toast('Enter API key in Settings'); return; }

  toast('🤖 Summarizing…');
  const content = `Title: ${note.title}\n\nContent:\n${stripHtml(note.content)}`;
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'summarize', content, api_key: apiKey })
  });
  const data = await res.json();
  if (data.reply) {
    document.getElementById('noteEditor').innerHTML +=
      `<hr style="margin:20px 0;opacity:0.3"><h3>🤖 AI Summary</h3><p>${data.reply.replace(/\n/g,'<br>')}</p>`;
    toast('✓ Summary added to note');
    saveNote();
  } else toast('❌ ' + (data.error || 'AI error'));
}

async function sendChat() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;
  const apiKey = STATE.apiKey;
  if (!apiKey) { toast('Enter API key in Settings first!'); showPage('settings'); return; }

  input.value = '';
  appendChatMsg(msg, 'user');
  STATE.chatHistory.push({ role: 'user', content: msg });

  const thinkMsg = appendChatMsg('⏳ Thinking…', 'ai');

  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'chat', content: msg, history: STATE.chatHistory.slice(-10), api_key: apiKey })
    });
    const data = await res.json();
    thinkMsg.remove();
    if (data.reply) {
      appendChatMsg(data.reply, 'ai');
      STATE.chatHistory.push({ role: 'assistant', content: data.reply });
    } else {
      appendChatMsg('❌ ' + (data.error || 'Error'), 'ai');
    }
  } catch {
    thinkMsg.remove();
    appendChatMsg('❌ Network error', 'ai');
  }
}

function appendChatMsg(text, role) {
  const container = document.getElementById('chatMessages');
  const el = document.createElement('div');
  el.className = `chat-msg ${role}`;
  el.textContent = text;
  container.appendChild(el);
  container.scrollTop = container.scrollHeight;
  return el;
}

// ─── Settings ──────────────────────────────────────────
function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  STATE.apiKey = key;
  localStorage.setItem('apiKey', key);
  document.getElementById('apiKeySaved').style.display = 'block';
  setTimeout(() => { document.getElementById('apiKeySaved').style.display = 'none'; }, 3000);
  toast('✓ API key saved');
}

// ─── Logout ─────────────────────────────────────────────
async function doLogout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
}

// ─── Helpers ───────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function stripHtml(html) {
  const tmp = document.createElement('div');
  tmp.innerHTML = html || '';
  return tmp.textContent || tmp.innerText || '';
}

// Close modal on overlay click
document.getElementById('editorModal')?.addEventListener('click', function(e) {
  if (e.target === this) closeEditor();
});

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (STATE.currentNoteId) saveNote();
  }
  if (e.key === 'Escape') {
    if (document.getElementById('editorModal').style.display !== 'none') closeEditor();
  }
});
