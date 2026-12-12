# Office → Godown Dispatch (UI demo)

Interactive pre-sales demo for a building-material store: **only orders approved by the office are printed at the godown, and only that exact approved material leaves the gate.**

Bilingual (Marathi + English), mobile and desktop responsive, styled with the CrusherDesk design system (orange accent, Hanken Grotesk + Noto Sans Devanagari).

## Views
1. **Office** ("Owner's Control Center") – 3 KPIs (Today's Approved · Waiting at Godown · Dispatched), a compact new-order form (party, **optional** vehicle no., one row per material: material + qty + auto-matched unit) and a Live Dispatch Feed with All / Waiting / Printed / Dispatched filters, status pill, one latest timestamp and the loading-photo thumbnail (tap for a lightbox).
2. **Godown** ("Focused Loading Terminal") – always opens on the live queue: 2-stat bar, sound toggle, new-order alert + beep. Each card shows one primary action: **Print Slip**, then optional **Loading Photo** and **Material Out** (Reprint is a small secondary button). If the office left the vehicle blank, the card has a big *Enter Vehicle No.* box (the slip prints once it is filled; the pencil icon changes it if another truck arrives). *Today's Dispatched* is a collapsible list below the queue.
3. **Dispatch slip** – 80mm thermal slip (`@media print`) in the language on screen (Marathi by default on the Godown, English when toggled): each material once, vehicle included; reprints are marked DUPLICATE.
4. **Gate-Out Log** (Office only) – dispatched loads only (the tab badge counts the same rows): Slip & Party, Vehicle & Photo, Approved Items, Gate-Out Time (cards on mobile) plus **Export CSV** for today.

Photo proof: **Add Loading Photo** opens the rear camera on a phone (`capture="environment"`); **Use sample photo** attaches a clean sample image in one tap for laptop demos. Photos are shrunk to a max 400px JPEG (about 30 KB) so they sync over localStorage / BroadcastChannel / WebSocket; only the 12 newest orders keep theirs.

## How sync works
No database. State lives in `localStorage` and is pushed to other tabs with `BroadcastChannel` (open Office in one tab and Godown in another: `/#/office`, `/#/godown`).
For a **phone**, click **Connect phone** in the header: it creates a room link/QR. Rooms are a tiny Cloudflare Durable Object (`worker/index.ts`) that relays the same actions over WebSocket; idle rooms delete themselves after 7 days.

## 5-minute walkthrough
1. Open Office on the laptop, Godown on the phone (Connect phone → scan QR) or in a second tab.
2. Toggle मराठी / EN. The Godown screen defaults to Marathi.
3. **+ Fill example** (press it twice for an order with no vehicle) → **Approve & Send to Godown**. It appears on the Godown instantly with an alert.
4. Godown: type the vehicle no. if asked → **Print Slip** → **Print Now** (80mm slip preview).
5. Godown: **Use sample photo** (or the camera) → **Material Out**. Office flips to *Material Dispatched* with the photo thumbnail; the Gate-Out Log updates and **Export CSV** downloads it.

Footer **Reset Demo** restores the 3 sample orders. Add `?store=Client Name` to the link to rebrand for a client.

## Develop
```
pnpm install
pnpm dev          # Vite (single-browser sync only)
pnpm test         # dispatch-rules unit tests
pnpm build && pnpm exec wrangler dev   # full stack incl. phone rooms
pnpm ship         # build + embed site + deploy to Cloudflare Workers
```
