# 🔐 Permissions UI — Design Spec (JP-228)

## Overview
UI for managing tree access: inviting collaborators, assigning roles, sharing links, and viewing pending invitations. Already implemented in the app — this spec documents the design decisions and provides guidance for polish.

---

## Components

### 1. Tree Selector (Topbar)
- **Location**: Topbar, center-left after logo
- **Elements**: `<select>` dropdown showing tree name + role, ＋ button (new tree), ⚙ button (manage), ✉ button (pending invites)
- **Button style**: 32px icon buttons, `surface2` bg, `border` border, `radius: md`
- **Invite badge**: Red dot (`danger` bg) on ✉ with count, hidden when 0

### 2. Manage Tree Modal (⚙ button)
- **Size**: 520px max-width
- **Tabs**: Collaborators | Invitations | Share Links | Privacy
- **Tab bar**: Same style as auth tabs — bordered container, accent active state

#### Collaborators Tab
- List of users with role badge
- Each item: `bg` background, `radius: lg`, 8px 12px padding, 6px margin-bottom
- Layout: name left, role select + remove button right
- Owner cannot be removed, shown with "OWNER" label in `accent` color
- Role change: inline `<select>` with options: Editor, Contributor, Viewer
- Remove: small danger button

#### Invitations Tab
- List of pending outgoing invitations
- Each item shows email + assigned role + "Revoke" button
- **Send form**: inline row at bottom — email input + role select + "Invite" button
- Role options: Editor, Contributor, Viewer (not Owner)

#### Share Links Tab
- List of active share links
- Each shows: token (monospace, `accent` color), role, creation date, status
- Copy URL button per link, Revoke button
- **Create form**: inline row — role select + "Create Link" button

#### Privacy Tab
- Simple toggle: "Hide birth dates & bios of living members from viewers"
- Description text explaining the behavior
- Checkbox with accent color (`accent-color: var(--accent)`)
- Changes save immediately on toggle

### 3. Pending Invitations Modal (✉ button)
- **Size**: 440px max-width
- Lists invitations received by current user
- Each item: tree name + inviter + role offered
- Action buttons: Accept (primary) + Decline (danger), 4px 12px padding

### 4. Create Tree Modal (＋ button)
- **Size**: 400px max-width
- Fields: Tree Name (required), Description (optional)
- Standard form layout with Cancel + Create buttons

---

## Role Badges
| Role | Display | Color Treatment |
|------|---------|----------------|
| Owner | `OWNER` | `accent` text, uppercase, 11px semibold |
| Editor | `editor` | Standard `text2` |
| Contributor | `contributor` | Standard `text2` |
| Viewer | `viewer` | Standard `text2` |

---

## Privacy Indicator
When privacy is enabled for a tree:
- Sidebar dates show `🔒 Private` instead of birth/death dates for living members
- Tree node dates show `🔒` icon
- Only affects Viewer role; Owner/Editor/Contributor see full data

---

## Interaction Patterns
1. **Invite flow**: Owner clicks ⚙ → Invitations tab → enters email + role → clicks Invite → toast confirmation
2. **Accept invite**: User sees badge on ✉ → clicks → sees invitation → Accept → tree appears in selector
3. **Share link**: Owner clicks ⚙ → Share Links → Create → copies URL → shares externally
4. **Role change**: Owner clicks ⚙ → Collaborators → changes role via dropdown → immediate save

---

## States
- **Empty collaborators**: "Only you have access. Invite others below."
- **Empty invitations**: "No pending invitations."
- **Empty share links**: "No active share links."
- **No pending invites**: Badge hidden (count=0)
- **Loading**: Use existing toast pattern for feedback
- **Error**: Toast with `error` class
