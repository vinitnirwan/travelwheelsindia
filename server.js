const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'tw2026';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'travelwheels.db');

// Ensure DB directory exists
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Failed to open SQLite database:', err.message);
    process.exit(1);
  }
  console.log('Connected to SQLite database at', DB_PATH);
});

// Promise helpers for sqlite3
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

// Constant-time password compare
function verifyPassword(input) {
  const a = crypto.createHash('sha256').update(String(input || '')).digest();
  const b = crypto.createHash('sha256').update(String(ADMIN_PASSWORD)).digest();
  return crypto.timingSafeEqual(a, b);
}

// Escape CSV cell safely (prevents formula injection too)
function csvCell(val) {
  let s = String(val == null ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

// Initialize schema & seed data
async function initDB() {
  await run(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS fleet (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    badge TEXT NOT NULL,
    seats TEXT NOT NULL,
    bags TEXT NOT NULL,
    perKm REAL NOT NULL,
    allowance REAL NOT NULL,
    local8h REAL NOT NULL,
    local12h REAL NOT NULL,
    airport REAL NOT NULL,
    ac TEXT NOT NULL,
    ideal TEXT NOT NULL,
    img TEXT NOT NULL,
    available INTEGER NOT NULL DEFAULT 1,
    sortOrder INTEGER NOT NULL DEFAULT 0
  )`);

  await run(`CREATE TABLE IF NOT EXISTS packages (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    route TEXT NOT NULL,
    duration TEXT NOT NULL,
    distance REAL NOT NULL,
    vehicleId TEXT NOT NULL,
    indicativePrice REAL NOT NULL,
    highlights TEXT NOT NULL,
    img TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  )`);

  await run(`CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    tripType TEXT NOT NULL,
    tripLabel TEXT NOT NULL,
    vehicleId TEXT NOT NULL,
    vehicleName TEXT NOT NULL,
    pickup TEXT NOT NULL,
    dropLocation TEXT NOT NULL,
    travelDate TEXT NOT NULL,
    distanceKm REAL,
    customerName TEXT NOT NULL,
    customerPhone TEXT NOT NULL,
    estimatedFare REAL NOT NULL,
    finalFare REAL,
    status TEXT NOT NULL DEFAULT 'Pending',
    driverName TEXT DEFAULT '',
    driverPhone TEXT DEFAULT '',
    cabNumber TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    createdAt TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'New',
    createdAt TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    createdAt INTEGER NOT NULL,
    expiresAt INTEGER NOT NULL
  )`);

  // Seed default settings if empty
  const defaultSettings = {
    brandName: 'TravelWheels India',
    tagline: 'Safe • Comfortable • Reliable',
    phoneDisplay: '+91 9351906895',
    whatsappNumber: '919351906895',
    email: 'bookings@travelwheelsindia.example',
    serviceHours: 'Open 24 Hours • 7 Days a Week'
  };
  for (const [k, v] of Object.entries(defaultSettings)) {
    await run(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`, [k, v]);
  }

  // Seed default fleet
  const fleetCount = await get(`SELECT COUNT(*) AS c FROM fleet`);
  if (fleetCount.c === 0) {
    const seedFleet = [
      ['aura', 'Hyundai Aura', 'sedan', 'Popular Sedan', '4+1 Seats', '2 Large Bags', 11, 350, 1800, 2500, 950, 'AC • Music System', 'Solo, Couple & Small Family', './assets/aura.webp', 1, 1],
      ['ertiga', 'Maruti Suzuki Ertiga', 'mpv', 'Family Favourite', '6+1 Seats', '3 Bags', 14, 400, 2400, 3200, 1450, 'Dual AC • Spacious', 'Family Trips & Airport Groups', './assets/ertiga.webp', 1, 2],
      ['innova', 'Toyota Innova Crysta', 'mpv', 'Top Rated MPV', '7+1 Seats', '4 Large Bags', 18, 500, 3200, 4200, 1950, 'Rear AC • Captain Seats', 'Long Outstation & Corporate', './assets/innova.webp', 1, 3],
      ['fortuner', 'Toyota Fortuner', 'luxury', 'VIP / Luxury', '6+1 Seats', '4 Bags', 38, 700, 6500, 8500, 3800, 'Premium AC • Leather', 'Weddings, VIP & Executive Travel', './assets/fortuner.webp', 1, 4],
      ['tempo', 'Force Tempo Traveller', 'group', 'Group Roadtrips', '12–17 Seats', '10+ Bags', 26, 600, 4800, 6500, 3500, 'Pushback Seats • Carrier', 'Friends, Offsites & Pilgrimage', './assets/tempo.webp', 1, 5],
      ['bus', 'Tata Tourist Coach', 'group', 'Large Groups', '27–45 Seats', 'Full Boot Storage', 48, 900, 9500, 12500, 6500, 'Luxury AC • Curtains', 'Weddings, Events & Group Tours', './assets/bus.webp', 1, 6]
    ];
    for (const row of seedFleet) {
      await run(
        `INSERT INTO fleet (id, name, category, badge, seats, bags, perKm, allowance, local8h, local12h, airport, ac, ideal, img, available, sortOrder)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }

  // Seed default packages
  const pkgCount = await get(`SELECT COUNT(*) AS c FROM packages`);
  if (pkgCount.c === 0) {
    const seedPkgs = [
      ['golden-triangle', 'Golden Triangle Classic', 'Delhi → Agra → Jaipur', '4 Days / 3 Nights', 740, 'aura', 9900, JSON.stringify(['Taj Mahal sunrise visit', 'Amber Fort & Hawa Mahal', 'Private AC cab + chauffeur']), './assets/tour-agra.webp', 1],
      ['royal-rajasthan', 'Royal Rajasthan Heritage', 'Jaipur → Jodhpur → Udaipur', '6 Days / 5 Nights', 1180, 'innova', 24500, JSON.stringify(['Forts, lakes & palace circuits', 'Flexible photo & food stops', 'Experienced highway driver']), './assets/tour-jaipur.webp', 1],
      ['himachal-hills', 'Himachal Hill Retreat', 'Delhi → Shimla → Manali', '5 Days / 4 Nights', 1150, 'ertiga', 18500, JSON.stringify(['Hill-experienced chauffeur', 'Solang Valley & Mall Road', 'Comfortable mountain SUV/MPV']), './assets/tour-himachal.webp', 1]
    ];
    for (const row of seedPkgs) {
      await run(
        `INSERT INTO packages (id, title, route, duration, distance, vehicleId, indicativePrice, highlights, img, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }
}

async function getSettingsObject() {
  const rows = await all(`SELECT key, value FROM settings`);
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  return obj;
}

function mapPackage(p) {
  let highlights = [];
  try { highlights = JSON.parse(p.highlights); } catch { highlights = []; }
  return { ...p, highlights, active: Boolean(p.active) };
}

function mapFleet(f) {
  return { ...f, available: Boolean(f.available) };
}

// Express App
const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Auth middleware
async function requireAdmin(req, res, next) {
  try {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    const session = await get(`SELECT token, expiresAt FROM sessions WHERE token = ?`, [token]);
    if (!session || session.expiresAt < Date.now()) {
      if (session) await run(`DELETE FROM sessions WHERE token = ?`, [token]);
      return res.status(401).json({ error: 'Session expired. Please login again.' });
    }
    req.adminToken = token;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Auth error' });
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'TravelWheels India API', time: new Date().toISOString() });
});

// Public bootstrap data
app.get('/api/bootstrap', async (_req, res) => {
  try {
    const [settings, fleetRows, pkgRows] = await Promise.all([
      getSettingsObject(),
      all(`SELECT * FROM fleet ORDER BY sortOrder ASC, name ASC`),
      all(`SELECT * FROM packages WHERE active = 1 ORDER BY rowid ASC`)
    ]);
    res.json({
      settings,
      fleet: fleetRows.map(mapFleet),
      packages: pkgRows.map(mapPackage)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public: Create booking
app.post('/api/bookings', async (req, res) => {
  try {
    const {
      tripType = 'outstation',
      tripLabel = 'Outstation',
      vehicleId,
      pickup,
      drop,
      date,
      distanceKm = 250,
      customerName,
      customerPhone,
      estimatedFare
    } = req.body || {};

    if (!vehicleId || !pickup || !date || !customerName || !customerPhone) {
      return res.status(400).json({ error: 'Please fill all required booking fields.' });
    }

    const veh = await get(`SELECT * FROM fleet WHERE id = ?`, [vehicleId]);
    if (!veh) return res.status(404).json({ error: 'Selected vehicle not found.' });

    const id = 'TW-' + Math.floor(100000 + Math.random() * 900000);
    const createdAt = new Date().toISOString();
    const safeFare = Math.max(0, Number(estimatedFare) || 0);

    await run(
      `INSERT INTO bookings (id, tripType, tripLabel, vehicleId, vehicleName, pickup, dropLocation, travelDate, distanceKm, customerName, customerPhone, estimatedFare, status, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
      [
        id,
        String(tripType).slice(0, 40),
        String(tripLabel).slice(0, 80),
        veh.id,
        veh.name,
        String(pickup).trim().slice(0, 140),
        String(drop || '').trim().slice(0, 140),
        String(date).slice(0, 20),
        Number(distanceKm) || 0,
        String(customerName).trim().slice(0, 100),
        String(customerPhone).trim().slice(0, 30),
        safeFare,
        createdAt
      ]
    );

    const created = await get(`SELECT * FROM bookings WHERE id = ?`, [id]);
    res.status(201).json({ booking: { ...created, drop: created.dropLocation, date: created.travelDate, total: created.finalFare || created.estimatedFare } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public: Lookup booking by ID
app.get('/api/bookings/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim().toUpperCase();
    const row = await get(
      `SELECT id, tripLabel, vehicleName, pickup, dropLocation, travelDate, estimatedFare, finalFare, status, driverName, driverPhone, cabNumber, createdAt
       FROM bookings WHERE id = ?`,
      [id]
    );
    if (!row) return res.status(404).json({ error: 'Booking not found.' });
    res.json({ booking: { ...row, drop: row.dropLocation, date: row.travelDate, total: row.finalFare || row.estimatedFare } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public: Submit inquiry
app.post('/api/inquiries', async (req, res) => {
  try {
    const { name, phone, message } = req.body || {};
    if (!name || !phone || !message) {
      return res.status(400).json({ error: 'Name, phone and message are required.' });
    }
    const createdAt = new Date().toISOString();
    const r = await run(
      `INSERT INTO inquiries (name, phone, message, status, createdAt) VALUES (?, ?, ?, 'New', ?)`,
      [String(name).trim().slice(0, 100), String(phone).trim().slice(0, 30), String(message).trim().slice(0, 1000), createdAt]
    );
    res.status(201).json({ id: r.lastID, status: 'New', createdAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin Login
app.post('/api/admin/login', async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!verifyPassword(password)) {
      return res.status(401).json({ error: 'Invalid admin password.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    const expiresAt = now + 1000 * 60 * 60 * 24 * 7; // 7 days
    await run(`INSERT INTO sessions (token, createdAt, expiresAt) VALUES (?, ?, ?)`, [token, now, expiresAt]);
    res.json({ token, expiresAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/logout', requireAdmin, async (req, res) => {
  await run(`DELETE FROM sessions WHERE token = ?`, [req.adminToken]);
  res.json({ ok: true });
});

// Admin Dashboard payload
app.get('/api/admin/dashboard', requireAdmin, async (_req, res) => {
  try {
    const [bookings, inquiries, fleetRows, pkgRows, settings] = await Promise.all([
      all(`SELECT * FROM bookings ORDER BY createdAt DESC`),
      all(`SELECT * FROM inquiries ORDER BY createdAt DESC`),
      all(`SELECT * FROM fleet ORDER BY sortOrder ASC, name ASC`),
      all(`SELECT * FROM packages ORDER BY rowid ASC`),
      getSettingsObject()
    ]);

    const mappedBookings = bookings.map(b => ({
      ...b,
      drop: b.dropLocation,
      date: b.travelDate,
      total: b.finalFare != null ? b.finalFare : b.estimatedFare
    }));

    const kpis = {
      totalBookings: mappedBookings.length,
      pending: mappedBookings.filter(b => b.status === 'Pending').length,
      confirmed: mappedBookings.filter(b => b.status === 'Confirmed').length,
      completed: mappedBookings.filter(b => b.status === 'Completed').length,
      revenue: mappedBookings
        .filter(b => b.status === 'Confirmed' || b.status === 'Completed')
        .reduce((sum, b) => sum + (Number(b.total) || 0), 0),
      openInquiries: inquiries.filter(i => i.status === 'New').length
    };

    res.json({
      kpis,
      bookings: mappedBookings,
      inquiries,
      fleet: fleetRows.map(mapFleet),
      packages: pkgRows.map(mapPackage),
      settings
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Update booking
app.patch('/api/admin/bookings/:id', requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await get(`SELECT * FROM bookings WHERE id = ?`, [id]);
    if (!existing) return res.status(404).json({ error: 'Booking not found.' });

    const { status, driverName, driverPhone, cabNumber, finalFare, notes } = req.body || {};
    const validStatuses = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
    const nextStatus = validStatuses.includes(status) ? status : existing.status;

    await run(
      `UPDATE bookings
       SET status = ?, driverName = ?, driverPhone = ?, cabNumber = ?, finalFare = ?, notes = ?
       WHERE id = ?`,
      [
        nextStatus,
        driverName !== undefined ? String(driverName).slice(0, 100) : existing.driverName,
        driverPhone !== undefined ? String(driverPhone).slice(0, 30) : existing.driverPhone,
        cabNumber !== undefined ? String(cabNumber).slice(0, 40) : existing.cabNumber,
        finalFare !== undefined && finalFare !== '' && finalFare !== null ? Number(finalFare) : existing.finalFare,
        notes !== undefined ? String(notes).slice(0, 500) : existing.notes,
        id
      ]
    );
    const updated = await get(`SELECT * FROM bookings WHERE id = ?`, [id]);
    res.json({ booking: { ...updated, drop: updated.dropLocation, date: updated.travelDate, total: updated.finalFare != null ? updated.finalFare : updated.estimatedFare } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Delete booking
app.delete('/api/admin/bookings/:id', requireAdmin, async (req, res) => {
  await run(`DELETE FROM bookings WHERE id = ?`, [req.params.id]);
  res.json({ ok: true });
});

// Admin: Update fleet rates/availability
app.put('/api/admin/fleet/:id', requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await get(`SELECT * FROM fleet WHERE id = ?`, [id]);
    if (!existing) return res.status(404).json({ error: 'Vehicle not found.' });

    const { perKm, allowance, local8h, local12h, airport, available, badge } = req.body || {};
    await run(
      `UPDATE fleet
       SET perKm = ?, allowance = ?, local8h = ?, local12h = ?, airport = ?, available = ?, badge = ?
       WHERE id = ?`,
      [
        perKm !== undefined ? Number(perKm) : existing.perKm,
        allowance !== undefined ? Number(allowance) : existing.allowance,
        local8h !== undefined ? Number(local8h) : existing.local8h,
        local12h !== undefined ? Number(local12h) : existing.local12h,
        airport !== undefined ? Number(airport) : existing.airport,
        available !== undefined ? (available ? 1 : 0) : existing.available,
        badge !== undefined ? String(badge).slice(0, 40) : existing.badge,
        id
      ]
    );
    const updated = await get(`SELECT * FROM fleet WHERE id = ?`, [id]);
    res.json({ vehicle: mapFleet(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Create / Update / Delete packages
app.post('/api/admin/packages', requireAdmin, async (req, res) => {
  try {
    const { title, route, duration, distance = 500, vehicleId = 'aura', indicativePrice, highlights = [], img = './assets/tour-jaipur.webp' } = req.body || {};
    if (!title || !route || !duration || !indicativePrice) {
      return res.status(400).json({ error: 'Title, route, duration and price are required.' });
    }
    const id = 'pkg-' + Date.now().toString(36);
    const hlArr = Array.isArray(highlights) ? highlights : String(highlights).split(',').map(s => s.trim()).filter(Boolean);
    await run(
      `INSERT INTO packages (id, title, route, duration, distance, vehicleId, indicativePrice, highlights, img, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, String(title).slice(0, 100), String(route).slice(0, 140), String(duration).slice(0, 40), Number(distance) || 500, String(vehicleId), Number(indicativePrice) || 0, JSON.stringify(hlArr), String(img)]
    );
    const created = await get(`SELECT * FROM packages WHERE id = ?`, [id]);
    res.status(201).json({ package: mapPackage(created) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/packages/:id', requireAdmin, async (req, res) => {
  try {
    const existing = await get(`SELECT * FROM packages WHERE id = ?`, [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Package not found.' });
    const { title, route, duration, distance, vehicleId, indicativePrice, highlights, active } = req.body || {};
    const hlJson = highlights !== undefined
      ? JSON.stringify(Array.isArray(highlights) ? highlights : String(highlights).split(',').map(s => s.trim()).filter(Boolean))
      : existing.highlights;
    await run(
      `UPDATE packages SET title = ?, route = ?, duration = ?, distance = ?, vehicleId = ?, indicativePrice = ?, highlights = ?, active = ? WHERE id = ?`,
      [
        title !== undefined ? String(title).slice(0, 100) : existing.title,
        route !== undefined ? String(route).slice(0, 140) : existing.route,
        duration !== undefined ? String(duration).slice(0, 40) : existing.duration,
        distance !== undefined ? Number(distance) : existing.distance,
        vehicleId !== undefined ? String(vehicleId) : existing.vehicleId,
        indicativePrice !== undefined ? Number(indicativePrice) : existing.indicativePrice,
        hlJson,
        active !== undefined ? (active ? 1 : 0) : existing.active,
        req.params.id
      ]
    );
    const updated = await get(`SELECT * FROM packages WHERE id = ?`, [req.params.id]);
    res.json({ package: mapPackage(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/packages/:id', requireAdmin, async (req, res) => {
  await run(`DELETE FROM packages WHERE id = ?`, [req.params.id]);
  res.json({ ok: true });
});

// Admin: Update inquiry status
app.patch('/api/admin/inquiries/:id', requireAdmin, async (req, res) => {
  const valid = ['New', 'Contacted', 'Resolved'];
  const status = valid.includes(req.body?.status) ? req.body.status : 'Contacted';
  await run(`UPDATE inquiries SET status = ? WHERE id = ?`, [status, req.params.id]);
  res.json({ ok: true, status });
});

// Admin: Update settings
app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  const allowed = ['brandName', 'tagline', 'phoneDisplay', 'whatsappNumber', 'email', 'serviceHours'];
  for (const k of allowed) {
    if (req.body && req.body[k] !== undefined) {
      await run(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [k, String(req.body[k]).slice(0, 160)]);
    }
  }
  const settings = await getSettingsObject();
  res.json({ settings });
});

// Admin: Export CSV
app.get('/api/admin/export/bookings.csv', requireAdmin, async (_req, res) => {
  const rows = await all(`SELECT * FROM bookings ORDER BY createdAt DESC`);
  const header = ['ID', 'Status', 'Type', 'Vehicle', 'Pickup', 'Drop', 'Travel Date', 'Customer', 'Phone', 'Est Fare', 'Final Fare', 'Driver', 'Driver Phone', 'Cab No', 'Created At'];
  const lines = [header.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push([
      r.id, r.status, r.tripLabel, r.vehicleName, r.pickup, r.dropLocation, r.travelDate,
      r.customerName, r.customerPhone, r.estimatedFare, r.finalFare ?? '', r.driverName, r.driverPhone, r.cabNumber, r.createdAt
    ].map(csvCell).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="travelwheels-bookings.csv"');
  res.send(lines.join('\n'));
});

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`TravelWheels India running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
