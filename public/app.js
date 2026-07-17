/* ============================================================
   TaskAlpha — Full Frontend Application Logic
   app.js
============================================================ */

const API_BASE = 'http://localhost:3003/api';

/* ===========================
   Auth Helpers
=========================== */
function getToken() { return localStorage.getItem('token'); }
function setToken(t) { localStorage.setItem('token', t); }
function removeToken() { localStorage.removeItem('token'); localStorage.removeItem('user'); }
function isLoggedIn() { return !!getToken(); }
function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem('user')) || {}; }
  catch { return {}; }
}

function checkAuth() {
  if (!isLoggedIn()) {
    window.location.href = '/auth';
  }
}

function handleLogout() {
  removeToken();
  window.location.href = '/auth';
}

/* ===========================
   API Helper
=========================== */
async function fetchAPI(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };
  const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed: ${res.status}`);
  return data;
}

/* ===========================
   Toast Notifications
=========================== */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ️'}</span><span class="toast-message">${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(20px)'; }, 3000);
  setTimeout(() => toast.remove(), 3500);
}

/* ===========================
   User Avatar Helpers
=========================== */
function makeAvatar(user, size = 32, fontSize = 11) {
  if (!user) return `<div class="avatar" style="width:${size}px;height:${size}px;background:var(--text-muted);font-size:${fontSize}px;">?</div>`;
  const initials = user.avatar_initials || (user.name ? user.name.split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2) : '?');
  const color = user.color || '#6366f1';
  return `<div class="avatar" style="width:${size}px;height:${size}px;background:${color};font-size:${fontSize}px;" data-tooltip="${user.name || ''}">${initials}</div>`;
}

/* ===========================
   Sidebar
=========================== */
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

function renderUserInfo(user) {
  const avatarEl = document.getElementById('userAvatar');
  const nameEl = document.getElementById('userName');
  const emailEl = document.getElementById('userEmail');
  if (avatarEl) {
    avatarEl.textContent = user.avatar_initials || '?';
    avatarEl.style.background = user.color || '#6366f1';
    avatarEl.style.color = 'white';
    avatarEl.style.fontSize = '13px';
    avatarEl.style.fontWeight = '700';
  }
  if (nameEl) nameEl.textContent = user.name || 'User';
  if (emailEl) emailEl.textContent = user.email || '';
}

function renderSidebarProjects(projects) {
  const el = document.getElementById('sidebarProjectList');
  if (!el) return;
  if (!projects || projects.length === 0) {
    el.innerHTML = '<div style="padding:8px 12px; font-size:13px; color:var(--text-muted);">No projects yet</div>';
    return;
  }
  const currentProjectId = new URLSearchParams(window.location.search).get('project');
  el.innerHTML = projects.map(p => `
    <a href="/board?project=${p.id}" class="sidebar-nav-item ${currentProjectId == p.id ? 'active' : ''}">
      <div class="sidebar-project-dot" style="background:${p.color}; color:${p.color};"></div>
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(p.name)}</span>
    </a>
  `).join('');
}

/* ===========================
   Format Helpers
=========================== */
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch { return dateStr; }
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr + 'T23:59:59');
  return d < new Date();
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff/60) + 'm ago';
  if (diff < 86400) return Math.floor(diff/3600) + 'h ago';
  return Math.floor(diff/86400) + 'd ago';
}

/* ======================================================
   DASHBOARD PAGE
====================================================== */
let allProjects = [];
let selectedColor = '#6366f1';
let projectToDelete = null;

async function initDashboard() {
  const user = getCurrentUser();
  renderUserInfo(user);
  if (user.name) {
    const welcomeEl = document.getElementById('welcomeText');
    if (welcomeEl) welcomeEl.textContent = `Welcome back, ${user.name.split(' ')[0]}! 👋`;
  }
  await loadProjects();
  // Refresh user from API
  try {
    const freshUser = await fetchAPI('/auth/me');
    localStorage.setItem('user', JSON.stringify(freshUser));
    renderUserInfo(freshUser);
    if (freshUser.name) {
      const welcomeEl = document.getElementById('welcomeText');
      if (welcomeEl) welcomeEl.textContent = `Welcome back, ${freshUser.name.split(' ')[0]}! 👋`;
    }
  } catch {}
}

async function loadProjects() {
  const grid = document.getElementById('projectsGrid');
  try {
    allProjects = await fetchAPI('/projects');
    renderProjectCards(allProjects);
    renderSidebarProjects(allProjects);
    updateStats(allProjects);
  } catch (err) {
    if (grid) grid.innerHTML = `<div class="empty-projects" style="grid-column:1/-1;"><div class="empty-icon">⚠️</div><div class="empty-text">Failed to load projects</div><div class="empty-sub">${escHtml(err.message)}</div></div>`;
  }
}

function updateStats(projects) {
  const statProjects = document.getElementById('statProjects');
  const statTasks = document.getElementById('statTasks');
  const statDone = document.getElementById('statDone');
  const projectCount = document.getElementById('projectCount');

  if (statProjects) statProjects.textContent = projects.length;
  const totalTasks = projects.reduce((s, p) => s + (p.task_count || 0), 0);
  const totalDone = projects.reduce((s, p) => s + (p.done_count || 0), 0);
  if (statTasks) statTasks.textContent = totalTasks;
  if (statDone) statDone.textContent = totalDone;
  if (projectCount) projectCount.textContent = `${projects.length} project${projects.length !== 1 ? 's' : ''}`;
}

function renderProjectCards(projects) {
  const grid = document.getElementById('projectsGrid');
  if (!grid) return;

  if (!projects || projects.length === 0) {
    grid.innerHTML = `
      <div class="empty-projects" style="grid-column:1/-1;">
        <div class="empty-icon">📋</div>
        <div class="empty-text">No projects yet</div>
        <div class="empty-sub">Create your first project to get started!</div>
        <button class="btn btn-primary" onclick="openNewProjectModal()">+ Create Project</button>
      </div>
    `;
    return;
  }

  const currentUser = getCurrentUser();

  grid.innerHTML = projects.map(p => {
    const members = p.members || [];
    const progress = p.task_count > 0 ? Math.round((p.done_count / p.task_count) * 100) : 0;
    const visibleMembers = members.slice(0, 4);
    const extraCount = members.length - visibleMembers.length;
    const isOwner = p.owner_id === currentUser.id;

    return `
      <div class="project-card" onclick="goToBoard(${p.id}, event)">
        <div class="project-card-header" style="background:${p.color};"></div>
        <div class="project-card-body">
          <div class="project-card-title">${escHtml(p.name)}</div>
          <div class="project-card-desc">${escHtml(p.description || 'No description provided.')}</div>
          <div class="project-card-meta">
            <div class="member-stack">
              ${visibleMembers.map(m => `
                <div class="avatar" style="width:28px;height:28px;background:${m.color};font-size:10px;border:2px solid var(--bg-card);" data-tooltip="${escHtml(m.name)}">${m.avatar_initials}</div>
              `).join('')}
              ${extraCount > 0 ? `<div class="avatar avatar-more" style="width:28px;height:28px;font-size:10px;border:2px solid var(--bg-card);background:var(--bg-secondary);color:var(--text-muted);">+${extraCount}</div>` : ''}
            </div>
            <div class="task-progress">
              <div class="task-progress-text">${p.done_count}/${p.task_count} done</div>
              <div class="progress-bar"><div class="progress-fill" style="width:${progress}%"></div></div>
            </div>
          </div>
        </div>
        <div class="project-card-footer">
          <div class="project-owner-tag">
            <span style="color:${p.owner_color}">●</span>
            ${escHtml(p.owner_name)}${isOwner ? ' (you)' : ''}
          </div>
          <div class="project-card-actions">
            ${isOwner ? `<button class="btn-delete-project" onclick="openConfirmDelete(event, ${p.id}, '${escHtml(p.name)}')" title="Delete project">🗑️</button>` : ''}
            <a href="/board?project=${p.id}" class="btn btn-primary btn-sm" onclick="event.stopPropagation()">Open Board →</a>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function goToBoard(projectId, event) {
  if (event.target.closest('.btn-delete-project') || event.target.closest('.btn-primary')) return;
  window.location.href = `/board?project=${projectId}`;
}

/* ===========================
   New Project Modal
=========================== */
function openNewProjectModal() {
  document.getElementById('newProjectModal').classList.remove('hidden');
  document.getElementById('projectName').focus();
}

function closeNewProjectModal() {
  document.getElementById('newProjectModal').classList.add('hidden');
  document.getElementById('projectName').value = '';
  document.getElementById('projectDesc').value = '';
  document.getElementById('projectCreateError').classList.add('hidden');
  selectedColor = '#6366f1';
  document.querySelectorAll('.color-option').forEach(el => {
    el.classList.toggle('selected', el.dataset.color === '#6366f1');
  });
}

function selectColor(el) {
  document.querySelectorAll('.color-option').forEach(e => e.classList.remove('selected'));
  el.classList.add('selected');
  selectedColor = el.dataset.color;
}

async function createProject() {
  const name = document.getElementById('projectName').value.trim();
  const description = document.getElementById('projectDesc').value.trim();
  const btn = document.getElementById('createProjectBtn');
  const errDiv = document.getElementById('projectCreateError');
  const errMsg = document.getElementById('projectCreateErrorMsg');

  errDiv.classList.add('hidden');

  if (!name) {
    errMsg.textContent = 'Project name is required';
    errDiv.classList.remove('hidden');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="loading-spinner"></span> Creating...';

  try {
    const project = await fetchAPI('/projects', {
      method: 'POST',
      body: JSON.stringify({ name, description, color: selectedColor })
    });
    closeNewProjectModal();
    showToast(`Project "${project.name}" created! 🎉`, 'success');
    await loadProjects();
  } catch (err) {
    errMsg.textContent = err.message;
    errDiv.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>+</span> Create Project';
  }
}

/* ===========================
   Delete Project
=========================== */
function openConfirmDelete(event, projectId, projectName) {
  event.stopPropagation();
  projectToDelete = projectId;
  document.getElementById('deleteProjectName').textContent = `"${projectName}"`;
  document.getElementById('confirmDeleteModal').classList.remove('hidden');
}

function closeConfirmDelete() {
  document.getElementById('confirmDeleteModal').classList.add('hidden');
  projectToDelete = null;
}

async function confirmDeleteProject() {
  if (!projectToDelete) return;
  const btn = document.getElementById('confirmDeleteBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="loading-spinner"></span> Deleting...';
  try {
    await fetchAPI(`/projects/${projectToDelete}`, { method: 'DELETE' });
    closeConfirmDelete();
    showToast('Project deleted successfully', 'success');
    await loadProjects();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '🗑️ Delete Project';
  }
}

/* ======================================================
   BOARD PAGE
====================================================== */
let currentProject = null;
let currentTasks = [];
let currentTaskId = null;
let addTaskStatus = 'todo';
let socket = null;
let projectMembers = [];

const COLUMNS = [
  { status: 'todo', label: 'To Do', icon: '📋', class: 'col-todo' },
  { status: 'inprogress', label: 'In Progress', icon: '⚡', class: 'col-inprogress' },
  { status: 'done', label: 'Done', icon: '✅', class: 'col-done' }
];

async function initBoard() {
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get('project');
  if (!projectId) {
    window.location.href = '/';
    return;
  }

  const user = getCurrentUser();
  renderUserInfo(user);

  // Load sidebar projects
  try {
    const projects = await fetchAPI('/projects');
    renderSidebarProjects(projects);
  } catch {}

  await loadBoard(projectId);
  initSocket(projectId);
}

async function loadBoard(projectId) {
  try {
    const [project, tasks] = await Promise.all([
      fetchAPI(`/projects/${projectId}`),
      fetchAPI(`/projects/${projectId}/tasks`)
    ]);

    currentProject = project;
    currentTasks = tasks;
    projectMembers = project.members || [];

    // Update page title
    document.title = `${project.name} — TaskAlpha`;

    // Update topbar
    const nameEl = document.getElementById('boardProjectName');
    const descEl = document.getElementById('boardProjectDesc');
    if (nameEl) nameEl.textContent = project.name;
    if (descEl) descEl.textContent = project.description || '';

    // Update member stack in topbar
    renderBoardMemberStack(projectMembers);

    renderKanban();
  } catch (err) {
    const cols = document.getElementById('boardColumns');
    if (cols) cols.innerHTML = `<div class="loading-page"><div class="empty-icon">⚠️</div><span>${escHtml(err.message)}</span></div>`;
  }
}

function renderBoardMemberStack(members) {
  const el = document.getElementById('boardMemberStack');
  if (!el) return;
  const visible = members.slice(0, 5);
  const extra = members.length - visible.length;
  el.innerHTML = visible.map(m => `
    <div class="avatar" style="width:32px;height:32px;background:${m.color};font-size:11px;border:2px solid var(--bg-secondary);margin-left:-8px;cursor:pointer;" data-tooltip="${escHtml(m.name)}" ${visible.indexOf(m) === 0 ? 'style="margin-left:0;"' : ''}>
      ${m.avatar_initials}
    </div>
  `).join('') + (extra > 0 ? `<div class="avatar" style="width:32px;height:32px;background:var(--bg-card);color:var(--text-muted);font-size:10px;border:2px solid var(--bg-secondary);margin-left:-8px;">+${extra}</div>` : '');
}

/* ===========================
   Kanban Rendering
=========================== */
function renderKanban() {
  const container = document.getElementById('boardColumns');
  if (!container) return;

  container.innerHTML = COLUMNS.map(col => {
    const colTasks = currentTasks.filter(t => t.status === col.status);
    return `
      <div class="kanban-column ${col.class}" id="col-${col.status}"
        ondragover="handleDragOver(event, '${col.status}')"
        ondragleave="handleDragLeave(event)"
        ondrop="handleDrop(event, '${col.status}')">
        <div class="column-header">
          <div class="column-header-left">
            <div class="column-indicator"></div>
            <span class="column-title">${col.label}</span>
          </div>
          <span class="column-count">${colTasks.length}</span>
        </div>
        <div class="column-tasks" id="tasks-${col.status}">
          ${colTasks.map(t => renderTaskCard(t)).join('')}
        </div>
        <div class="column-footer">
          <button class="btn-add-task" onclick="openAddTaskModal('${col.status}')">
            <span>+</span> Add task
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderTaskCard(task) {
  const priorityClass = task.priority || 'medium';
  const dueDateHtml = task.due_date ? `
    <span class="task-due-date ${isOverdue(task.due_date) && task.status !== 'done' ? 'overdue' : ''}">
      📅 ${formatDate(task.due_date)}
    </span>
  ` : '';
  const assigneeHtml = task.assignee_id ? `
    <div class="task-assignee-avatar" style="background:${task.assignee_color || '#6366f1'};" data-tooltip="${escHtml(task.assignee_name || '')}">
      ${task.assignee_initials || '?'}
    </div>
  ` : '';
  const commentHtml = task.comment_count > 0 ? `
    <span class="comment-count">💬 ${task.comment_count}</span>
  ` : '';

  return `
    <div class="task-card priority-${priorityClass}"
      draggable="true"
      data-task-id="${task.id}"
      ondragstart="handleDragStart(event, ${task.id})"
      ondragend="handleDragEnd(event)"
      onclick="openTaskModal(${task.id})">
      <div class="task-card-title">${escHtml(task.title)}</div>
      <div class="task-card-meta">
        <div class="task-card-left">
          <span class="priority-badge ${priorityClass}">${priorityClass}</span>
          ${dueDateHtml}
        </div>
        <div class="task-card-right">
          ${commentHtml}
          ${assigneeHtml}
        </div>
      </div>
    </div>
  `;
}

/* ===========================
   Drag and Drop
=========================== */
let draggedTaskId = null;

function handleDragStart(event, taskId) {
  draggedTaskId = taskId;
  const card = event.target.closest('.task-card');
  if (card) card.classList.add('dragging');
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', taskId);
}

function handleDragEnd(event) {
  const card = event.target.closest('.task-card');
  if (card) card.classList.remove('dragging');
  document.querySelectorAll('.kanban-column').forEach(col => col.classList.remove('drag-over'));
}

function handleDragOver(event, status) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.kanban-column').forEach(col => col.classList.remove('drag-over'));
  const col = document.getElementById(`col-${status}`);
  if (col) col.classList.add('drag-over');
}

function handleDragLeave(event) {
  const col = event.currentTarget;
  if (col && !col.contains(event.relatedTarget)) {
    col.classList.remove('drag-over');
  }
}

async function handleDrop(event, newStatus) {
  event.preventDefault();
  document.querySelectorAll('.kanban-column').forEach(col => col.classList.remove('drag-over'));

  if (!draggedTaskId) return;

  const task = currentTasks.find(t => t.id === draggedTaskId);
  if (!task || task.status === newStatus) {
    draggedTaskId = null;
    return;
  }

  // Optimistic update
  const oldStatus = task.status;
  task.status = newStatus;
  renderKanban();

  try {
    await fetchAPI(`/tasks/${draggedTaskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus })
    });
    showToast(`Task moved to ${COLUMNS.find(c=>c.status===newStatus)?.label}`, 'success');
  } catch (err) {
    // Revert
    task.status = oldStatus;
    renderKanban();
    showToast(err.message, 'error');
  }

  draggedTaskId = null;
}

/* ===========================
   Task Detail Modal
=========================== */
async function openTaskModal(taskId) {
  currentTaskId = taskId;
  const task = currentTasks.find(t => t.id === taskId);
  if (!task) return;

  const modal = document.getElementById('taskModal');
  modal.classList.remove('hidden');

  // Fill basic fields
  const titleEl = document.getElementById('taskTitleInput');
  const descEl = document.getElementById('taskDescInput');
  const statusEl = document.getElementById('taskStatusSelect');
  const priorityEl = document.getElementById('taskPrioritySelect');
  const assigneeEl = document.getElementById('taskAssigneeSelect');
  const dueDateEl = document.getElementById('taskDueDateInput');
  const createdEl = document.getElementById('taskCreatedAt');

  if (titleEl) titleEl.value = task.title || '';
  if (descEl) descEl.value = task.description || '';
  if (statusEl) statusEl.value = task.status || 'todo';
  if (priorityEl) priorityEl.value = task.priority || 'medium';
  if (dueDateEl) dueDateEl.value = task.due_date || '';
  if (createdEl) createdEl.textContent = formatDate(task.created_at) || '';

  // Populate assignee select with project members
  if (assigneeEl) {
    assigneeEl.innerHTML = '<option value="">— Unassigned —</option>' +
      projectMembers.map(m => `<option value="${m.id}" ${m.id === task.assignee_id ? 'selected' : ''}>${m.name}</option>`).join('');
  }

  // Populate new task assignee dropdown too
  const newAssigneeEl = document.getElementById('newTaskAssignee');
  if (newAssigneeEl) {
    newAssigneeEl.innerHTML = '<option value="">— Unassigned —</option>' +
      projectMembers.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
  }

  // Comment user avatar
  const user = getCurrentUser();
  const commentAvatar = document.getElementById('commentUserAvatar');
  if (commentAvatar) {
    commentAvatar.textContent = user.avatar_initials || '?';
    commentAvatar.style.background = user.color || '#6366f1';
    commentAvatar.style.color = 'white';
    commentAvatar.style.fontSize = '11px';
    commentAvatar.style.fontWeight = '700';
    commentAvatar.style.width = '32px';
    commentAvatar.style.height = '32px';
    commentAvatar.style.borderRadius = '50%';
    commentAvatar.style.display = 'flex';
    commentAvatar.style.alignItems = 'center';
    commentAvatar.style.justifyContent = 'center';
  }

  // Load comments
  await loadComments(taskId);
}

function closeTaskModal() {
  document.getElementById('taskModal').classList.add('hidden');
  currentTaskId = null;
}

async function saveTaskDetails() {
  if (!currentTaskId) return;

  const title = document.getElementById('taskTitleInput').value.trim();
  const description = document.getElementById('taskDescInput').value;
  const status = document.getElementById('taskStatusSelect').value;
  const priority = document.getElementById('taskPrioritySelect').value;
  const assignee_id = document.getElementById('taskAssigneeSelect').value || null;
  const due_date = document.getElementById('taskDueDateInput').value || '__null__';

  if (!title) { showToast('Task title cannot be empty', 'error'); return; }

  try {
    const updated = await fetchAPI(`/tasks/${currentTaskId}`, {
      method: 'PUT',
      body: JSON.stringify({ title, description, status, priority, assignee_id, due_date })
    });
    updateTaskInState(updated);
    renderKanban();
    showToast('Task saved! ✓', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function saveTaskField(field, value) {
  if (!currentTaskId) return;
  try {
    const body = { [field]: value || (field === 'assignee_id' || field === 'due_date' ? '__null__' : value) };
    const updated = await fetchAPI(`/tasks/${currentTaskId}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
    updateTaskInState(updated);
    // Don't re-render kanban here, only on save all
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function updateTaskInState(updatedTask) {
  const idx = currentTasks.findIndex(t => t.id === updatedTask.id);
  if (idx !== -1) currentTasks[idx] = updatedTask;
}

async function deleteCurrentTask() {
  if (!currentTaskId) return;
  if (!confirm('Delete this task? This cannot be undone.')) return;

  try {
    await fetchAPI(`/tasks/${currentTaskId}`, { method: 'DELETE' });
    currentTasks = currentTasks.filter(t => t.id !== currentTaskId);
    closeTaskModal();
    renderKanban();
    showToast('Task deleted', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ===========================
   Add Task Modal
=========================== */
function openAddTaskModal(status) {
  addTaskStatus = status || 'todo';
  // Populate assignee dropdown
  const assigneeEl = document.getElementById('newTaskAssignee');
  if (assigneeEl) {
    assigneeEl.innerHTML = '<option value="">— Unassigned —</option>' +
      projectMembers.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
  }
  document.getElementById('addTaskModal').classList.remove('hidden');
  document.getElementById('newTaskTitle').focus();
}

function closeAddTaskModal() {
  document.getElementById('addTaskModal').classList.add('hidden');
  document.getElementById('newTaskTitle').value = '';
  document.getElementById('newTaskDesc').value = '';
  document.getElementById('newTaskDueDate').value = '';
  document.getElementById('addTaskError').classList.add('hidden');
}

async function submitNewTask() {
  const title = document.getElementById('newTaskTitle').value.trim();
  const description = document.getElementById('newTaskDesc').value.trim();
  const priority = document.getElementById('newTaskPriority').value;
  const assignee_id = document.getElementById('newTaskAssignee').value || null;
  const due_date = document.getElementById('newTaskDueDate').value || null;
  const errDiv = document.getElementById('addTaskError');
  const errMsg = document.getElementById('addTaskErrorMsg');

  errDiv.classList.add('hidden');

  if (!title) {
    errMsg.textContent = 'Task title is required';
    errDiv.classList.remove('hidden');
    return;
  }

  if (!currentProject) return;

  try {
    const task = await fetchAPI(`/projects/${currentProject.id}/tasks`, {
      method: 'POST',
      body: JSON.stringify({ title, description, status: addTaskStatus, priority, assignee_id, due_date })
    });
    currentTasks.push(task);
    renderKanban();
    closeAddTaskModal();
    showToast('Task created! ✓', 'success');
  } catch (err) {
    errMsg.textContent = err.message;
    errDiv.classList.remove('hidden');
  }
}

/* ===========================
   Comments
=========================== */
async function loadComments(taskId) {
  const listEl = document.getElementById('commentList');
  const badgeEl = document.getElementById('commentCountBadge');
  if (!listEl) return;

  listEl.innerHTML = '<div style="color:var(--text-muted); font-size:12px;">Loading comments...</div>';

  try {
    const comments = await fetchAPI(`/tasks/${taskId}/comments`);
    if (badgeEl) badgeEl.textContent = comments.length > 0 ? comments.length : '';

    if (comments.length === 0) {
      listEl.innerHTML = '<div style="color:var(--text-muted); font-size:13px;">No comments yet. Be the first to comment!</div>';
      return;
    }

    listEl.innerHTML = comments.map(c => `
      <div class="comment-item">
        <div class="avatar" style="width:32px;height:32px;background:${c.color || '#6366f1'};font-size:11px;font-weight:700;color:white;flex-shrink:0;">
          ${c.avatar_initials || '?'}
        </div>
        <div class="comment-body">
          <div class="comment-header">
            <span class="comment-author">${escHtml(c.user_name)}</span>
            <span class="comment-time">${timeAgo(c.created_at)}</span>
          </div>
          <div class="comment-content">${escHtml(c.content)}</div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    listEl.innerHTML = `<div style="color:var(--danger); font-size:12px;">${escHtml(err.message)}</div>`;
  }
}

async function submitComment() {
  const input = document.getElementById('commentInput');
  const content = input.value.trim();
  if (!content || !currentTaskId) return;

  try {
    const comment = await fetchAPI(`/tasks/${currentTaskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content })
    });
    input.value = '';
    await loadComments(currentTaskId);

    // Update comment count in task
    const task = currentTasks.find(t => t.id === currentTaskId);
    if (task) {
      task.comment_count = (task.comment_count || 0) + 1;
      const cardEl = document.querySelector(`[data-task-id="${currentTaskId}"]`);
      if (cardEl) {
        // Update comment count badge in card
        const commentCountEl = cardEl.querySelector('.comment-count');
        if (commentCountEl) {
          commentCountEl.textContent = `💬 ${task.comment_count}`;
        }
      }
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ===========================
   Member Modals
=========================== */
function openMembersModal() {
  renderMemberList();
  document.getElementById('membersModal').classList.remove('hidden');
}

function closeMembersModal() {
  document.getElementById('membersModal').classList.add('hidden');
}

function renderMemberList() {
  const container = document.getElementById('memberListContainer');
  if (!container) return;
  const currentUser = getCurrentUser();

  container.innerHTML = projectMembers.map(m => `
    <div class="member-item">
      <div class="avatar" style="width:36px;height:36px;background:${m.color};font-size:12px;font-weight:700;color:white;">${m.avatar_initials}</div>
      <div class="member-info">
        <div class="member-name">${escHtml(m.name)} ${m.id === currentUser.id ? '<span style="color:var(--text-muted);font-weight:400;font-size:11px;">(you)</span>' : ''}</div>
        <div class="member-email">${escHtml(m.email)}</div>
      </div>
      <span class="member-role ${m.role}">${m.role}</span>
      ${m.role !== 'owner' && currentProject && currentProject.owner_id === currentUser.id ? `
        <button class="btn-ghost" style="font-size:12px; color:var(--danger);" onclick="removeMember(${m.id}, '${escHtml(m.name)}')">✕</button>
      ` : ''}
    </div>
  `).join('');
}

async function removeMember(userId, name) {
  if (!confirm(`Remove ${name} from this project?`)) return;
  try {
    await fetchAPI(`/projects/${currentProject.id}/members/${userId}`, { method: 'DELETE' });
    projectMembers = projectMembers.filter(m => m.id !== userId);
    renderMemberList();
    renderBoardMemberStack(projectMembers);
    showToast(`${name} removed from project`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openInviteModal() {
  document.getElementById('inviteModal').classList.remove('hidden');
  document.getElementById('inviteEmail').value = '';
  document.getElementById('inviteError').classList.add('hidden');
  document.getElementById('inviteEmail').focus();
}

function closeInviteModal() {
  document.getElementById('inviteModal').classList.add('hidden');
}

async function submitInvite() {
  const email = document.getElementById('inviteEmail').value.trim();
  const errDiv = document.getElementById('inviteError');
  const errMsg = document.getElementById('inviteErrorMsg');

  errDiv.classList.add('hidden');

  if (!email) {
    errMsg.textContent = 'Email is required';
    errDiv.classList.remove('hidden');
    return;
  }

  if (!currentProject) return;

  try {
    const member = await fetchAPI(`/projects/${currentProject.id}/members`, {
      method: 'POST',
      body: JSON.stringify({ email })
    });
    projectMembers.push(member);
    renderBoardMemberStack(projectMembers);
    closeInviteModal();
    showToast(`${member.name} added to the project! 🎉`, 'success');
  } catch (err) {
    errMsg.textContent = err.message;
    errDiv.classList.remove('hidden');
  }
}

/* ===========================
   Socket.io Real-time
=========================== */
function initSocket(projectId) {
  try {
    socket = io('http://localhost:3003');

    socket.on('connect', () => {
      socket.emit('join-project', parseInt(projectId));
      console.log('🔌 Connected to real-time updates');
    });

    socket.on('task-created', (task) => {
      const exists = currentTasks.find(t => t.id === task.id);
      if (!exists) {
        currentTasks.push(task);
        renderKanban();
        showToast(`New task: "${task.title}"`, 'info');
      }
    });

    socket.on('task-updated', (task) => {
      updateTaskInState(task);
      renderKanban();
      // Update modal if open
      if (currentTaskId === task.id) {
        const titleEl = document.getElementById('taskTitleInput');
        const statusEl = document.getElementById('taskStatusSelect');
        if (titleEl && document.activeElement !== titleEl) titleEl.value = task.title;
        if (statusEl) statusEl.value = task.status;
      }
    });

    socket.on('task-deleted', ({ id }) => {
      currentTasks = currentTasks.filter(t => t.id !== id);
      if (currentTaskId === id) closeTaskModal();
      renderKanban();
    });

    socket.on('comment-added', ({ taskId, comment }) => {
      if (currentTaskId === taskId) {
        loadComments(taskId);
      }
      // Update comment count
      const task = currentTasks.find(t => t.id === taskId);
      if (task) task.comment_count = (task.comment_count || 0) + 1;
    });

    socket.on('disconnect', () => {
      console.log('❌ Disconnected from real-time updates');
    });

  } catch (err) {
    console.warn('Socket.io not available:', err.message);
  }
}

/* ===========================
   Keyboard Shortcuts
=========================== */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    // Close any open modal
    document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => {
      // Find close button and click it
      const closeBtn = m.querySelector('.modal-close');
      if (closeBtn) closeBtn.click();
    });
  }
  if (e.key === 'Enter' && e.ctrlKey) {
    // Ctrl+Enter saves task
    if (currentTaskId && !document.getElementById('taskModal').classList.contains('hidden')) {
      saveTaskDetails();
    }
    // Ctrl+Enter submits comment if focused
    const commentInput = document.getElementById('commentInput');
    if (commentInput && document.activeElement === commentInput) {
      submitComment();
    }
  }
});

/* ===========================
   Close modals on backdrop click
=========================== */
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      const closeBtn = overlay.querySelector('.modal-close');
      if (closeBtn) closeBtn.click();
    }
  });
});
