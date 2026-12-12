# Office → Godown Dispatch (UI demo)

Interactive pre-sales demo for a building-material store: **only orders approved by the office are printed at the godown, and only that exact approved material leaves the gate.**

Bilingual (Marathi + English), mobile and desktop responsive, styled with the CrusherDesk design system (orange accent, Hanken Grotesk + Noto Sans Devanagari).

## Views
1. **Office** – new-order form (party, vehicle, and a dynamic list of material lines: material + quantity + auto-matched unit; add/remove rows, min 1) + live dispatch status.
2. **Godown** – mobile-first queue for kamgars: new-order alert + beep, big **Print Slip** and **Material Out** buttons. Material Out unlocks only after the slip is printed.
3. **Dispatch slip** – 80mm thermal slip (`@media print`), single column, always bilingual. One slip no. + vehicle with every approved item numbered underneath; reprints are marked DUPLICATE.
4. **Daily Gate-Out Log** – totals + per-load timeline proving no unapproved load left.

## How sync works
No database. State lives in `localStorage` and is pushed to other tabs with `BroadcastChannel` (open Office in one tab and Godown in another: `/#/office`, `/#/godown`).
For a **phone**, click **Connect phone** in the header: it creates a room link/QR. Rooms are a tiny Cloudflare Durable Object (`worker/index.ts`) that relays the same actions over WebSocket; idle rooms delete themselves after 7 days.

## 5-minute walkthrough
1. Open Office on the laptop, Godown on the phone (Connect phone → scan QR) or in a second tab.
2. Toggle मराठी / EN. The Godown screen defaults to Marathi.
3. **Fill example** → **Approve & Send to Godown**. It appears on the Godown instantly with an alert.
4. Godown: **Print Slip** → **Print Now** (80mm slip preview).
5. Godown: **Material Out**. Office flips to *Material Dispatched* with a timestamp; the Gate-Out Log updates.

Footer **Reset Demo** restores the 3 sample orders. Add `?store=Client Name` to the link to rebrand for a client.

## Develop
```
pnpm install
pnpm dev          # Vite (single-browser sync only)
pnpm test         # dispatch-rules unit tests
pnpm build && pnpm exec wrangler dev   # full stack incl. phone rooms
pnpm ship         # build + embed site + deploy to Cloudflare Workers
```
