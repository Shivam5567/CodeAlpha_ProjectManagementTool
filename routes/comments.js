const express = require('express');
const router = express.Router({ mergeParams: true });
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

// Helper: check if user is project member
function isMember(projectId, userId) {
  return db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId);
}

// GET /api/tasks/:id/comments
router.get('/', authenticateToken, (req, res) => {
  const { taskId } = req.params;

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }

  if (!isMember(task.project_id, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const comments = db.prepare(`
    SELECT c.*, u.name as user_name, u.avatar_initials, u.color
    FROM task_comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.task_id = ?
    ORDER BY c.created_at ASC
  `).all(taskId);

  res.json(comments);
});

// POST /api/tasks/:id/comments
router.post('/', authenticateToken, (req, res) => {
  const { taskId } = req.params;
  const { content } = req.body;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Comment content is required' });
  }

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }

  if (!isMember(task.project_id, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const result = db.prepare(
    'INSERT INTO task_comments (task_id, user_id, content) VALUES (?, ?, ?)'
  ).run(taskId, req.user.id, content.trim());

  const comment = db.prepare(`
    SELECT c.*, u.name as user_name, u.avatar_initials, u.color
    FROM task_comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.id = ?
  `).get(result.lastInsertRowid);

  // Emit socket event
  if (req.app.get('io')) {
    req.app.get('io').to(`project-${task.project_id}`).emit('comment-added', { taskId: parseInt(taskId), comment });
  }

  res.status(201).json(comment);
});

// DELETE /api/comments/:id
router.delete('/single/:commentId', authenticateToken, (req, res) => {
  const { commentId } = req.params;

  const comment = db.prepare(`
    SELECT c.*, t.project_id FROM task_comments c
    JOIN tasks t ON t.id = c.task_id
    WHERE c.id = ?
  `).get(commentId);

  if (!comment) {
    return res.status(404).json({ error: 'Comment not found' });
  }

  if (comment.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own comments' });
  }

  db.prepare('DELETE FROM task_comments WHERE id = ?').run(commentId);
  res.json({ message: 'Comment deleted' });
});

module.exports = router;
