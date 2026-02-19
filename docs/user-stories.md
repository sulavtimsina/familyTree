# Family Tree App — User Stories & Acceptance Criteria
**Sprint 2 | Written by PO | Feb 18, 2026**

---

## Epic: Authentication & Onboarding

### US-1: Local Registration & Login
**As a** new user, **I want to** register with email/password and log in, **so that** I can securely access my family tree.

**Acceptance Criteria:**
- [ ] Registration form with name, email, password fields
- [ ] Password minimum 6 characters with inline validation
- [ ] Duplicate email shows clear error message
- [ ] Successful registration auto-logs user in
- [ ] Login form with email + password
- [ ] Invalid credentials show "Invalid email or password" error
- [ ] Logged-in user sees dashboard, not login screen
- [ ] Logout button clears session and returns to login

### US-2: Facebook OAuth Login (JP-212)
**As a** user, **I want to** log in with Facebook, **so that** I can skip manual registration.

**Acceptance Criteria:**
- [ ] "Login with Facebook" button on login screen
- [ ] Clicking initiates Facebook OAuth flow (or dummy simulation)
- [ ] First-time FB login creates account automatically
- [ ] Returning FB user logs into existing account
- [ ] FB user lands on dashboard after login
- [ ] FB user can use all features same as local user

---

## Epic: Family Member Management

### US-3: Add Family Members
**As a** user, **I want to** add family members with their details, **so that** I can build my family tree.

**Acceptance Criteria:**
- [ ] "Add Member" button visible on dashboard/tree view
- [ ] Form with fields: first name (required), last name, birth date, death date, gender, bio, photo
- [ ] Gender options: male, female, other
- [ ] Validation: first name required, shows error if missing
- [ ] Saved member appears in member list and tree immediately
- [ ] Date picker for birth/death dates

### US-4: Edit Family Members
**As a** user, **I want to** edit a family member's details, **so that** I can correct or update information.

**Acceptance Criteria:**
- [ ] Click member to open edit view/modal
- [ ] All fields editable inline or in modal
- [ ] Changes saved via API and reflected immediately
- [ ] Cancel discards unsaved changes

### US-5: Delete Family Members
**As a** user, **I want to** delete a family member, **so that** I can remove incorrect entries.

**Acceptance Criteria:**
- [ ] Delete button/option on member detail
- [ ] Confirmation dialog: "This will also remove all relationships for this person"
- [ ] Deleting removes the member AND all their relationships
- [ ] Member disappears from tree and list

### US-6: Photo Upload for Members (JP-216)
**As a** user, **I want to** upload a photo for each family member, **so that** my tree is visually rich.

**Acceptance Criteria:**
- [ ] Photo upload field in add/edit member form
- [ ] Accepts JPEG, PNG (max 5MB)
- [ ] Photo displayed on member card and in tree node
- [ ] Default avatar/silhouette when no photo uploaded
- [ ] Can replace or remove existing photo

---

## Epic: Relationships

### US-7: Create Relationships Between Members
**As a** user, **I want to** define relationships between family members, **so that** the tree structure is accurate.

**Acceptance Criteria:**
- [ ] UI to select two members and define relationship type
- [ ] Relationship types: parent, child, spouse, sibling
- [ ] Cannot create relationship with self (shows error)
- [ ] Cannot create duplicate relationship (shows error)
- [ ] Inverse relationship auto-created (parent↔child, spouse↔spouse, sibling↔sibling)
- [ ] Relationship visible in both members' detail views

### US-8: Delete Relationships
**As a** user, **I want to** remove a relationship, **so that** I can fix incorrect connections.

**Acceptance Criteria:**
- [ ] Delete option on relationship in member detail
- [ ] Deleting removes both directions (inverse too)
- [ ] Tree updates to reflect removed connection

---

## Epic: Tree Visualization (JP-213)

### US-9: Interactive Tree View
**As a** user, **I want to** see my family as an interactive tree diagram, **so that** I can visualize relationships at a glance.

**Acceptance Criteria:**
- [ ] Tree renders all members as nodes connected by relationship edges
- [ ] Parent-child shown vertically (parents above children)
- [ ] Spouses shown side-by-side with connector
- [ ] Siblings shown at same level
- [ ] Tree is pannable and zoomable
- [ ] Click a node to view/edit member details
- [ ] Empty state: clear prompt to add first family member

### US-10: Drag-and-Drop Tree Interaction
**As a** user, **I want to** drag nodes in the tree, **so that** I can rearrange the layout for clarity.

**Acceptance Criteria:**
- [ ] Drag a member node to reposition
- [ ] Connections (edges) follow the dragged node
- [ ] Positions persist or auto-layout resets gracefully

---

## Epic: Search & Filter (JP-217)

### US-11: Search and Filter Family Members
**As a** user, **I want to** search and filter my family members, **so that** I can quickly find someone in a large tree.

**Acceptance Criteria:**
- [ ] Search bar on dashboard/tree view
- [ ] Searches by first name, last name
- [ ] Results highlight or filter in real-time as user types
- [ ] Filter by gender, living/deceased
- [ ] Clear search restores full view

---

## Epic: Export (JP-218)

### US-12: Export Tree as Image or PDF
**As a** user, **I want to** export my family tree as an image or PDF, **so that** I can share or print it.

**Acceptance Criteria:**
- [ ] "Export" button on tree view
- [ ] Options: PNG image, PDF document
- [ ] Export captures the full tree (not just visible viewport)
- [ ] Exported file includes member names and relationship lines
- [ ] Download triggers automatically after generation

---

## Epic: UI/UX Design System (JP-211)

### US-13: Consistent Design System
**As a** user, **I want** the app to look polished and consistent, **so that** it feels professional and easy to use.

**Acceptance Criteria:**
- [ ] Consistent color palette, typography, spacing across all screens
- [ ] Responsive layout (works on desktop and tablet)
- [ ] Login, dashboard, tree view, member forms all follow design system
- [ ] Accessible: proper contrast, focus states, keyboard navigation
- [ ] Loading states for API calls
- [ ] Error states with clear messaging
