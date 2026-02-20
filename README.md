# 🌳 Family Tree

A full-stack family tree application for building, visualizing, and sharing your family history.

## Features

- **Authentication** — Email/password registration & login, Facebook OAuth, session management
- **Multi-Tree Support** — Create and manage multiple family trees
- **Member Management** — Add, edit, delete, and search family members with photo uploads
- **Relationships** — Link members as spouse, parent, or child with automatic relationship detection
- **Interactive Tree Visualization** — Visual family tree rendered from relationship data
- **Relationship Calculator** — Find the relationship path between any two members
- **Collaboration & RBAC** — Invite collaborators with role-based permissions (owner, editor, viewer)
- **Share Links** — Generate shareable links for others to join your tree
- **GEDCOM Import/Export** — Industry-standard genealogy format support
- **Privacy Controls** — Fine-grained permissions for trees, members, and relationships
- **Dark Theme UI** — Clean, responsive interface

## Tech Stack

- **Backend:** Node.js, Express 5
- **Frontend:** Vanilla HTML/CSS/JS
- **Storage:** JSON file-based (no database required)

## Getting Started

### Prerequisites

- Node.js 18+

### Installation

```bash
git clone https://github.com/sulavtimsina/familyTree.git
cd familyTree
npm install
```

### Run

```bash
node server.js
```

The app runs on `http://localhost:3457` by default.

## API Overview

| Area | Endpoints |
|------|-----------|
| Auth | Register, login, logout, Facebook OAuth |
| Trees | CRUD, collaborators, permissions |
| Members | CRUD, photo upload, search |
| Relationships | Create, delete, tree visualization, relationship calculator |
| Invitations | Send, accept, decline invitations |
| Share Links | Create, join via token, manage |
| GEDCOM | Import & export |

## License

ISC
