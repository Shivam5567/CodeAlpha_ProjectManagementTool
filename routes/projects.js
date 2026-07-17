const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

// Helper: check if user is project member
function isMember(projectId, userId) {
  return db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId);
}

// Helper: check if user is project owner
function isOwner(projectId, userId) {
  return db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?').get(projectId, userId);
}

// GET /api/projects — projects user is member of
router.get('/', authenticateToken, (req, res) => {
  const projects = db.prepare(`
    SELECT p.*, u.name as owner_name, u.avatar_initials as owner_initials, u.color as owner_color,
      (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) as member_count,
      (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as task_count,
      (SELECT COUNT(*) FROM tasks WHERE project_id = p.id AND status = 'done') as done_count
    FROM projects p
    JOIN project_members pm ON pm.project_id = p.id
    JOIN users u ON u.id = p.owner_id
    WHERE pm.user_id = ?
    ORDER BY p.created_at DESC
  `).all(req.user.id);

  // Add members array to each project
  const getMembersStmt = db.prepare(`
    SELECT u.id, u.name, u.email, u.avatar_initials, u.color, pm.role
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = ?
  `);

  const result = projects.map(p => ({
    ...p,
    members: getMembersStmt.all(p.id)
  }));

  res.json(result);
});

// POST /api/projects — create project
router.post('/', authenticateToken, (req, res) => {
  const { name, description, color } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Project name is required' });
  }

  const validColors = ['#6366f1', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#ec4899', '#06b6d4'];
  const projectColor = validColors.includes(color) ? color : '#6366f1';

  const result = db.prepare(
    'INSERT INTO projects (name, description, owner_id, color) VALUES (?, ?, ?, ?)'
  ).run(name, description || '', req.user.id, projectColor);

  // Add owner as member
  db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(result.lastInsertRowid, req.user.id, 'owner');

  const project = db.prepare(`
    SELECT p.*, u.name as owner_name, u.avatar_initials as owner_initials, u.color as owner_color,
      1 as member_count, 0 as task_count, 0 as done_count
    FROM projects p
    JOIN users u ON u.id = p.owner_id
    WHERE p.id = ?
  `).get(result.lastInsertRowid);

  const members = db.prepare(`
    SELECT u.id, u.name, u.email, u.avatar_initials, u.color, pm.role
    FROM project_members pm JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = ?
  `).all(result.lastInsertRowid);

  res.status(201).json({ ...project, members });
});

// GET /api/projects/:id — project detail with members
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;

  if (!isMember(id, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const project = db.prepare(`
    SELECT p.*, u.name as owner_name, u.avatar_initials as owner_initials, u.color as owner_color,
      (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) as member_count,
      (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as task_count,
      (SELECT COUNT(*) FROM tasks WHERE project_id = p.id AND status = 'done') as done_count
    FROM projects p
    JOIN users u ON u.id = p.owner_id
    WHERE p.id = ?
  `).get(id);

  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }

  const members = db.prepare(`
    SELECT u.id, u.name, u.email, u.avatar_initials, u.color, pm.role
    FROM project_members pm JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = ?
    ORDER BY pm.role DESC, u.name
  `).all(id);

  res.json({ ...project, members });
});

// PUT /api/projects/:id — update project
router.put('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const { name, description, color } = req.body;

  if (!isOwner(id, req.user.id)) {
    return res.status(403).json({ error: 'Only the project owner can edit it' });
  }

  db.prepare(`
    UPDATE projects SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      color = COALESCE(?, color)
    WHERE id = ?
  `).run(name || null, description !== undefined ? description : null, color || null, id);

  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  res.json(project);
});

// DELETE /api/projects/:id — delete (owner only)
router.delete('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;

  if (!isOwner(id, req.user.id)) {
    return res.status(403).json({ error: 'Only the project owner can delete it' });
  }

  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  res.json({ message: 'Project deleted successfully' });
});

// POST /api/projects/:id/members — add member by email
router.post('/:id/members', authenticateToken, (req, res) => {
  const { id } = req.params;
  const { email } = req.body;

  if (!isMember(id, req.user.id)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  const user = db.prepare('SELECT id, name, email, avatar_initials, color FROM users WHERE email = ?').get(email.toLowerCase());
  if (!user) {
    return res.status(404).json({ error: 'No user found with that email' });
  }

  const alreadyMember = isMember(id, user.id);
  if (alreadyMember) {
    return res.status(409).json({ error: 'User is already a project member' });
  }

  db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(id, user.id, 'member');

  res.status(201).json({ ...user, role: 'member' });
});

// DELETE /api/projects/:id/members/:userId — remove member
router.delete('/:id/members/:userId', authenticateToken, (req, res) => {
  const { id, userId } = req.params;

  const owner = isOwner(id, req.user.id);
  const selfRemoval = parseInt(userId) === req.user.id;

  if (!owner && !selfRemoval) {
    return res.status(403).json({ error: 'Access denied' });
  }

  // Cannot remove the owner
  const project = db.prepare('SELECT owner_id FROM projects WHERE id = ?').get(id);
  if (project && parseInt(userId) === project.owner_id) {
    return res.status(400).json({ error: 'Cannot remove project owner' });
  }

  db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?').run(id, userId);
  res.json({ message: 'Member removed' });
});

module.exports = router;
