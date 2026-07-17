# CodeAlpha_ProjectManagementTool

A full-stack collaborative project management web application (similar to Trello/Asana) built as part of the **CodeAlpha Full Stack Development Internship** (Task 3).

## 🗂️ Features

- **User Authentication** — Register & Login with JWT tokens and bcrypt password hashing
- **Project Dashboard** — Create & manage projects with color-coded cards, task stats and progress bars
- **Kanban Board** — Visual board with 3 columns: **To Do / In Progress / Done**
- **Drag & Drop** — Move task cards between columns using HTML5 drag-and-drop
- **Task Cards** — Priority badges (Low/Medium/High), assignee avatars, due dates, comment counts
- **Task Detail Modal** — Edit title, description, status, priority, assignee, due date in a full modal
- **Comments** — Threaded comments within each task
- **Member Management** — Invite members by email, remove members, role badges (Owner/Member)
- **Real-time Updates** — Socket.io pushes live task changes across all open browser tabs
- **Keyboard Shortcuts** — `Escape` closes modals, `Ctrl+Enter` saves task details

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js, Express.js |
| Real-time | Socket.io |
| Database | SQLite (via better-sqlite3) |
| Auth | JWT (jsonwebtoken) + bcrypt |

## 🚀 Getting Started

### Prerequisites
- Node.js v18+ installed

### Installation & Run

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/CodeAlpha_ProjectManagementTool.git
cd CodeAlpha_ProjectManagementTool

# Install dependencies
npm install

# Start the server
node server.js
```

Open your browser at: **http://localhost:3003**

### Demo Credentials
| Email | Password |
|---|---|
| demo@example.com | password123 |
| demo2@example.com | password123 |
| demo3@example.com | password123 |

## 📁 Project Structure

```
├── server.js              # Express + Socket.io entry point (port 3003)
├── db.js                  # SQLite database setup & seed data
├── middleware/
│   └── auth.js            # JWT authentication middleware
├── routes/
│   ├── auth.js            # Register / Login / Me / Users list
│   ├── projects.js        # Project CRUD + member management
│   ├── tasks.js           # Task CRUD + PATCH /status for drag-and-drop
│   └── comments.js        # Task comments CRUD
└── public/
    ├── index.html         # Project dashboard
    ├── board.html         # Kanban board view
    ├── auth.html          # Login / Register
    ├── style.css          # Premium dark Kanban UI
    └── app.js             # Frontend logic + drag-and-drop + Socket.io client
```

## 📡 Real-time Events (Socket.io)

| Event | Direction | Payload |
|---|---|---|
| `join-project` | Client → Server | `projectId` |
| `task-created` | Server → Client | Task object |
| `task-updated` | Server → Client | Updated task object |
| `task-deleted` | Server → Client | `taskId` |
| `comment-added` | Server → Client | Comment object |

## 📸 Pages

- **Dashboard** (`/`) — All your projects with stats, new project modal
- **Board** (`/board.html?project=ID`) — Kanban board for a specific project
- **Auth** (`/auth.html`) — Login and Registration

## 📄 License

Built for educational purposes as part of the CodeAlpha Internship Program.
