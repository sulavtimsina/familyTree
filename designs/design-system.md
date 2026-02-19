# 🌳 Family Tree — Design System v1.0

## Overview
A dark-first design system for the Family Tree app. Warm, approachable feel using green accent on deep slate backgrounds. Designed for clarity when viewing complex family structures.

---

## 🎨 Color Palette

### Dark Theme (Default)
| Token | Value | Usage |
|-------|-------|-------|
| `bg` | `#0f172a` | Page background |
| `surface` | `#1e293b` | Cards, sidebar, topbar, modals |
| `surface2` | `#334155` | Hover states, secondary surfaces |
| `text` | `#f1f5f9` | Primary text |
| `text2` | `#94a3b8` | Secondary text, labels, dates |
| `accent` | `#22c55e` | Primary actions, links, highlights |
| `accent2` | `#16a34a` | Accent hover state |
| `danger` | `#ef4444` | Delete, errors, destructive actions |
| `border` | `#475569` | Borders, dividers, tree edge lines |

### Gender Colors
| Token | Value | Usage |
|-------|-------|-------|
| `male` | `#3b82f6` | Male avatar bg, node accent |
| `female` | `#ec4899` | Female avatar bg, node accent |
| `other` | `#a855f7` | Other/unspecified gender |

### Relationship Colors
- **Parent-child edges**: `border` color (`#475569`), solid 2px
- **Spouse edges**: `accent` (`#22c55e`), dashed `6 4`
- **Sibling edges**: `other` (`#a855f7`), dashed `4 4`, 50% opacity

---

## 📝 Typography

**Font Stack**: `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`

| Element | Size | Weight | Color |
|---------|------|--------|-------|
| App title (h1) | 28px | Bold (700) | `text` + `accent` for "Tree" |
| Section title (h2) | 18px | Semibold (600) | `text` |
| Sidebar heading (h3) | 14px | Semibold (600) | `text2`, uppercase, 1px letter-spacing |
| Modal heading (h3) | 20px | Semibold (600) | `text` |
| Body text | 14px | Medium (500) | `text` |
| Labels | 13px | Regular (400) | `text2` |
| Small text / dates | 11px | Regular (400) | `text2` |
| Buttons | 15px | Semibold (600) | White on accent |
| Small buttons | 13px | Semibold (600) | — |

---

## 📐 Spacing & Layout

### App Layout
- **Topbar**: 12px vertical / 24px horizontal padding, `surface` bg, bottom border
- **Sidebar**: 280px fixed width, `surface` bg, right border, 20px padding
- **Tree area**: Fills remaining space, `bg` color, infinite canvas with pan/zoom

### Component Spacing
- Form groups: 16px margin-bottom
- Modal padding: 32px
- Card/item padding: 10-12px
- Between sections: 16-24px
- Button gaps: 12px in modal actions, 6-8px in inline forms

### Border Radius Scale
| Token | Value | Usage |
|-------|-------|-------|
| `sm` | 4px | Tags, small badges |
| `md` | 6px | Small buttons, select inputs |
| `lg` | 8px | Inputs, buttons, items, tabs |
| `xl` | 12px | Cards, modals, tree nodes |
| `full` | 50% | Avatars |

---

## 🧱 Components

### Buttons
| Variant | Background | Hover | Text |
|---------|-----------|-------|------|
| Primary | `accent` | `accent2` | White |
| Secondary | `surface2` | `border` | `text` |
| Danger | `danger` | — | White |
| Facebook | `#1877f2` | `#1565c0` | White |

All buttons: `border-radius: 8px`, `padding: 12px`, `font-weight: 600`, `cursor: pointer`, `transition: all .2s`

**Small buttons**: `padding: 6px 16px`, `font-size: 13px`, `border-radius: 6px`

### Inputs
- Background: `bg`
- Border: `1px solid border`
- Focus: `border-color: accent`
- Padding: `12px 16px`
- Border-radius: `8px`
- Font size: `15px`
- Color: `text`

### Modals
- Overlay: `rgba(0,0,0,0.6)` fixed full-screen
- Content: `surface` bg, `radius: xl`, `padding: 32px`, `shadow: lg`
- Max-widths: Small `400px`, Default `480px`, Medium `520px`
- Close via Cancel button or overlay click

### Tree Nodes
- Size: 170px × ~110px
- Background: `surface`
- Border: `2px solid border`
- Hover: `border-color: accent`, glow shadow
- Dragging: `z-index: 50`, `border-color: accent`, heavy shadow
- Contains: avatar circle (48px), name (14px semibold), dates (11px)
- Cursor: grab / grabbing when dragging

### Avatars
| Size | Dimensions | Usage |
|------|-----------|-------|
| Small | 36px | Sidebar member list |
| Medium | 48px | Tree node, modal |

- Round (`border-radius: 50%`)
- Background: gender color
- Content: first letter of name (white, bold) or photo (`object-fit: cover`)

### Tabs (Auth & Manage Tree)
- Container: `border: 1px solid border`, `border-radius: 8px`, overflow hidden
- Tab: equal flex, `padding: 8-10px`, centered text
- Active: `bg: accent`, `color: white`
- Inactive: transparent bg, `color: text2`

### Toast Notifications
- Fixed bottom-right, `padding: 12px 24px`
- Success: `accent` bg
- Error: `danger` bg
- Animation: slide-in from bottom
- Auto-dismiss: 3 seconds

### Sidebar Member Items
- `padding: 10px 12px`, `border-radius: 8px`
- Hover/selected: `surface2` bg
- Layout: avatar + name/dates flex row, 12px gap

### Search & Filter Bar
- Search input: full width, 8px 12px padding, 13px font
- Filter row: flex with 6px gap, two selects
- Clear button: `accent` colored text link

---

## 🌲 Tree Visualization

### Canvas
- Infinite pan (mouse drag on background)
- Scroll wheel zoom (0.2x–3x)
- Zoom controls: bottom-right stack of 36px buttons

### Node Layout (Auto-layout)
- Horizontal gap: 50px
- Vertical gap (generations): 100px
- Centered horizontally at x=400
- Roots (no parents) at top, generations flow down
- Spouses placed side-by-side in same generation

### Edge Drawing
- SVG paths, 2px stroke
- Parent→child: curved bezier (vertical)
- Spouse: horizontal dashed line
- Sibling: subtle arc above nodes, 50% opacity

### Interactions
- Click node → open edit modal
- Drag node → reposition (edges follow in real-time)
- Search highlights matching nodes (yellow glow), dims non-matches (20% opacity)

---

## 🔐 Auth Screens

### Login/Register Box
- Centered vertically and horizontally
- Max-width: 420px
- Surface bg with large shadow
- Tab switcher between Login/Register
- Facebook OAuth button with blue styling
- Demo credentials hint at bottom (12px, `text2`)

---

## 📱 Responsive Notes
Currently optimized for desktop. Sidebar collapses would be needed for mobile. Modal max-widths prevent overflow on smaller screens.

---

## 🎯 Design Principles
1. **Clarity over decoration** — family trees are complex, the UI should reduce noise
2. **Gender-coded but not gendered** — colors help quick scanning, "other" option always available
3. **Direct manipulation** — drag nodes, click to edit, inline interactions
4. **Dark-first** — easier on eyes for extended family research sessions
5. **Relationship-centric** — edges are first-class visual elements, not afterthoughts
