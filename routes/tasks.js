const express = require('express');
const router = express.Router({ mergeParams: true });
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

// Helper: check if user is project member
function isMember(projectId, userId) {
  return db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId);
}

// Helper: get task with enriched data
function getTaskById(taskId) {
  return db.prepare(`
    SELECT t.*,
      u.name as assignee_name, u.avatar_initials as assignee_initials, u.color as assignee_color,
      (SELECT COUNT(*) FROM task_comments WHERE task_id = t.id) as comment_count
    FROM tasks t
    LEFT JOIN users u ON u.id = t.assignee_id
    WHERE t.id = ?
  `).get(taskId);
}

// GET /api/projects/:id/tasks
router.get('/', authenticateToken, (req, res) => {
  const projectId = req.params.id;

  if (!isMember(projectId, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const tasks = db.prepare(`
    SELECT t.*,
      u.name as assignee_name, u.avatar_initials as assignee_initials, u.color as assignee_color,
      (SELECT COUNT(*) FROM task_comments WHERE task_id = t.id) as comment_count
    FROM tasks t
    LEFT JOIN users u ON u.id = t.assignee_id
    WHERE t.project_id = ?
    ORDER BY t.status, t.position, t.created_at
  `).all(projectId);

  res.json(tasks);
});

// POST /api/projects/:id/tasks
router.post('/', authenticateToken, (req, res) => {
  const projectId = req.params.id;

  if (!isMember(projectId, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { title, description, status, assignee_id, priority, due_date } = req.body;

  if (!title) {
    return res.status(400).json({ error: 'Task title is required' });
  }

  const validStatuses = ['todo', 'inprogress', 'done'];
  const validPriorities = ['low', 'medium', 'high'];

  const taskStatus = validStatuses.includes(status) ? status : 'todo';
  const taskPriority = validPriorities.includes(priority) ? priority : 'medium';

  // Get max position in that status column
  const maxPos = db.prepare('SELECT MAX(position) as maxPos FROM tasks WHERE project_id = ? AND status = ?').get(projectId, taskStatus);
  const position = (maxPos.maxPos || 0) + 1;

  const result = db.prepare(`
    INSERT INTO tasks (project_id, title, description, status, assignee_id, priority, due_date, position)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(projectId, title, description || '', taskStatus, assignee_id || null, taskPriority, due_date || null, position);

  const task = getTaskById(result.lastInsertRowid);

  // Emit socket event
  if (req.app.get('io')) {
    req.app.get('io').to(`project-${projectId}`).emit('task-created', task);
  }

  res.status(201).json(task);
});

// PUT /api/tasks/:id — update task
router.put('/:taskId', authenticateToken, (req, res) => {
  const { taskId } = req.params;

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }

  if (!isMember(task.project_id, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { title, description, status, assignee_id, priority, due_date } = req.body;

  const validStatuses = ['todo', 'inprogress', 'done'];
  const validPriorities = ['low', 'medium', 'high'];

  db.prepare(`
    UPDATE tasks SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      status = CASE WHEN ? IS NOT NULL AND ? IN ('todo','inprogress','done') THEN ? ELSE status END,
      assignee_id = CASE WHEN ? = '__null__' THEN NULL WHEN ? IS NOT NULL THEN ? ELSE assignee_id END,
      priority = CASE WHEN ? IS NOT NULL AND ? IN ('low','medium','high') THEN ? ELSE priority END,
      due_date = CASE WHEN ? = '__null__' THEN NULL WHEN ? IS NOT NULL THEN ? ELSE due_date END
    WHERE id = ?
  `).run(
    title || null,
    description !== undefined ? description : null,
    status || null, status || null, status || null,
    assignee_id !== undefined ? String(assignee_id) : null,
    assignee_id !== undefined ? String(assignee_id) : null,
    assignee_id || null,
    priority || null, priority || null, priority || null,
    due_date !== undefined ? String(due_date) : null,
    due_date !== undefined ? String(due_date) : null,
    due_date || null,
    taskId
  );

  const updated = getTaskById(taskId);

  // Emit socket event
  if (req.app.get('io')) {
    req.app.get('io').to(`project-${task.project_id}`).emit('task-updated', updated);
  }

  res.json(updated);
});

// DELETE /api/tasks/:id
router.delete('/:taskId', authenticateToken, (req, res) => {
  const { taskId } = req.params;

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }

  if (!isMember(task.project_id, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);

  // Emit socket event
  if (req.app.get('io')) {
    req.app.get('io').to(`project-${task.project_id}`).emit('task-deleted', { id: parseInt(taskId), project_id: task.project_id });
  }

  res.json({ message: 'Task deleted' });
});

// PATCH /api/tasks/:id/status — update status only (for drag-and-drop)
router.patch('/:taskId/status', authenticateToken, (req, res) => {
  const { taskId } = req.params;
  const { status } = req.body;

  const validStatuses = ['todo', 'inprogress', 'done'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status value' });
  }

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }

  if (!isMember(task.project_id, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  // Get new position at end of column
  const maxPos = db.prepare('SELECT MAX(position) as maxPos FROM tasks WHERE project_id = ? AND status = ?').get(task.project_id, status);
  const position = (maxPos.maxPos || 0) + 1;

  db.prepare('UPDATE tasks SET status = ?, position = ? WHERE id = ?').run(status, position, taskId);

  const updated = getTaskById(taskId);

  // Emit socket event
  if (req.app.get('io')) {
    req.app.get('io').to(`project-${task.project_id}`).emit('task-updated', updated);
  }

  res.json(updated);
});

module.exports = router;
