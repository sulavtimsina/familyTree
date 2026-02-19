const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = 3457;
const DATA = path.join(__dirname, 'data');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Data helpers ──────────────────────────────────────────
function read(file) {
  const f = path.join(DATA, file);
  if (!fs.existsSync(f)) return file.endsWith('.json') ? [] : {};
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
function write(file, data) {
  if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, file), JSON.stringify(data, null, 2));
}

// ─── Initialize default data ──────────────────────────────
if (!fs.existsSync(path.join(DATA, 'users.json'))) {
  write('users.json', [
    { id: 'user1', email: 'demo@family.tree', password: 'demo123', name: 'Demo User', avatar: null, provider: 'local', createdAt: Date.now() }
  ]);
}
if (!fs.existsSync(path.join(DATA, 'members.json'))) {
  write('members.json', []);
}
if (!fs.existsSync(path.join(DATA, 'relationships.json'))) {
  write('relationships.json', []);
}
if (!fs.existsSync(path.join(DATA, 'sessions.json'))) {
  write('sessions.json', {});
}
if (!fs.existsSync(path.join(DATA, 'trees.json'))) {
  write('trees.json', []);
}
if (!fs.existsSync(path.join(DATA, 'invitations.json'))) {
  write('invitations.json', []);
}
if (!fs.existsSync(path.join(DATA, 'share-links.json'))) {
  write('share-links.json', []);
}

// ─── RBAC Roles & Permissions ─────────────────────────────
const ROLES = ['owner', 'editor', 'contributor', 'viewer'];
const ROLE_PERMISSIONS = {
  owner:       ['tree:read', 'tree:edit', 'tree:delete', 'member:read', 'member:create', 'member:edit', 'member:delete', 'rel:read', 'rel:create', 'rel:delete', 'invite:manage', 'role:manage', 'share:manage'],
  editor:      ['tree:read', 'tree:edit', 'member:read', 'member:create', 'member:edit', 'member:delete', 'rel:read', 'rel:create', 'rel:delete'],
  contributor: ['tree:read', 'member:read', 'member:create', 'member:edit', 'rel:read', 'rel:create'],
  viewer:      ['tree:read', 'member:read', 'rel:read'],
};

// ─── Living Person Privacy ────────────────────────────────
// A member is "living" if they have no deathDate.
// Viewers see redacted info for living people (birth date, bio hidden).
function applyLivingPrivacy(member, role, tree) {
  if (!member) return member;
  const isLiving = !member.deathDate;
  const privacyEnabled = tree?.privacySettings?.hideLivingDetails !== false; // default true
  if (isLiving && privacyEnabled && role === 'viewer') {
    return {
      ...member,
      birthDate: null,
      bio: '',
      _privacyRedacted: true
    };
  }
  return member;
}

function applyLivingPrivacyToList(members, role, tree) {
  return members.map(m => applyLivingPrivacy(m, role, tree));
}

function getUserTreeRole(userId, tree) {
  if (!tree) return null;
  if (tree.ownerId === userId) return 'owner';
  const collab = (tree.collaborators || []).find(c => c.userId === userId);
  return collab ? collab.role : null;
}

function hasPermission(role, permission) {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) || false;
}

// Middleware: load tree and check permission
function requireTreePermission(permission, treeIdParam = 'treeId') {
  return (req, res, next) => {
    const treeId = req.params[treeIdParam] || req.body.treeId || req.query.treeId;
    if (!treeId) return res.status(400).json({ error: 'Tree ID is required' });

    const trees = read('trees.json');
    const tree = trees.find(t => t.id === treeId);
    if (!tree) return res.status(404).json({ error: 'Tree not found' });

    const role = getUserTreeRole(req.userId, tree);
    if (!role) return res.status(403).json({ error: 'You do not have access to this tree' });
    if (!hasPermission(role, permission)) {
      return res.status(403).json({ error: `Insufficient permissions. Required: ${permission}` });
    }

    req.tree = tree;
    req.treeRole = role;
    next();
  };
}

// ─── Auth middleware ───────────────────────────────────────
function authenticate(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  const sessions = read('sessions.json');
  const session = sessions[token];
  if (!session || session.expiresAt < Date.now()) {
    return res.status(401).json({ error: 'Session expired' });
  }
  req.userId = session.userId;
  next();
}

// ─── Auth Routes ──────────────────────────────────────────

// Register
app.post('/api/auth/register', (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) return res.status(400).json({ error: 'Email, password, and name are required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const users = read('users.json');
  if (users.find(u => u.email === email.toLowerCase())) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const user = {
    id: 'user' + crypto.randomBytes(4).toString('hex'),
    email: email.toLowerCase(),
    password, // In production: hash this
    name,
    avatar: null,
    provider: 'local',
    createdAt: Date.now()
  };
  users.push(user);
  write('users.json', users);

  // Auto-login
  const token = crypto.randomBytes(32).toString('hex');
  const sessions = read('sessions.json');
  sessions[token] = { userId: user.id, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 };
  write('sessions.json', sessions);

  res.json({ token, user: { id: user.id, email: user.email, name: user.name, avatar: user.avatar } });
});

// Login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const users = read('users.json');
  const user = users.find(u => u.email === email.toLowerCase() && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });

  const token = crypto.randomBytes(32).toString('hex');
  const sessions = read('sessions.json');
  sessions[token] = { userId: user.id, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 };
  write('sessions.json', sessions);

  res.json({ token, user: { id: user.id, email: user.email, name: user.name, avatar: user.avatar } });
});

// Facebook login (dummy — simulates OAuth callback)
app.post('/api/auth/facebook', (req, res) => {
  const { fbToken } = req.body;
  // Dummy: any token works, creates/finds user by token
  const users = read('users.json');
  let user = users.find(u => u.provider === 'facebook' && u.email === `fb_${fbToken}@facebook.com`);
  if (!user) {
    user = {
      id: 'user' + crypto.randomBytes(4).toString('hex'),
      email: `fb_${fbToken}@facebook.com`,
      password: null,
      name: `Facebook User`,
      avatar: null,
      provider: 'facebook',
      createdAt: Date.now()
    };
    users.push(user);
    write('users.json', users);
  }
  const token = crypto.randomBytes(32).toString('hex');
  const sessions = read('sessions.json');
  sessions[token] = { userId: user.id, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 };
  write('sessions.json', sessions);

  res.json({ token, user: { id: user.id, email: user.email, name: user.name, avatar: user.avatar } });
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token) {
    const sessions = read('sessions.json');
    delete sessions[token];
    write('sessions.json', sessions);
  }
  res.json({ ok: true });
});

// Get current user
app.get('/api/auth/me', authenticate, (req, res) => {
  const users = read('users.json');
  const user = users.find(u => u.id === req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ id: user.id, email: user.email, name: user.name, avatar: user.avatar });
});

// ─── Trees (RBAC) ─────────────────────────────────────────

// List trees the user owns or collaborates on
app.get('/api/trees', authenticate, (req, res) => {
  const trees = read('trees.json');
  const userTrees = trees.filter(t =>
    t.ownerId === req.userId ||
    (t.collaborators || []).some(c => c.userId === req.userId)
  ).map(t => ({
    ...t,
    role: getUserTreeRole(req.userId, t)
  }));
  res.json(userTrees);
});

// Create a tree
app.post('/api/trees', authenticate, (req, res) => {
  const { name, description } = req.body;
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Tree name is required' });
  }
  const trees = read('trees.json');
  const tree = {
    id: 'tree' + crypto.randomBytes(4).toString('hex'),
    ownerId: req.userId,
    name: name.trim(),
    description: (description && typeof description === 'string') ? description.trim() : '',
    collaborators: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  trees.push(tree);
  write('trees.json', trees);
  res.json({ ...tree, role: 'owner' });
});

// Get single tree
app.get('/api/trees/:treeId', authenticate, requireTreePermission('tree:read'), (req, res) => {
  res.json({ ...req.tree, role: req.treeRole });
});

// Update tree (name, description)
app.put('/api/trees/:treeId', authenticate, requireTreePermission('tree:edit'), (req, res) => {
  const trees = read('trees.json');
  const idx = trees.findIndex(t => t.id === req.params.treeId);
  const { name, description } = req.body;
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ error: 'Tree name must be a non-empty string' });
    trees[idx].name = name.trim();
  }
  if (description !== undefined) {
    trees[idx].description = (typeof description === 'string') ? description.trim() : '';
  }
  // Privacy settings (owner only)
  if (req.body.privacySettings !== undefined) {
    if (req.treeRole !== 'owner') return res.status(403).json({ error: 'Only tree owner can change privacy settings' });
    trees[idx].privacySettings = {
      ...(trees[idx].privacySettings || {}),
      ...req.body.privacySettings
    };
  }
  trees[idx].updatedAt = Date.now();
  write('trees.json', trees);
  res.json({ ...trees[idx], role: req.treeRole });
});

// Delete tree (owner only)
app.delete('/api/trees/:treeId', authenticate, requireTreePermission('tree:delete'), (req, res) => {
  let trees = read('trees.json');
  const treeId = req.params.treeId;
  trees = trees.filter(t => t.id !== treeId);
  write('trees.json', trees);

  // Clean up members & relationships for this tree
  let members = read('members.json');
  members = members.filter(m => m.treeId !== treeId);
  write('members.json', members);

  let rels = read('relationships.json');
  rels = rels.filter(r => r.treeId !== treeId);
  write('relationships.json', rels);

  // Clean up invitations & share links
  let invitations = read('invitations.json');
  invitations = invitations.filter(i => i.treeId !== treeId);
  write('invitations.json', invitations);

  let shareLinks = read('share-links.json');
  shareLinks = shareLinks.filter(s => s.treeId !== treeId);
  write('share-links.json', shareLinks);

  res.json({ ok: true });
});

// List collaborators on a tree
app.get('/api/trees/:treeId/collaborators', authenticate, requireTreePermission('tree:read'), (req, res) => {
  const users = read('users.json');
  const owner = users.find(u => u.id === req.tree.ownerId);
  const collabs = [
    { userId: req.tree.ownerId, name: owner?.name || 'Unknown', email: owner?.email, role: 'owner' },
    ...(req.tree.collaborators || []).map(c => {
      const u = users.find(u => u.id === c.userId);
      return { userId: c.userId, name: u?.name || 'Unknown', email: u?.email, role: c.role, addedAt: c.addedAt };
    })
  ];
  res.json(collabs);
});

// Update a collaborator's role (owner only)
app.put('/api/trees/:treeId/collaborators/:userId', authenticate, requireTreePermission('role:manage'), (req, res) => {
  const { role } = req.body;
  if (!role || !['editor', 'contributor', 'viewer'].includes(role)) {
    return res.status(400).json({ error: 'Role must be editor, contributor, or viewer' });
  }
  const trees = read('trees.json');
  const idx = trees.findIndex(t => t.id === req.params.treeId);
  const collabIdx = (trees[idx].collaborators || []).findIndex(c => c.userId === req.params.userId);
  if (collabIdx === -1) return res.status(404).json({ error: 'Collaborator not found' });
  if (req.params.userId === trees[idx].ownerId) return res.status(400).json({ error: 'Cannot change owner role' });

  trees[idx].collaborators[collabIdx].role = role;
  trees[idx].updatedAt = Date.now();
  write('trees.json', trees);
  res.json({ ok: true, role });
});

// Remove a collaborator (owner only)
app.delete('/api/trees/:treeId/collaborators/:userId', authenticate, requireTreePermission('role:manage'), (req, res) => {
  if (req.params.userId === req.tree.ownerId) return res.status(400).json({ error: 'Cannot remove the owner' });
  const trees = read('trees.json');
  const idx = trees.findIndex(t => t.id === req.params.treeId);
  trees[idx].collaborators = (trees[idx].collaborators || []).filter(c => c.userId !== req.params.userId);
  trees[idx].updatedAt = Date.now();
  write('trees.json', trees);
  res.json({ ok: true });
});

// ─── Permissions check endpoint ───────────────────────────
app.get('/api/trees/:treeId/permissions', authenticate, requireTreePermission('tree:read'), (req, res) => {
  res.json({
    role: req.treeRole,
    permissions: ROLE_PERMISSIONS[req.treeRole] || []
  });
});

// ─── Family Members ───────────────────────────────────────

// List all members for this user (legacy — returns all across user's trees)
app.get('/api/members', authenticate, (req, res) => {
  const members = read('members.json').filter(m => m.ownerId === req.userId);
  res.json(members);
});

// List members for a specific tree (RBAC)
app.get('/api/trees/:treeId/members', authenticate, requireTreePermission('member:read'), (req, res) => {
  const members = read('members.json').filter(m => m.treeId === req.params.treeId);
  res.json(applyLivingPrivacyToList(members, req.treeRole, req.tree));
});

// Add a family member
app.post('/api/members', authenticate, (req, res) => {
  const { firstName, lastName, birthDate, deathDate, gender, bio, photo } = req.body;
  if (!firstName) return res.status(400).json({ error: 'First name is required' });
  if (gender && !['male', 'female', 'other'].includes(gender)) {
    return res.status(400).json({ error: 'Gender must be male, female, or other' });
  }

  const members = read('members.json');
  const member = {
    id: 'mem' + crypto.randomBytes(4).toString('hex'),
    ownerId: req.userId,
    firstName,
    lastName: lastName || '',
    birthDate: birthDate || null,
    deathDate: deathDate || null,
    gender: gender || 'other',
    bio: bio || '',
    photo: photo || null,
    createdAt: Date.now()
  };
  members.push(member);
  write('members.json', members);
  res.json(member);
});

// Update a family member
app.put('/api/members/:id', authenticate, (req, res) => {
  const members = read('members.json');
  const idx = members.findIndex(m => m.id === req.params.id && m.ownerId === req.userId);
  if (idx === -1) return res.status(404).json({ error: 'Member not found' });

  const allowed = ['firstName', 'lastName', 'birthDate', 'deathDate', 'gender', 'bio', 'photo'];
  allowed.forEach(f => { if (req.body[f] !== undefined) members[idx][f] = req.body[f]; });

  if (members[idx].gender && !['male', 'female', 'other'].includes(members[idx].gender)) {
    return res.status(400).json({ error: 'Gender must be male, female, or other' });
  }

  write('members.json', members);
  res.json(members[idx]);
});

// Delete a family member
app.delete('/api/members/:id', authenticate, (req, res) => {
  let members = read('members.json');
  const member = members.find(m => m.id === req.params.id && m.ownerId === req.userId);
  if (!member) return res.status(404).json({ error: 'Member not found' });

  members = members.filter(m => m.id !== req.params.id);
  write('members.json', members);

  // Also remove relationships involving this member
  let rels = read('relationships.json');
  rels = rels.filter(r => r.from !== req.params.id && r.to !== req.params.id);
  write('relationships.json', rels);

  res.json({ ok: true });
});

// Get single member
app.get('/api/members/:id', authenticate, (req, res) => {
  const members = read('members.json');
  const member = members.find(m => m.id === req.params.id && m.ownerId === req.userId);
  if (!member) return res.status(404).json({ error: 'Member not found' });
  res.json(member);
});

// Add member to a tree (RBAC)
app.post('/api/trees/:treeId/members', authenticate, requireTreePermission('member:create'), (req, res) => {
  const { firstName, lastName, birthDate, deathDate, gender, bio, photo } = req.body;
  if (!firstName) return res.status(400).json({ error: 'First name is required' });
  if (gender && !['male', 'female', 'other'].includes(gender)) {
    return res.status(400).json({ error: 'Gender must be male, female, or other' });
  }
  const members = read('members.json');
  const member = {
    id: 'mem' + crypto.randomBytes(4).toString('hex'),
    treeId: req.params.treeId,
    ownerId: req.tree.ownerId,
    firstName,
    lastName: lastName || '',
    birthDate: birthDate || null,
    deathDate: deathDate || null,
    gender: gender || 'other',
    bio: bio || '',
    photo: photo || null,
    createdAt: Date.now()
  };
  members.push(member);
  write('members.json', members);
  res.json(member);
});

// Update member in a tree (RBAC)
app.put('/api/trees/:treeId/members/:id', authenticate, requireTreePermission('member:edit'), (req, res) => {
  const members = read('members.json');
  const idx = members.findIndex(m => m.id === req.params.id && m.treeId === req.params.treeId);
  if (idx === -1) return res.status(404).json({ error: 'Member not found' });
  const allowed = ['firstName', 'lastName', 'birthDate', 'deathDate', 'gender', 'bio', 'photo'];
  allowed.forEach(f => { if (req.body[f] !== undefined) members[idx][f] = req.body[f]; });
  if (members[idx].gender && !['male', 'female', 'other'].includes(members[idx].gender)) {
    return res.status(400).json({ error: 'Gender must be male, female, or other' });
  }
  write('members.json', members);
  res.json(members[idx]);
});

// Delete member from a tree (RBAC)
app.delete('/api/trees/:treeId/members/:id', authenticate, requireTreePermission('member:delete'), (req, res) => {
  let members = read('members.json');
  const member = members.find(m => m.id === req.params.id && m.treeId === req.params.treeId);
  if (!member) return res.status(404).json({ error: 'Member not found' });
  members = members.filter(m => m.id !== req.params.id);
  write('members.json', members);
  let rels = read('relationships.json');
  rels = rels.filter(r => r.from !== req.params.id && r.to !== req.params.id);
  write('relationships.json', rels);
  res.json({ ok: true });
});

// ─── Tree-scoped Relationships (RBAC) ────────────────────
app.get('/api/trees/:treeId/relationships', authenticate, requireTreePermission('rel:read'), (req, res) => {
  const rels = read('relationships.json').filter(r => r.treeId === req.params.treeId);
  res.json(rels);
});

app.post('/api/trees/:treeId/relationships', authenticate, requireTreePermission('rel:create'), (req, res) => {
  const { from, to, type } = req.body;
  const validTypes = ['parent', 'child', 'spouse', 'sibling'];
  if (!from || !to) return res.status(400).json({ error: 'From and to member IDs are required' });
  if (from === to) return res.status(400).json({ error: 'Cannot create relationship with self' });
  if (!type || !validTypes.includes(type)) {
    return res.status(400).json({ error: `Type must be one of: ${validTypes.join(', ')}` });
  }
  const members = read('members.json').filter(m => m.treeId === req.params.treeId);
  if (!members.find(m => m.id === from)) return res.status(404).json({ error: 'From member not found' });
  if (!members.find(m => m.id === to)) return res.status(404).json({ error: 'To member not found' });

  const rels = read('relationships.json');
  if (rels.find(r => r.from === from && r.to === to && r.type === type && r.treeId === req.params.treeId)) {
    return res.status(409).json({ error: 'Relationship already exists' });
  }
  const rel = {
    id: 'rel' + crypto.randomBytes(4).toString('hex'),
    treeId: req.params.treeId,
    ownerId: req.tree.ownerId,
    from, to, type,
    createdAt: Date.now()
  };
  rels.push(rel);
  const inverseType = type === 'parent' ? 'child' : type === 'child' ? 'parent' : type;
  if (!rels.find(r => r.from === to && r.to === from && r.type === inverseType && r.treeId === req.params.treeId)) {
    rels.push({
      id: 'rel' + crypto.randomBytes(4).toString('hex'),
      treeId: req.params.treeId,
      ownerId: req.tree.ownerId,
      from: to, to: from, type: inverseType,
      createdAt: Date.now()
    });
  }
  write('relationships.json', rels);
  res.json(rel);
});

app.delete('/api/trees/:treeId/relationships/:id', authenticate, requireTreePermission('rel:delete'), (req, res) => {
  let rels = read('relationships.json');
  const rel = rels.find(r => r.id === req.params.id && r.treeId === req.params.treeId);
  if (!rel) return res.status(404).json({ error: 'Relationship not found' });
  const inverseType = rel.type === 'parent' ? 'child' : rel.type === 'child' ? 'parent' : rel.type;
  rels = rels.filter(r => {
    if (r.id === req.params.id) return false;
    if (r.from === rel.to && r.to === rel.from && r.type === inverseType && r.treeId === req.params.treeId) return false;
    return true;
  });
  write('relationships.json', rels);
  res.json({ ok: true });
});

// Tree-scoped tree view
app.get('/api/trees/:treeId/tree', authenticate, requireTreePermission('tree:read'), (req, res) => {
  const rawMembers = read('members.json').filter(m => m.treeId === req.params.treeId);
  const members = applyLivingPrivacyToList(rawMembers, req.treeRole, req.tree);
  const rels = read('relationships.json').filter(r => r.treeId === req.params.treeId);
  const tree = members.map(m => ({
    ...m,
    parents: rels.filter(r => r.from === m.id && r.type === 'child').map(r => r.to),
    children: rels.filter(r => r.from === m.id && r.type === 'parent').map(r => r.to),
    spouses: rels.filter(r => r.from === m.id && r.type === 'spouse').map(r => r.to),
    siblings: rels.filter(r => r.from === m.id && r.type === 'sibling').map(r => r.to),
  }));
  res.json(tree);
});

// ─── Relationship Calculator ──────────────────────────────
app.get('/api/trees/:treeId/relationship', authenticate, requireTreePermission('tree:read'), (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) return res.status(400).json({ error: 'from and to member IDs are required' });
  if (from === to) return res.json({ relationship: 'Self', path: [from] });

  const members = read('members.json').filter(m => m.treeId === req.params.treeId);
  const rels = read('relationships.json').filter(r => r.treeId === req.params.treeId);

  // Build adjacency: each edge is { to, type }
  const adj = {};
  members.forEach(m => { adj[m.id] = []; });
  rels.forEach(r => {
    if (adj[r.from]) adj[r.from].push({ to: r.to, type: r.type });
  });

  // BFS to find shortest path with edge types
  const visited = new Set([from]);
  const queue = [[from, []]]; // [currentNode, pathOfEdges]
  let foundPath = null;

  while (queue.length > 0) {
    const [current, pathEdges] = queue.shift();
    const neighbors = adj[current] || [];
    for (const edge of neighbors) {
      if (visited.has(edge.to)) continue;
      const newPath = [...pathEdges, { from: current, to: edge.to, type: edge.type }];
      if (edge.to === to) {
        foundPath = newPath;
        break;
      }
      visited.add(edge.to);
      queue.push([edge.to, newPath]);
    }
    if (foundPath) break;
  }

  if (!foundPath) return res.json({ relationship: 'Not related', path: [] });

  // Interpret the path
  const edgeTypes = foundPath.map(e => e.type);
  const label = describeRelationship(edgeTypes);
  const pathIds = [from, ...foundPath.map(e => e.to)];
  const memberMap = {};
  members.forEach(m => { memberMap[m.id] = `${m.firstName} ${m.lastName}`.trim(); });

  res.json({
    relationship: label,
    path: pathIds.map(id => ({ id, name: memberMap[id] || id })),
    edges: edgeTypes
  });
});

function describeRelationship(edges) {
  const key = edges.join(',');
  // Direct relationships
  const direct = {
    'parent': 'Parent',
    'child': 'Child',
    'spouse': 'Spouse',
    'sibling': 'Sibling',
    'parent,parent': 'Grandparent',
    'child,child': 'Grandchild',
    'parent,sibling': 'Aunt/Uncle',
    'parent,spouse': 'Step-parent',
    'sibling,child': 'Nephew/Niece',
    'parent,sibling,child': 'Cousin',
    'parent,parent,parent': 'Great-Grandparent',
    'child,child,child': 'Great-Grandchild',
    'parent,parent,sibling': 'Great-Aunt/Uncle',
    'parent,parent,sibling,child': 'Second Cousin (once removed)',
    'parent,parent,parent,sibling,child,child': 'Second Cousin',
    'spouse,parent': 'Parent-in-law',
    'spouse,sibling': 'Sibling-in-law',
    'sibling,spouse': 'Sibling-in-law',
    'child,spouse': 'Child-in-law',
    'parent,child': 'Sibling (half/step)',
  };

  if (direct[key]) return direct[key];

  // Count generations up and down
  let up = 0, down = 0;
  for (const e of edges) {
    if (e === 'parent') up++;
    else if (e === 'child') down++;
  }

  // Generalized cousin/removed
  if (up > 0 && down > 0) {
    const cousin = Math.min(up, down) - 1;
    const removed = Math.abs(up - down);
    if (cousin === 0 && removed > 0) {
      return up > down ? `Ancestor (${up - down} gen up via shared lineage)` : `Descendant (${down - up} gen down via shared lineage)`;
    }
    if (cousin >= 1) {
      const ordinal = cousin === 1 ? '1st' : cousin === 2 ? '2nd' : cousin === 3 ? '3rd' : `${cousin}th`;
      return removed === 0 ? `${ordinal} Cousin` : `${ordinal} Cousin (${removed}x removed)`;
    }
  }

  return `Related (${edges.length} steps: ${edges.join(' → ')})`;
}

// ─── Relationships ────────────────────────────────────────

// List relationships for this user
app.get('/api/relationships', authenticate, (req, res) => {
  const rels = read('relationships.json').filter(r => r.ownerId === req.userId);
  res.json(rels);
});

// Add a relationship
app.post('/api/relationships', authenticate, (req, res) => {
  const { from, to, type } = req.body;
  const validTypes = ['parent', 'child', 'spouse', 'sibling'];
  if (!from || !to) return res.status(400).json({ error: 'From and to member IDs are required' });
  if (from === to) return res.status(400).json({ error: 'Cannot create relationship with self' });
  if (!type || !validTypes.includes(type)) {
    return res.status(400).json({ error: `Type must be one of: ${validTypes.join(', ')}` });
  }

  // Verify both members exist and belong to user
  const members = read('members.json').filter(m => m.ownerId === req.userId);
  if (!members.find(m => m.id === from)) return res.status(404).json({ error: 'From member not found' });
  if (!members.find(m => m.id === to)) return res.status(404).json({ error: 'To member not found' });

  const rels = read('relationships.json');

  // Check for duplicate
  if (rels.find(r => r.from === from && r.to === to && r.type === type && r.ownerId === req.userId)) {
    return res.status(409).json({ error: 'Relationship already exists' });
  }

  const rel = {
    id: 'rel' + crypto.randomBytes(4).toString('hex'),
    ownerId: req.userId,
    from, to, type,
    createdAt: Date.now()
  };
  rels.push(rel);

  // Auto-create inverse relationship
  const inverseType = type === 'parent' ? 'child' : type === 'child' ? 'parent' : type;
  if (!rels.find(r => r.from === to && r.to === from && r.type === inverseType && r.ownerId === req.userId)) {
    rels.push({
      id: 'rel' + crypto.randomBytes(4).toString('hex'),
      ownerId: req.userId,
      from: to, to: from, type: inverseType,
      createdAt: Date.now()
    });
  }

  write('relationships.json', rels);
  res.json(rel);
});

// Delete a relationship (and its inverse)
app.delete('/api/relationships/:id', authenticate, (req, res) => {
  let rels = read('relationships.json');
  const rel = rels.find(r => r.id === req.params.id && r.ownerId === req.userId);
  if (!rel) return res.status(404).json({ error: 'Relationship not found' });

  // Remove both directions
  const inverseType = rel.type === 'parent' ? 'child' : rel.type === 'child' ? 'parent' : rel.type;
  rels = rels.filter(r => {
    if (r.id === req.params.id) return false;
    if (r.from === rel.to && r.to === rel.from && r.type === inverseType && r.ownerId === req.userId) return false;
    return true;
  });
  write('relationships.json', rels);
  res.json({ ok: true });
});

// ─── Tree view (computed) ─────────────────────────────────
app.get('/api/tree', authenticate, (req, res) => {
  const members = read('members.json').filter(m => m.ownerId === req.userId);
  const rels = read('relationships.json').filter(r => r.ownerId === req.userId);

  // Build adjacency
  const tree = members.map(m => ({
    ...m,
    parents: rels.filter(r => r.from === m.id && r.type === 'child').map(r => r.to),
    children: rels.filter(r => r.from === m.id && r.type === 'parent').map(r => r.to),
    spouses: rels.filter(r => r.from === m.id && r.type === 'spouse').map(r => r.to),
    siblings: rels.filter(r => r.from === m.id && r.type === 'sibling').map(r => r.to),
  }));

  res.json(tree);
});

// ─── Invitations ──────────────────────────────────────────

// List invitations for a tree (owner only)
app.get('/api/trees/:treeId/invitations', authenticate, requireTreePermission('invite:manage'), (req, res) => {
  const invitations = read('invitations.json').filter(i => i.treeId === req.params.treeId);
  res.json(invitations);
});

// Create an invitation (owner only)
app.post('/api/trees/:treeId/invitations', authenticate, requireTreePermission('invite:manage'), (req, res) => {
  const { email, role } = req.body;
  if (!email || typeof email !== 'string') return res.status(400).json({ error: 'Email is required' });
  if (!role || !['editor', 'contributor', 'viewer'].includes(role)) {
    return res.status(400).json({ error: 'Role must be editor, contributor, or viewer' });
  }

  const invitations = read('invitations.json');

  // Check for existing pending invitation
  if (invitations.find(i => i.treeId === req.params.treeId && i.email === email.toLowerCase() && i.status === 'pending')) {
    return res.status(409).json({ error: 'Pending invitation already exists for this email' });
  }

  // Check if user is already a collaborator
  const users = read('users.json');
  const targetUser = users.find(u => u.email === email.toLowerCase());
  if (targetUser) {
    if (req.tree.ownerId === targetUser.id) return res.status(400).json({ error: 'Cannot invite the tree owner' });
    if ((req.tree.collaborators || []).find(c => c.userId === targetUser.id)) {
      return res.status(409).json({ error: 'User is already a collaborator' });
    }
  }

  const invitation = {
    id: 'inv' + crypto.randomBytes(4).toString('hex'),
    treeId: req.params.treeId,
    treeName: req.tree.name,
    email: email.toLowerCase(),
    role,
    invitedBy: req.userId,
    token: crypto.randomBytes(16).toString('hex'),
    status: 'pending',
    createdAt: Date.now(),
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  };
  invitations.push(invitation);
  write('invitations.json', invitations);
  res.json(invitation);
});

// List my pending invitations (as recipient)
app.get('/api/invitations/mine', authenticate, (req, res) => {
  const users = read('users.json');
  const user = users.find(u => u.id === req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const invitations = read('invitations.json').filter(
    i => i.email === user.email && i.status === 'pending' && i.expiresAt > Date.now()
  );
  res.json(invitations);
});

// Accept an invitation
app.post('/api/invitations/:invId/accept', authenticate, (req, res) => {
  const invitations = read('invitations.json');
  const idx = invitations.findIndex(i => i.id === req.params.invId);
  if (idx === -1) return res.status(404).json({ error: 'Invitation not found' });

  const inv = invitations[idx];
  const users = read('users.json');
  const user = users.find(u => u.id === req.userId);
  if (!user || user.email !== inv.email) return res.status(403).json({ error: 'This invitation is not for you' });
  if (inv.status !== 'pending') return res.status(400).json({ error: `Invitation already ${inv.status}` });
  if (inv.expiresAt < Date.now()) {
    invitations[idx].status = 'expired';
    write('invitations.json', invitations);
    return res.status(410).json({ error: 'Invitation has expired' });
  }

  // Add user as collaborator
  const trees = read('trees.json');
  const treeIdx = trees.findIndex(t => t.id === inv.treeId);
  if (treeIdx === -1) {
    invitations[idx].status = 'expired';
    write('invitations.json', invitations);
    return res.status(404).json({ error: 'Tree no longer exists' });
  }

  if (!trees[treeIdx].collaborators) trees[treeIdx].collaborators = [];
  if (!trees[treeIdx].collaborators.find(c => c.userId === req.userId)) {
    trees[treeIdx].collaborators.push({ userId: req.userId, role: inv.role, addedAt: Date.now() });
  }
  trees[treeIdx].updatedAt = Date.now();
  write('trees.json', trees);

  invitations[idx].status = 'accepted';
  invitations[idx].acceptedAt = Date.now();
  write('invitations.json', invitations);

  res.json({ ok: true, treeId: inv.treeId, role: inv.role });
});

// Decline an invitation
app.post('/api/invitations/:invId/decline', authenticate, (req, res) => {
  const invitations = read('invitations.json');
  const idx = invitations.findIndex(i => i.id === req.params.invId);
  if (idx === -1) return res.status(404).json({ error: 'Invitation not found' });

  const inv = invitations[idx];
  const users = read('users.json');
  const user = users.find(u => u.id === req.userId);
  if (!user || user.email !== inv.email) return res.status(403).json({ error: 'This invitation is not for you' });
  if (inv.status !== 'pending') return res.status(400).json({ error: `Invitation already ${inv.status}` });

  invitations[idx].status = 'declined';
  invitations[idx].declinedAt = Date.now();
  write('invitations.json', invitations);
  res.json({ ok: true });
});

// Revoke an invitation (owner)
app.delete('/api/trees/:treeId/invitations/:invId', authenticate, requireTreePermission('invite:manage'), (req, res) => {
  let invitations = read('invitations.json');
  const idx = invitations.findIndex(i => i.id === req.params.invId && i.treeId === req.params.treeId);
  if (idx === -1) return res.status(404).json({ error: 'Invitation not found' });
  invitations.splice(idx, 1);
  write('invitations.json', invitations);
  res.json({ ok: true });
});

// ─── Share Links ──────────────────────────────────────────

// List share links for a tree (owner only)
app.get('/api/trees/:treeId/share-links', authenticate, requireTreePermission('share:manage'), (req, res) => {
  const links = read('share-links.json').filter(s => s.treeId === req.params.treeId && s.active);
  res.json(links);
});

// Create a share link (owner only)
app.post('/api/trees/:treeId/share-links', authenticate, requireTreePermission('share:manage'), (req, res) => {
  const { role, expiresInDays, maxUses } = req.body;
  if (!role || !['editor', 'contributor', 'viewer'].includes(role)) {
    return res.status(400).json({ error: 'Role must be editor, contributor, or viewer' });
  }

  const links = read('share-links.json');
  const link = {
    id: 'shr' + crypto.randomBytes(4).toString('hex'),
    treeId: req.params.treeId,
    treeName: req.tree.name,
    token: crypto.randomBytes(16).toString('hex'),
    role,
    createdBy: req.userId,
    active: true,
    uses: 0,
    maxUses: (maxUses && Number.isInteger(maxUses) && maxUses > 0) ? maxUses : null,
    createdAt: Date.now(),
    expiresAt: expiresInDays ? Date.now() + expiresInDays * 24 * 60 * 60 * 1000 : null
  };
  links.push(link);
  write('share-links.json', links);
  res.json(link);
});

// Join via share link
app.post('/api/share-links/:token/join', authenticate, (req, res) => {
  const links = read('share-links.json');
  const idx = links.findIndex(s => s.token === req.params.token);
  if (idx === -1) return res.status(404).json({ error: 'Share link not found' });

  const link = links[idx];
  if (!link.active) return res.status(410).json({ error: 'Share link has been revoked' });
  if (link.expiresAt && link.expiresAt < Date.now()) return res.status(410).json({ error: 'Share link has expired' });
  if (link.maxUses && link.uses >= link.maxUses) return res.status(410).json({ error: 'Share link has reached maximum uses' });

  const trees = read('trees.json');
  const treeIdx = trees.findIndex(t => t.id === link.treeId);
  if (treeIdx === -1) return res.status(404).json({ error: 'Tree no longer exists' });

  if (trees[treeIdx].ownerId === req.userId) return res.status(400).json({ error: 'You already own this tree' });
  if ((trees[treeIdx].collaborators || []).find(c => c.userId === req.userId)) {
    return res.status(409).json({ error: 'You are already a collaborator on this tree' });
  }

  if (!trees[treeIdx].collaborators) trees[treeIdx].collaborators = [];
  trees[treeIdx].collaborators.push({ userId: req.userId, role: link.role, addedAt: Date.now(), viaShareLink: link.id });
  trees[treeIdx].updatedAt = Date.now();
  write('trees.json', trees);

  links[idx].uses += 1;
  write('share-links.json', links);

  res.json({ ok: true, treeId: link.treeId, treeName: link.treeName, role: link.role });
});

// Get share link info (public, no auth needed — for preview before joining)
app.get('/api/share-links/:token', (req, res) => {
  const links = read('share-links.json');
  const link = links.find(s => s.token === req.params.token);
  if (!link) return res.status(404).json({ error: 'Share link not found' });
  if (!link.active) return res.status(410).json({ error: 'Share link has been revoked' });
  if (link.expiresAt && link.expiresAt < Date.now()) return res.status(410).json({ error: 'Share link has expired' });
  if (link.maxUses && link.uses >= link.maxUses) return res.status(410).json({ error: 'Share link has reached maximum uses' });

  res.json({ treeName: link.treeName, role: link.role });
});

// Revoke a share link (owner only)
app.delete('/api/trees/:treeId/share-links/:linkId', authenticate, requireTreePermission('share:manage'), (req, res) => {
  const links = read('share-links.json');
  const idx = links.findIndex(s => s.id === req.params.linkId && s.treeId === req.params.treeId);
  if (idx === -1) return res.status(404).json({ error: 'Share link not found' });
  links[idx].active = false;
  write('share-links.json', links);
  res.json({ ok: true });
});

// ─── GEDCOM Import/Export ─────────────────────────────────

// Export tree as GEDCOM
app.get('/api/trees/:treeId/export/gedcom', authenticate, requireTreePermission('tree:read'), (req, res) => {
  const treeId = req.params.treeId;
  const members = read('members.json').filter(m => m.treeId === treeId);
  const rels = read('relationships.json').filter(r => r.treeId === treeId);
  const tree = read('trees.json').find(t => t.id === treeId);

  const lines = [];
  lines.push('0 HEAD');
  lines.push('1 SOUR FamilyTreeApp');
  lines.push('2 VERS 1.0');
  lines.push('1 GEDC');
  lines.push('2 VERS 5.5.1');
  lines.push('2 FORM LINEAGE-LINKED');
  lines.push('1 CHAR UTF-8');
  if (tree) lines.push(`1 NOTE ${tree.name}`);

  // Individual records
  const idMap = {}; // memberId -> @I1@, @I2@, etc.
  members.forEach((m, i) => {
    const tag = `@I${i + 1}@`;
    idMap[m.id] = tag;
    lines.push(`0 ${tag} INDI`);
    lines.push(`1 NAME ${m.firstName || ''} /${m.lastName || ''}/`);
    if (m.gender) {
      const sex = m.gender === 'male' ? 'M' : m.gender === 'female' ? 'F' : 'U';
      lines.push(`1 SEX ${sex}`);
    }
    if (m.birthDate) {
      lines.push('1 BIRT');
      lines.push(`2 DATE ${formatGedcomDate(m.birthDate)}`);
    }
    if (m.deceased || m.deathDate) {
      lines.push('1 DEAT');
      if (m.deathDate) lines.push(`2 DATE ${formatGedcomDate(m.deathDate)}`);
    }
  });

  // Family records: group by spouse pairs and parent-child
  const families = buildFamilies(members, rels, idMap);
  families.forEach((fam, i) => {
    const tag = `@F${i + 1}@`;
    lines.push(`0 ${tag} FAM`);
    if (fam.husb) lines.push(`1 HUSB ${fam.husb}`);
    if (fam.wife) lines.push(`1 WIFE ${fam.wife}`);
    fam.children.forEach(c => lines.push(`1 CHIL ${c}`));
  });

  lines.push('0 TRLR');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${(tree?.name || 'family-tree').replace(/[^a-zA-Z0-9]/g, '_')}.ged"`);
  res.send(lines.join('\n'));
});

function formatGedcomDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function buildFamilies(members, rels, idMap) {
  const families = [];
  const spousePairs = new Set();
  const memberMap = {};
  members.forEach(m => { memberMap[m.id] = m; });

  // Find spouse relationships
  rels.filter(r => r.type === 'spouse').forEach(r => {
    const key = [r.from, r.to].sort().join('|');
    if (spousePairs.has(key)) return;
    spousePairs.add(key);

    const m1 = memberMap[r.from];
    const m2 = memberMap[r.to];
    let husb = null, wife = null;
    if (m1?.gender === 'male') { husb = idMap[r.from]; wife = idMap[r.to]; }
    else if (m2?.gender === 'male') { husb = idMap[r.to]; wife = idMap[r.from]; }
    else { husb = idMap[r.from]; wife = idMap[r.to]; }

    // Find children of this couple
    const children = [];
    const parentIds = [r.from, r.to];
    members.forEach(m => {
      const parents = rels.filter(rel => rel.type === 'parent' && rel.to === m.id).map(rel => rel.from);
      if (parentIds.some(p => parents.includes(p))) {
        if (idMap[m.id]) children.push(idMap[m.id]);
      }
    });
    families.push({ husb, wife, children });
  });

  // Find parent-child relationships without spouse pair (single parents)
  const coveredChildren = new Set();
  families.forEach(f => f.children.forEach(c => coveredChildren.add(c)));

  const parentChildRels = rels.filter(r => r.type === 'parent');
  const childToParents = {};
  parentChildRels.forEach(r => {
    if (!childToParents[r.to]) childToParents[r.to] = [];
    childToParents[r.to].push(r.from);
  });

  Object.entries(childToParents).forEach(([childId, parentIds]) => {
    if (coveredChildren.has(idMap[childId])) return;
    parentIds.forEach(pid => {
      const parent = memberMap[pid];
      const fam = { husb: null, wife: null, children: [idMap[childId]] };
      if (parent?.gender === 'male') fam.husb = idMap[pid];
      else fam.wife = idMap[pid];
      families.push(fam);
      coveredChildren.add(idMap[childId]);
    });
  });

  return families;
}

// Import GEDCOM
app.post('/api/trees/:treeId/import/gedcom', authenticate, requireTreePermission('member:edit'), (req, res) => {
  const { gedcom } = req.body;
  if (!gedcom) return res.status(400).json({ error: 'gedcom field required (GEDCOM text content)' });
  const treeId = req.params.treeId;

  try {
    const { individuals, familyRecs } = parseGedcom(gedcom);
    const members = read('members.json');
    const relationships = read('relationships.json');

    // Create members
    const gedIdToNewId = {};
    let imported = 0;
    individuals.forEach(indi => {
      const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      gedIdToNewId[indi.id] = id;
      const member = {
        id, treeId,
        firstName: indi.firstName || 'Unknown',
        lastName: indi.lastName || '',
        gender: indi.sex === 'M' ? 'male' : indi.sex === 'F' ? 'female' : 'other',
        birthDate: indi.birthDate || '',
        deathDate: indi.deathDate || '',
        deceased: !!indi.deathDate || indi.deceased,
        createdBy: req.user.id,
        createdAt: new Date().toISOString()
      };
      members.push(member);
      imported++;
    });

    // Create relationships from FAM records
    let relsCreated = 0;
    familyRecs.forEach(fam => {
      const husbId = fam.husb ? gedIdToNewId[fam.husb] : null;
      const wifeId = fam.wife ? gedIdToNewId[fam.wife] : null;

      // Spouse relationship
      if (husbId && wifeId) {
        relationships.push({ id: `r_${Date.now()}_${Math.random().toString(36).slice(2,8)}`, treeId, from: husbId, to: wifeId, type: 'spouse' });
        relationships.push({ id: `r_${Date.now()}_${Math.random().toString(36).slice(2,8)}`, treeId, from: wifeId, to: husbId, type: 'spouse' });
        relsCreated++;
      }

      // Parent-child relationships
      fam.children.forEach(childGedId => {
        const childId = gedIdToNewId[childGedId];
        if (!childId) return;
        [husbId, wifeId].filter(Boolean).forEach(parentId => {
          relationships.push({ id: `r_${Date.now()}_${Math.random().toString(36).slice(2,8)}`, treeId, from: parentId, to: childId, type: 'parent' });
          relationships.push({ id: `r_${Date.now()}_${Math.random().toString(36).slice(2,8)}`, treeId, from: childId, to: parentId, type: 'child' });
          relsCreated++;
        });
      });
    });

    write('members.json', members);
    write('relationships.json', relationships);

    res.json({ ok: true, imported, relationshipsCreated: relsCreated });
  } catch (err) {
    res.status(400).json({ error: 'Failed to parse GEDCOM: ' + err.message });
  }
});

function parseGedcom(text) {
  const lines = text.split(/\r?\n/);
  const individuals = [];
  const familyRecs = [];
  let current = null;
  let currentType = null;
  let subTag = null;

  for (const line of lines) {
    const match = line.match(/^(\d+)\s+(@\S+@\s+)?(\S+)(.*)$/);
    if (!match) continue;
    const level = parseInt(match[1]);
    const tag = match[3];
    const value = (match[4] || '').trim();
    const xref = match[2]?.trim();

    if (level === 0) {
      if (current) {
        if (currentType === 'INDI') individuals.push(current);
        else if (currentType === 'FAM') familyRecs.push(current);
      }
      current = null; currentType = null; subTag = null;
      if (tag === 'INDI') { currentType = 'INDI'; current = { id: xref, firstName: '', lastName: '' }; }
      else if (tag === 'FAM') { currentType = 'FAM'; current = { id: xref, husb: null, wife: null, children: [] }; }
    } else if (level === 1 && current) {
      subTag = tag;
      if (currentType === 'INDI') {
        if (tag === 'NAME') {
          const nameMatch = value.match(/^(.+?)\s*\/(.+?)\//);
          if (nameMatch) { current.firstName = nameMatch[1].trim(); current.lastName = nameMatch[2].trim(); }
          else { current.firstName = value.replace(/\//g, '').trim(); }
        }
        else if (tag === 'SEX') current.sex = value;
        else if (tag === 'BIRT') subTag = 'BIRT';
        else if (tag === 'DEAT') { subTag = 'DEAT'; current.deceased = true; }
      } else if (currentType === 'FAM') {
        if (tag === 'HUSB') current.husb = value;
        else if (tag === 'WIFE') current.wife = value;
        else if (tag === 'CHIL') current.children.push(value);
      }
    } else if (level === 2 && current && currentType === 'INDI') {
      if (tag === 'DATE' && subTag === 'BIRT') current.birthDate = parseGedcomDate(value);
      else if (tag === 'DATE' && subTag === 'DEAT') current.deathDate = parseGedcomDate(value);
    }
  }
  if (current) {
    if (currentType === 'INDI') individuals.push(current);
    else if (currentType === 'FAM') familyRecs.push(current);
  }
  return { individuals, familyRecs };
}

function parseGedcomDate(str) {
  if (!str) return '';
  const months = { JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12' };
  const parts = str.trim().split(/\s+/);
  if (parts.length === 3) {
    const [d, m, y] = parts;
    if (months[m]) return `${y}-${months[m]}-${d.padStart(2, '0')}`;
  } else if (parts.length === 2) {
    const [m, y] = parts;
    if (months[m]) return `${y}-${months[m]}-01`;
  } else if (parts.length === 1 && /^\d{4}$/.test(parts[0])) {
    return `${parts[0]}-01-01`;
  }
  return '';
}

// ─── Start server ─────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => console.log(`🌳 Family Tree running at http://0.0.0.0:${PORT}`));
}

module.exports = app;
