# TravelWheels India — Full-Stack Website, PWA & Admin Panel

Complete production-ready booking system with:
- **Customer Website & Installable Mobile App (PWA)** — Outstation, Local, Airport & Tour bookings with live fare estimation
- **Admin Dashboard (`/admin` or click "Admin" in header)** — Manage bookings, assign drivers/cab numbers, edit fleet rates & availability, manage tour packages, view inquiries, and export CSV reports
- **REST API Backend (Node.js + Express + SQLite)** — Auto-creates and seeds the database on startup

---

## Option 1: Live Karna (Free — 3 Minute Me Render.com Par)

1. Is ZIP folder ko extract karein.
2. GitHub par ek naya repository banayein (e.g. `travelwheels-india`) aur saari extracted files upload kar dein.
3. [https://render.com](https://render.com) par account banayein (GitHub se sign in karein).
4. **New + → Blueprint** click karein aur apna GitHub repo select karein (`render.yaml` saari settings auto-detect kar lega).
5. **Environment** me `ADMIN_PASSWORD` apna strong password set kar dein (default: `tw2026`).
6. **Apply** dabayein — 2–3 minute me aapki live website + admin panel link ready!

> **Note:** Render ke free plan par local SQLite file restart ke baad reset ho sakti hai. Permanent data ke liye Render Paid Disk attach karein (`/data/travelwheels.db`) ya Railway/VPS par chalayein.

---

## Option 2: Apne Computer / VPS Par Chalana

```bash
npm install
ADMIN_PASSWORD=YourStrongPassword npm start
```
Open: **http://localhost:3000**
Admin Login: Header me **Admin** button dabayein aur apna `ADMIN_PASSWORD` enter karein.

---

## REST API Endpoints

### Public
- `GET /api/bootstrap` — Fleet, tour packages & business settings
- `POST /api/bookings` — Create a new booking (returns Booking ID `TW-XXXXXX`)
- `GET /api/bookings/:id` — Lookup booking status by Booking ID
- `POST /api/inquiries` — Submit callback inquiry

### Admin (Requires `Authorization: Bearer <token>`)
- `POST /api/admin/login` — `{ password }` → returns bearer token
- `POST /api/admin/logout` — Revoke session token
- `GET /api/admin/dashboard` — KPIs, all bookings, inquiries, fleet, packages, settings
- `PATCH /api/admin/bookings/:id` — Update status, driverName, driverPhone, cabNumber, finalFare, notes
- `DELETE /api/admin/bookings/:id` — Delete booking
- `PUT /api/admin/fleet/:id` — Update rates & availability
- `POST /api/admin/packages` — Create tour package
- `PUT /api/admin/packages/:id` — Update tour package
- `DELETE /api/admin/packages/:id` — Delete tour package
- `PATCH /api/admin/inquiries/:id` — Update inquiry status (`New`, `Contacted`, `Resolved`)
- `PUT /api/admin/settings` — Update phone, whatsapp, tagline, brandName
- `GET /api/admin/export/bookings.csv` — Download CSV report
