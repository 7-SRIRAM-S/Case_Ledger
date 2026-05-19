# ⚖️ Case Ledger — Legal Firm CRM

A full-stack, single-page legal firm CRM application built with **Node.js + Express** on the backend and **vanilla HTML/CSS/JS** on the frontend. No build tools, no frameworks — just a single HTML file and a Node server.

---

## Features

### Core Entities (8)

| Entity | ID Prefix | Description |
|---|---|---|
| **Cases** | `CASE-` | Full case lifecycle — title, practice area, status, priority, statute of limitations, lead attorney, client |
| **Clients** | `CLI-` | Individual and corporate clients with contact info, billing addresses |
| **Attorneys** | `ATT-` | Bar number, specialisation, hourly rates, office location |
| **Court Dates** | `CD-` | Court calendar — hearings, trials, mediations, motions with date/time/type |
| **Billing** | `INV-` | Time entries with hours, rates, categories, payment status, invoice numbers |
| **Documents** | `DOC-` | Document management — file type, version, confidentiality flags |
| **Tasks** | `TSK-` | Assignable tasks with due dates, priorities, categories, status tracking |
| **Notes** | `NOTE-` | Case notes with privilege flags, author tracking, note types |

### Frontend

- **Dashboard** — 6 KPI cards, upcoming court dates, tasks in progress, cases by practice area, attorney utilisation, billing overview, recent activity
- **Cases** — Searchable list with status/area/priority filters, sortable columns, pagination. Detail view with 6 tabs (overview, timeline, billing, documents, tasks, notes)
- **Clients** — List + detail with avatar, stats, associated cases, CRUD modal with email validation
- **Attorneys** — List + detail with assigned cases, billing stats, CRUD modal
- **Court Calendar** — Date/time sorting, type badges, upcoming highlighting
- **Billing & Hours** — Stats, full table, auto-fill rates from attorney
- **Documents** — Table with confidential indicators, CRUD modal
- **Tasks** — Overdue highlighting, quick complete action
- **Notes** — Card grid layout, privileged indicator
- **Reports** — 5 tabbed views: Revenue & Billing, Caseload Analysis, Attorney Performance, Task Overview, Accounts Aging
- **Settings** — General (theme, shortcuts), Display (font size/family/spacing/zoom), Accessibility (high contrast, reading mask), Language, About

### Design System

- CSS custom properties with light/dark mode and high-contrast mode
- Spacing scale, typography scale, border radius, shadows
- Reusable components: cards, stat cards, badges, buttons, avatars, tables, tabs, modals, toasts, confirm dialogs, pagination, progress bars, skeletons, spinners

### Accessibility

- Skip-to-content link
- ARIA landmarks (`navigation`, `main`, `banner`), `aria-live` regions, `aria-current="page"`, `role="dialog"` / `role="alertdialog"`
- Keyboard navigation: `Cmd/Ctrl+K` for search, `Escape` to close modals, `Arrow ↑/↓` to navigate table rows, `Enter` to select, `Tab` focus trap in modals
- Visible `:focus-visible` ring (accent gold, 3px, 2px offset)
- Reading mask (follows cursor to reduce visual noise)
- Font size, font family (system / OpenDyslexic / Atkinson Hyperlegible / mono), letter spacing, line height, zoom controls
- `prefers-reduced-motion` respected

### Internationalisation (i18n)

- 3 locales: **English**, **Arabic** (RTL), **Spanish**
- `t()` helper with `data-i18n` / `data-i18n-placeholder` attributes
- CSS logical properties (`inset-inline-start`, `margin-inline-start`) for automatic RTL layout
- `Intl.DateTimeFormat` / `Intl.NumberFormat` for locale-aware date, number, and currency formatting

### Responsive

- **Desktop** (>1024px) — sidebar + main area
- **Tablet** (768–1024px) — collapsible sidebar overlay, stacked toolbar, 2-column stat grid
- **Mobile** (<768px) — bottom navigation bar, single-column layout, full-width modals, stacked pagination
- **Tiny** (<380px) — further size reductions

### Real-time

- WebSocket connection with auto-reconnect (3s retry)
- Broadcasts create/update/delete events to all connected clients
- Live toast notifications on data changes

### Print

- `@media print` stylesheet — hides chrome, removes shadows, optimises tables

---

## Project Structure

```
case_ledger/
├── server.js              # Express API + WebSocket server (532 lines)
├── package.json           # express + ws dependencies
├── public/
│   └── index.html         # Single-page frontend (~4,600 lines)
└── README.md
```

---

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v16 or later

### Install & Run

```bash
cd samples/html/verticals/case_ledger
npm install
node server.js
```

Open **http://localhost:3000** in your browser.

> The server seeds realistic sample data on startup: **8 attorneys, 20 clients, 18 cases, 22 court dates, 25 billing entries, 20 documents, 22 tasks, and 18 notes**.

### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP & WebSocket port |

---

## API Reference

All endpoints return JSON. List endpoints support query parameters for **search**, **filtering**, **sorting**, and **pagination**.

### CRUD Endpoints (all 8 entities)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/{entity}` | List with search/filter/sort/pagination |
| `GET` | `/api/{entity}/:id` | Get by ID |
| `POST` | `/api/{entity}` | Create |
| `PUT` | `/api/{entity}/:id` | Update |
| `DELETE` | `/api/{entity}/:id` | Delete |

**Entities:** `cases`, `clients`, `attorneys`, `court-dates`, `billing`, `documents`, `tasks`, `notes`

#### Query Parameters (GET list)

| Param | Example | Description |
|---|---|---|
| `search` | `?search=smith` | Full-text search across all string fields |
| `status` | `?status=Active` | Filter by status |
| `sort` | `?sort=createdAt` | Sort field |
| `order` | `?order=desc` | Sort direction (`asc` / `desc`) |
| `page` | `?page=2` | Page number (default: 1) |
| `limit` | `?limit=10` | Items per page (default: 25) |

### Specialised Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/stats` | Dashboard stats (cases, clients, billing, tasks, pipeline, attorney utilisation) |
| `GET` | `/api/search?q=term` | Global search across all entities |
| `GET` | `/api/cases/:id/timeline` | Chronological timeline of all activity on a case |
| `GET` | `/api/cases/:id/billing-summary` | Billing breakdown by category for a case |

### WebSocket

Connect to `ws://localhost:3000`. Messages are JSON:

```json
{
  "type": "case_created",
  "entity": "cases",
  "data": { ... },
  "timestamp": "2026-05-08T..."
}
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express 4.18, ws 8.16 |
| Frontend | Vanilla HTML, CSS, JavaScript (single file) |
| Data | In-memory (resets on server restart) |
| Routing | Hash-based (`#/dashboard`, `#/cases/:id`, `#/settings/:section`) |
| Real-time | WebSocket with broadcast |

---

## License

MIT
