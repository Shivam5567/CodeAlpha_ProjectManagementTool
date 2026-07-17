const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new Database(path.join(__dirname, 'projectmgmt.db'));

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_initials TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#6366f1',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    owner_id INTEGER NOT NULL,
    color TEXT NOT NULL DEFAULT '#6366f1',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS project_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT DEFAULT 'member',
    UNIQUE(project_id, user_id),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    status TEXT DEFAULT 'todo' CHECK(status IN ('todo','inprogress','done')),
    assignee_id INTEGER,
    priority TEXT DEFAULT 'medium' CHECK(priority IN ('low','medium','high')),
    due_date TEXT,
    position INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS task_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Seed data only if users table is empty
const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
if (userCount.cnt === 0) {
  const hash1 = bcrypt.hashSync('password123', 10);
  const hash2 = bcrypt.hashSync('password123', 10);
  const hash3 = bcrypt.hashSync('password123', 10);

  // Insert users
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, avatar_initials, color)
    VALUES (?, ?, ?, ?, ?)
  `);

  const u1 = insertUser.run('Alex Johnson', 'demo@example.com', hash1, 'AJ', '#6366f1');
  const u2 = insertUser.run('Sam Rivera', 'demo2@example.com', hash2, 'SR', '#8b5cf6');
  const u3 = insertUser.run('Chris Park', 'demo3@example.com', hash3, 'CP', '#10b981');

  const uid1 = u1.lastInsertRowid;
  const uid2 = u2.lastInsertRowid;
  const uid3 = u3.lastInsertRowid;

  // Insert projects
  const insertProject = db.prepare(`
    INSERT INTO projects (name, description, owner_id, color)
    VALUES (?, ?, ?, ?)
  `);

  const p1 = insertProject.run(
    'Website Redesign',
    'Complete overhaul of the company website with new branding and improved UX.',
    uid1, '#6366f1'
  );
  const p2 = insertProject.run(
    'Mobile App Launch',
    'Cross-platform mobile application for iOS and Android with real-time features.',
    uid2, '#10b981'
  );

  const pid1 = p1.lastInsertRowid;
  const pid2 = p2.lastInsertRowid;

  // Add project members
  const insertMember = db.prepare(`
    INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)
  `);

  insertMember.run(pid1, uid1, 'owner');
  insertMember.run(pid1, uid2, 'member');
  insertMember.run(pid1, uid3, 'member');

  insertMember.run(pid2, uid2, 'owner');
  insertMember.run(pid2, uid1, 'member');
  insertMember.run(pid2, uid3, 'member');

  // Insert tasks for project 1
  const insertTask = db.prepare(`
    INSERT INTO tasks (project_id, title, description, status, assignee_id, priority, due_date, position)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const t1 = insertTask.run(pid1, 'Define brand guidelines', 'Create comprehensive brand style guide including colors, typography, and logo usage.', 'done', uid1, 'high', '2026-06-15', 0);
  const t2 = insertTask.run(pid1, 'Wireframe homepage layout', 'Design wireframes for the new homepage with hero section and feature highlights.', 'done', uid2, 'high', '2026-06-20', 1);
  const t3 = insertTask.run(pid1, 'Implement responsive navbar', 'Build mobile-friendly navigation with hamburger menu and smooth transitions.', 'inprogress', uid1, 'high', '2026-07-10', 0);
  const t4 = insertTask.run(pid1, 'Design hero section', 'Create eye-catching hero section with animated gradient background.', 'inprogress', uid3, 'medium', '2026-07-15', 1);
  const t5 = insertTask.run(pid1, 'Write homepage copy', 'Craft compelling marketing copy for all homepage sections.', 'todo', uid2, 'medium', '2026-07-20', 0);
  const t6 = insertTask.run(pid1, 'SEO optimization', 'Implement meta tags, structured data, and page speed improvements.', 'todo', null, 'low', '2026-08-01', 1);
  const t7 = insertTask.run(pid1, 'Cross-browser testing', 'Test on Chrome, Firefox, Safari, and Edge across devices.', 'todo', uid3, 'medium', '2026-08-10', 2);

  // Insert tasks for project 2
  const t8 = insertTask.run(pid2, 'Set up React Native project', 'Initialize project with navigation, state management, and API client.', 'done', uid2, 'high', '2026-06-01', 0);
  const t9 = insertTask.run(pid2, 'Design authentication flow', 'Create login, register, and forgot password screens.', 'inprogress', uid1, 'high', '2026-07-05', 0);
  const t10 = insertTask.run(pid2, 'Build push notifications', 'Implement push notifications for iOS and Android using FCM.', 'todo', uid3, 'medium', '2026-07-25', 0);

  // Insert comments
  const insertComment = db.prepare(`
    INSERT INTO task_comments (task_id, user_id, content) VALUES (?, ?, ?)
  `);

  insertComment.run(t1.lastInsertRowid, uid2, 'Great work on the brand guidelines! The color palette really pops.');
  insertComment.run(t1.lastInsertRowid, uid1, 'Thanks! I incorporated feedback from the marketing team.');
  insertComment.run(t3.lastInsertRowid, uid3, 'Should we use CSS Grid or Flexbox for the navbar layout?');
  insertComment.run(t9.lastInsertRowid, uid2, 'Make sure to handle biometric auth for both platforms.');

  console.log('✅ Database seeded with demo data');
}

module.exports = db;
