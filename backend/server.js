import crypto from "crypto";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import PDFDocument from "pdfkit";
import { pool, initDb } from "./db.js";

const PORT = process.env.PORT || 8001;
if (process.env.VERCEL && !process.env.JWT_SECRET) throw new Error("JWT_SECRET environment variable is missing");
const SECRET = process.env.JWT_SECRET || "livingsync-lite-dev-secret";
const METHODS = ["cash", "easypaisa", "jazzcash"];

const app = express();
app.use(cors({ exposedHeaders: ["Content-Disposition"] }));
app.use(express.json({ limit: "15mb" }));

// ---------- helpers ----------
const h = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch((e) => {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  });
// retry once on a dropped / sleeping database connection (Neon free tier wakes up slowly)
const q = async (text, params) => {
  try {
    return await pool.query(text, params);
  } catch (e) {
    if (/terminated|ECONNRESET|ETIMEDOUT|timeout|57P01|08006|08003|ENOTFOUND|EAI_AGAIN/i.test(`${e.code} ${e.message}`)) {
      await new Promise((r) => setTimeout(r, 800));
      return await pool.query(text, params);
    }
    throw e;
  }
};
const one = async (text, params) => (await q(text, params)).rows[0];
const many = async (text, params) => (await q(text, params)).rows;
const num = (v) => (/^\d+$/.test(String(v)) ? Number(v) : 0);
const pad = (n) => String(n).padStart(4, "0");

const USER_SQL = "select u.*, b.name as building_name, b.fee_status from users u left join buildings b on b.id = u.building_id";
const userOut = (u) =>
  u && {
    id: String(u.id),
    name: u.name,
    email: u.email,
    flat: u.flat,
    role: u.role,
    buildingId: u.building_id ? String(u.building_id) : null,
    building: u.building_name || null,
    feeStatus: u.fee_status || null,
  };
const joinedUser = (r) => ({ id: String(r.user_id), name: r.u_name, email: r.u_email, flat: r.u_flat, role: r.u_role });
const U = "u.name as u_name, u.email as u_email, u.flat as u_flat, u.role as u_role";

const INV_SQL = `select i.*, ${U} from invoices i join users u on u.id = i.user_id`;
const invOut = (r) => ({
  id: String(r.id),
  invoiceNo: `INV-${pad(r.id)}`,
  userId: String(r.user_id),
  month: r.month,
  amount: r.amount,
  dueDate: r.due_date,
  status: r.status,
  method: r.method || undefined,
  reference: r.reference || undefined,
  receiptNo: r.receipt_no || undefined,
  createdAt: r.created_at,
  submittedAt: r.submitted_at,
  paidAt: r.paid_at,
  user: joinedUser(r),
});
const getInvoice = async (id) => {
  const r = await one(`${INV_SQL} where i.id = $1`, [id]);
  return r && invOut(r);
};
// invoice that belongs to the admin's building
const buildingInvoice = (id, buildingId) =>
  one("select i.* from invoices i join users u on u.id = i.user_id where i.id = $1 and u.building_id = $2", [id, buildingId]);

const CMP_SQL = `select c.id, c.user_id, c.title, c.description, c.status, c.note, c.received_at,
  (c.image_data is not null) as has_image, ${U} from complaints c join users u on u.id = c.user_id`;
const cmpOut = (r) => ({
  id: String(r.id),
  receiptNo: `CMP-${pad(r.id)}`,
  userId: String(r.user_id),
  title: r.title,
  description: r.description,
  imageUrl: r.has_image ? `/api/complaints/${r.id}/image` : "",
  status: r.status,
  receivedAt: r.received_at,
  note: r.note,
  user: joinedUser(r),
});
const getComplaint = async (id) => {
  const r = await one(`${CMP_SQL} where c.id = $1`, [id]);
  return r && cmpOut(r);
};

const SETTING_COLS = { easypaisaNumber: "easypaisa_number", jazzcashNumber: "jazzcash_number", cashNote: "cash_note" };
const getSettings = async (buildingId) => {
  const b = await one("select easypaisa_number, jazzcash_number, cash_note from buildings where id = $1", [buildingId]);
  return { easypaisaNumber: b.easypaisa_number, jazzcashNumber: b.jazzcash_number, cashNote: b.cash_note };
};

// platform-level settings (owned by the super admin): registration fee + where building admins pay it
const getPlatform = async () => {
  const rows = await many("select key, value from platform_settings");
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { feeAmount: Number(m.feeAmount || 2500), easypaisaNumber: m.easypaisaNumber, jazzcashNumber: m.jazzcashNumber, cashNote: m.cashNote };
};
const feeOut = (b) => ({
  buildingId: String(b.id),
  building: b.name,
  amount: b.fee_amount,
  status: b.fee_status,
  method: b.fee_method || undefined,
  reference: b.fee_reference || undefined,
  receiptNo: b.fee_receipt_no || undefined,
  submittedAt: b.fee_submitted_at,
  paidAt: b.fee_paid_at,
});

// ---------- seed / migration ----------
async function seed() {
  await pool.query(
    `insert into platform_settings(key, value) values
      ('feeAmount', '2500'),
      ('easypaisaNumber', '0300-1111111'),
      ('jazzcashNumber', '0301-1111111'),
      ('cashNote', 'Pay cash at the LivingSync office')
     on conflict (key) do nothing`
  );

  // old data (from before multi-building) goes into one default building
  const orphan = await one("select (select count(*)::int from users where building_id is null and role <> 'superadmin') + (select count(*)::int from parking where building_id is null) as n");
  if (orphan.n > 0) {
    const b =
      (await one("select id from buildings where lower(name) = 'demo building'")) ||
      (await one("insert into buildings(name) values ('Demo Building') returning id"));
    await pool.query("update users set building_id = $1 where building_id is null and role <> 'superadmin'", [b.id]);
    await pool.query("update parking set building_id = $1 where building_id is null", [b.id]);
  }

  // the platform owner account (no building). Set SUPER_EMAIL + SUPER_PASSWORD in the environment.
  // They are applied only when their value changes, so a password reset from the app is not undone on the next start.
  const sEmail = (process.env.SUPER_EMAIL || "").trim().toLowerCase();
  const sPass = process.env.SUPER_PASSWORD || "";
  const existing = await one("select * from users where role = 'superadmin' order by id limit 1");
  const envKey = crypto.createHmac("sha256", SECRET).update(`${sEmail}\n${sPass}`).digest("hex");
  const applied = (await one("select value from platform_settings where key = 'superEnvApplied'"))?.value;
  if (sEmail && sPass && !(existing && applied === envKey)) {
    let ok = true;
    if (!existing) {
      if (await one("select 1 from users where lower(email) = $1", [sEmail])) console.warn(`SUPER_EMAIL ${sEmail} is already used by a normal account; super admin not created`), (ok = false);
      else await pool.query("insert into users(name, email, password_hash, flat, role) values ('Super Admin', $1, $2, 'HQ', 'superadmin')", [sEmail, bcrypt.hashSync(sPass, 10)]);
    } else {
      const clash = existing.email.toLowerCase() !== sEmail && (await one("select 1 from users where lower(email) = $1 and id <> $2", [sEmail, existing.id]));
      if (clash) console.warn(`SUPER_EMAIL ${sEmail} is already used by a normal account; super admin not changed`), (ok = false);
      else if (existing.email.toLowerCase() !== sEmail || !bcrypt.compareSync(sPass, existing.password_hash))
        await pool.query("update users set email = $2, password_hash = $3, token_version = token_version + 1 where id = $1", [existing.id, sEmail, bcrypt.hashSync(sPass, 10)]);
    }
    if (ok) await pool.query("insert into platform_settings(key, value) values ('superEnvApplied', $1) on conflict (key) do update set value = excluded.value", [envKey]);
  } else if (!existing) {
    console.warn("No super admin yet: set SUPER_EMAIL and SUPER_PASSWORD, then restart.");
  }

  // demo building + demo logins only when explicitly asked (SEED_DEMO=true)
  if (process.env.SEED_DEMO !== "true") return;
  const { count } = await one("select count(*)::int as count from users where role <> 'superadmin'");
  if (count > 0) return;
  const b = await one("insert into buildings(name) values ('Sana Dynasty') returning id");
  const mk = (name, email, pw, flat, role) =>
    one("insert into users(name, email, password_hash, flat, role, building_id) values ($1,$2,$3,$4,$5,$6) returning *", [name, email, bcrypt.hashSync(pw, 8), flat, role, b.id]);
  await mk("Society Admin", "admin@livingsync.com", "admin123", "Admin", "admin");
  const ali = await mk("Ali Khan", "ali@test.com", "123456", "A-101", "resident");
  const sara = await mk("Sara Ahmed", "sara@test.com", "123456", "A-102", "resident");
  await mk("Ahmed Raza", "ahmed@test.com", "123456", "B-201", "resident");
  for (const l of ["P-1", "P-2", "P-3", "P-4", "P-5", "P-6"]) await pool.query("insert into parking(label, building_id) values ($1,$2)", [l, b.id]);
  await pool.query("update parking set user_id = $1 where label = 'P-1' and building_id = $2", [ali.id, b.id]);
  await pool.query("update parking set user_id = $1 where label = 'P-2' and building_id = $2", [sara.id, b.id]);
  const month = new Date().toISOString().slice(0, 7);
  await pool.query(
    "insert into invoices(user_id, month, amount, due_date) select id, $1::text, 2500, $2::text from users where role = 'resident'",
    [month, `${month}-10`]
  );
  console.log("Seeded demo data");
}

// ---------- one-time setup (works locally and on Vercel serverless) ----------
let readyPromise;
const ensureReady = () =>
  (readyPromise ||= (async () => { await initDb(); await seed(); })().catch((e) => {
    readyPromise = undefined; // allow a retry on the next request instead of failing forever
    throw e;
  }));
app.use(h(async (_req, _res, next) => { await ensureReady(); next(); }));

// ---------- auth ----------
// new password: closes the forgot-password request and signs out old sessions
const setPassword = (id, password) =>
  pool.query("update users set password_hash = $2, token_version = token_version + 1, reset_requested_at = null where id = $1", [id, bcrypt.hashSync(password, 10)]);
const sign = (u) => jwt.sign({ id: u.id, v: u.token_version }, SECRET, { expiresIn: "30d" });
const authAny = async (req, res, next) => {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    const { id, v } = jwt.verify(token, SECRET);
    const user = await one(`${USER_SQL} where u.id = $1`, [id]);
    if (!user || (v || 0) !== user.token_version) throw new Error("no user"); // old sessions end after a password reset
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Please login again" });
  }
};
// normal building features: blocked for the super admin and until the building's registration fee is paid
const auth = (req, res, next) =>
  authAny(req, res, () => {
    if (req.user.role === "superadmin") return res.status(403).json({ error: "Not available for super admin" });
    if (req.user.fee_status !== "paid") return res.status(402).json({ error: "Building registration fee is pending", code: "FEE_PENDING" });
    next();
  });
const adminOnly = (req, res, next) => (req.user.role === "admin" ? next() : res.status(403).json({ error: "Admin only" }));
const superAuth = (req, res, next) =>
  authAny(req, res, () => (req.user.role === "superadmin" ? next() : res.status(403).json({ error: "Super admin only" })));
const feeAdmin = (req, res, next) =>
  authAny(req, res, () => (req.user.role === "admin" ? next() : res.status(403).json({ error: "Building admin only" })));

// public: residents pick their building while registering
app.get("/api/buildings", h(async (_req, res) => {
  res.json((await many("select id, name from buildings where fee_status = 'paid' order by lower(name)")).map((b) => ({ id: String(b.id), name: b.name })));
}));

app.get("/api/platform", h(async (_req, res) => res.json({ feeAmount: (await getPlatform()).feeAmount })));

app.post("/api/auth/register", h(async (req, res) => {
  const { name, email, password, flat, role, buildingName, buildingId } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: "Name, email and password are required" });
  if (!["admin", "resident"].includes(role)) return res.status(400).json({ error: "Choose Admin or Resident" });
  if (await one("select 1 from users where lower(email) = lower($1)", [email])) return res.status(400).json({ error: "Email already registered" });

  let bid;
  if (role === "admin") {
    const bn = String(buildingName || "").trim();
    if (!bn) return res.status(400).json({ error: "Building name is required" });
    if (await one("select 1 from buildings where lower(name) = lower($1)", [bn])) return res.status(400).json({ error: "A building with this name already exists" });
    const fee = (await getPlatform()).feeAmount;
    bid = (await one("insert into buildings(name, fee_amount, fee_status) values ($1, $2, 'unpaid') returning id", [bn, fee])).id;
  } else {
    if (!flat) return res.status(400).json({ error: "Flat / house number is required" });
    const b = await one("select id from buildings where id = $1", [num(buildingId)]);
    if (!b) return res.status(400).json({ error: "Select your building" });
    bid = b.id;
  }
  const ins = await one(
    "insert into users(name, email, password_hash, flat, role, building_id) values ($1,$2,$3,$4,$5,$6) returning id",
    [name, email, bcrypt.hashSync(password, 8), role === "admin" ? "Admin" : flat, role, bid]
  );
  const u = await one(`${USER_SQL} where u.id = $1`, [ins.id]);
  res.json({ token: sign(u), user: userOut(u) });
}));

app.post("/api/auth/login", h(async (req, res) => {
  const { email, password } = req.body || {};
  const u = await one(`${USER_SQL} where lower(u.email) = lower($1)`, [String(email || "")]);
  if (!u || !bcrypt.compareSync(password || "", u.password_hash)) return res.status(400).json({ error: "Wrong email or password" });
  if (u.reset_requested_at) await pool.query("update users set reset_requested_at = null where id = $1", [u.id]); // remembered it after all
  res.json({ token: sign(u), user: userOut(u) });
}));

// ---------- forgot password ----------
// Marks the account. A resident's request shows up for the building admin, a building admin's for the super admin;
// they set a new password and hand it over. (Super admin: change SUPER_PASSWORD in the environment and redeploy.)
app.post("/api/auth/forgot", h(async (req, res) => {
  const email = String(req.body?.email || "").trim();
  if (!email) return res.status(400).json({ error: "Enter your email" });
  await pool.query("update users set reset_requested_at = now() where lower(email) = lower($1) and role <> 'superadmin'", [email]);
  res.json({ ok: true }); // same answer whether or not the account exists
}));

// everyone can change their own password while signed in
app.post("/api/auth/password", authAny, h(async (req, res) => {
  const password = String(req.body?.password || "");
  if (!bcrypt.compareSync(String(req.body?.current || ""), req.user.password_hash)) return res.status(400).json({ error: "Current password is wrong" });
  if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
  await setPassword(req.user.id, password);
  const u = await one(`${USER_SQL} where u.id = $1`, [req.user.id]);
  res.json({ token: sign(u), user: userOut(u) });
}));

app.get("/api/me", authAny, (req, res) => res.json(userOut(req.user)));

// ---------- settings (payment numbers of this building) ----------
app.get("/api/settings", auth, h(async (req, res) => res.json(await getSettings(req.user.building_id))));
app.put("/api/settings", auth, adminOnly, h(async (req, res) => {
  for (const [k, col] of Object.entries(SETTING_COLS)) {
    if (req.body?.[k] !== undefined) await pool.query(`update buildings set ${col} = $2 where id = $1`, [req.user.building_id, String(req.body[k])]);
  }
  res.json(await getSettings(req.user.building_id));
}));

// ---------- admin: residents + stats ----------
app.get("/api/users", auth, adminOnly, h(async (req, res) => {
  res.json((await many(`${USER_SQL} where u.role = 'resident' and u.building_id = $1 order by u.id`, [req.user.building_id])).map(userOut));
}));

// all people of this building (admins + residents)
app.get("/api/members", auth, adminOnly, h(async (req, res) => {
  res.json((await many(`${USER_SQL} where u.building_id = $1 order by (u.role = 'admin') desc, u.id`, [req.user.building_id])).map((u) => ({ ...userOut(u), resetRequested: !!u.reset_requested_at })));
}));

// building admin creates another admin or a resident inside the same building
app.post("/api/users", auth, adminOnly, h(async (req, res) => {
  const { name, email, password, flat, role } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: "Name, email and password are required" });
  if (!["admin", "resident"].includes(role)) return res.status(400).json({ error: "Choose Admin or Resident" });
  if (role === "resident" && !flat) return res.status(400).json({ error: "Flat / house number is required" });
  if (await one("select 1 from users where lower(email) = lower($1)", [email])) return res.status(400).json({ error: "Email already registered" });
  const ins = await one(
    "insert into users(name, email, password_hash, flat, role, building_id) values ($1,$2,$3,$4,$5,$6) returning id",
    [name, email, bcrypt.hashSync(password, 8), role === "admin" ? "Admin" : flat, role, req.user.building_id]
  );
  res.json(userOut(await one(`${USER_SQL} where u.id = $1`, [ins.id])));
}));

// building admin edits / deletes a member of the same building
app.patch("/api/users/:id", auth, adminOnly, h(async (req, res) => {
  const id = num(req.params.id);
  const u = await one("select * from users where id = $1 and building_id = $2", [id, req.user.building_id]);
  if (!u) return res.status(404).json({ error: "Member not found" });
  const name = String(req.body?.name ?? u.name).trim();
  const email = String(req.body?.email ?? u.email).trim();
  const flat = u.role === "admin" ? u.flat : String(req.body?.flat ?? u.flat).trim();
  const password = String(req.body?.password || "");
  if (!name || !email) return res.status(400).json({ error: "Name and email are required" });
  if (password && password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
  if (u.role === "resident" && !flat) return res.status(400).json({ error: "Flat / house number is required" });
  if (await one("select 1 from users where lower(email) = lower($1) and id <> $2", [email, id])) return res.status(400).json({ error: "Email already registered" });
  await pool.query("update users set name = $2, email = $3, flat = $4 where id = $1", [id, name, email, flat]);
  if (password && String(id) === String(req.user.id)) await pool.query("update users set password_hash = $2 where id = $1", [id, bcrypt.hashSync(password, 10)]); // keep me signed in
  else if (password) await setPassword(id, password);
  else if (req.body?.ignoreReset) await pool.query("update users set reset_requested_at = null where id = $1", [id]);
  res.json(userOut(await one(`${USER_SQL} where u.id = $1`, [id])));
}));

app.delete("/api/users/:id", auth, adminOnly, h(async (req, res) => {
  const id = num(req.params.id);
  if (String(id) === String(req.user.id)) return res.status(400).json({ error: "You cannot delete your own account" });
  const r = await pool.query("delete from users where id = $1 and building_id = $2 and role <> 'superadmin'", [id, req.user.building_id]);
  if (!r.rowCount) return res.status(404).json({ error: "Member not found" });
  res.json({ ok: true });
}));

app.get("/api/stats", auth, adminOnly, h(async (req, res) => {
  const s = await one(
    `select
      (select count(*)::int from users where role = 'resident' and building_id = $1) as residents,
      (select count(*)::int from invoices i join users u on u.id = i.user_id where u.building_id = $1 and i.status = 'unpaid') as unpaid,
      (select count(*)::int from invoices i join users u on u.id = i.user_id where u.building_id = $1 and i.status = 'submitted') as to_verify,
      (select coalesce(sum(i.amount), 0)::int from invoices i join users u on u.id = i.user_id where u.building_id = $1 and i.status = 'paid') as collected,
      (select count(*)::int from complaints c join users u on u.id = c.user_id where u.building_id = $1 and c.status <> 'resolved') as open_complaints,
      (select count(*)::int from users where building_id = $1 and reset_requested_at is not null) as reset_requests,
      (select count(*)::int from parking where building_id = $1) as parking_total,
      (select count(*)::int from parking where building_id = $1 and user_id is not null) as parking_assigned`,
    [req.user.building_id]
  );
  res.json({
    residents: s.residents,
    unpaid: s.unpaid,
    toVerify: s.to_verify,
    collected: s.collected,
    openComplaints: s.open_complaints,
    resetRequests: s.reset_requests,
    parkingTotal: s.parking_total,
    parkingAssigned: s.parking_assigned,
  });
}));

// ---------- maintenance invoices ----------
app.get("/api/invoices", auth, h(async (req, res) => {
  const rows = req.user.role === "admin"
    ? await many(`${INV_SQL} where u.building_id = $1 order by i.id desc`, [req.user.building_id])
    : await many(`${INV_SQL} where i.user_id = $1 order by i.id desc`, [req.user.id]);
  res.json(rows.map(invOut));
}));

app.post("/api/invoices/generate", auth, adminOnly, h(async (req, res) => {
  const { month, amount, dueDate } = req.body || {};
  if (!month || !amount) return res.status(400).json({ error: "Month and amount are required" });
  const r = await pool.query(
    `insert into invoices(user_id, month, amount, due_date)
     select u.id, $1::text, $2::int, $3::text from users u
     where u.role = 'resident' and u.building_id = $4
       and not exists (select 1 from invoices i where i.user_id = u.id and i.month = $1::text)`,
    [month, Number(amount), dueDate || `${month}-10`, req.user.building_id]
  );
  res.json({ created: r.rowCount });
}));

app.post("/api/invoices/:id/pay", auth, h(async (req, res) => {
  const id = num(req.params.id);
  const inv = await one("select * from invoices where id = $1 and user_id = $2", [id, req.user.id]);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  if (inv.status === "paid") return res.status(400).json({ error: "Already paid" });
  const { method, reference } = req.body || {};
  if (!METHODS.includes(method)) return res.status(400).json({ error: "Choose a payment method" });
  if (method !== "cash" && !reference) return res.status(400).json({ error: "Enter the transaction ID" });
  await pool.query("update invoices set status = 'submitted', method = $2, reference = $3, submitted_at = now() where id = $1", [id, method, reference || ""]);
  res.json(await getInvoice(id));
}));

app.post("/api/invoices/:id/approve", auth, adminOnly, h(async (req, res) => {
  const id = num(req.params.id);
  const inv = await buildingInvoice(id, req.user.building_id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  if (inv.status === "paid") return res.status(400).json({ error: "Already paid" });
  const method = METHODS.includes(req.body?.method) ? req.body.method : inv.method || "cash";
  await pool.query(
    "update invoices set status = 'paid', method = $2, paid_at = now(), receipt_no = 'RCT-' || lpad(nextval('receipt_seq')::text, 4, '0') where id = $1",
    [id, method]
  );
  res.json(await getInvoice(id));
}));

app.post("/api/invoices/:id/reject", auth, adminOnly, h(async (req, res) => {
  const id = num(req.params.id);
  if (!(await buildingInvoice(id, req.user.building_id))) return res.status(404).json({ error: "Invoice not found" });
  await pool.query("update invoices set status = 'unpaid', method = null, reference = null where id = $1", [id]);
  res.json(await getInvoice(id));
}));

// ---------- complaints (photo is stored inside the database) ----------
app.get("/api/complaints", auth, h(async (req, res) => {
  const rows = req.user.role === "admin"
    ? await many(`${CMP_SQL} where u.building_id = $1 order by c.id desc`, [req.user.building_id])
    : await many(`${CMP_SQL} where c.user_id = $1 order by c.id desc`, [req.user.id]);
  res.json(rows.map(cmpOut));
}));

// public on purpose: <Image> cannot send an auth header.
app.get("/api/complaints/:id/image", h(async (req, res) => {
  const r = await one("select image_data from complaints where id = $1", [num(req.params.id)]);
  if (!r?.image_data) return res.status(404).end();
  res.type("image/jpeg").send(Buffer.from(r.image_data, "base64"));
}));

app.post("/api/complaints", auth, h(async (req, res) => {
  const { title, description, imageBase64 } = req.body || {};
  if (!title || !description) return res.status(400).json({ error: "Title and description are required" });
  const raw = imageBase64 ? String(imageBase64).replace(/^data:image\/\w+;base64,/, "") : null;
  const c = await one("insert into complaints(user_id, title, description, image_data) values ($1,$2,$3,$4) returning id", [req.user.id, title, description, raw]);
  res.json(await getComplaint(c.id)); // receipt shown to the resident
}));

app.patch("/api/complaints/:id", auth, adminOnly, h(async (req, res) => {
  const id = num(req.params.id);
  const own = await one("select c.id from complaints c join users u on u.id = c.user_id where c.id = $1 and u.building_id = $2", [id, req.user.building_id]);
  if (!own) return res.status(404).json({ error: "Complaint not found" });
  const { status, note } = req.body || {};
  if (["open", "in_progress", "resolved"].includes(status)) await pool.query("update complaints set status = $2 where id = $1", [id, status]);
  if (note !== undefined) await pool.query("update complaints set note = $2 where id = $1", [id, String(note)]);
  res.json(await getComplaint(id));
}));

// ---------- parking ----------
const PARK_SQL = `select p.id, p.label, p.user_id, ${U} from parking p left join users u on u.id = p.user_id`;
const parkOut = (r) => ({
  id: String(r.id),
  label: r.label,
  userId: r.user_id ? String(r.user_id) : null,
  user: r.user_id ? joinedUser(r) : undefined,
});

app.get("/api/parking", auth, adminOnly, h(async (req, res) => {
  res.json((await many(`${PARK_SQL} where p.building_id = $1 order by p.id`, [req.user.building_id])).map(parkOut));
}));

app.get("/api/parking/mine", auth, h(async (req, res) => {
  res.json((await many(`${PARK_SQL} where p.user_id = $1 order by p.id`, [req.user.id])).map(parkOut));
}));

app.post("/api/parking", auth, adminOnly, h(async (req, res) => {
  const label = String(req.body?.label || "").trim();
  if (!label) return res.status(400).json({ error: "Slot name is required" });
  if (await one("select 1 from parking where building_id = $1 and lower(label) = lower($2)", [req.user.building_id, label])) return res.status(400).json({ error: "Slot already exists" });
  const p = await one("insert into parking(label, building_id) values ($1,$2) returning id", [label, req.user.building_id]);
  res.json(parkOut(await one(`${PARK_SQL} where p.id = $1`, [p.id])));
}));

app.patch("/api/parking/:id", auth, adminOnly, h(async (req, res) => {
  const id = num(req.params.id);
  if (!(await one("select 1 from parking where id = $1 and building_id = $2", [id, req.user.building_id]))) return res.status(404).json({ error: "Slot not found" });
  const userId = req.body?.userId ? num(req.body.userId) : null;
  if (userId && !(await one("select 1 from users where id = $1 and building_id = $2 and role = 'resident'", [userId, req.user.building_id]))) return res.status(400).json({ error: "Resident not found" });
  await pool.query("update parking set user_id = $2 where id = $1", [id, userId]);
  res.json(parkOut(await one(`${PARK_SQL} where p.id = $1`, [id])));
}));

// ---------- building registration fee (building admin side) ----------
app.get("/api/building/fee", feeAdmin, h(async (req, res) => {
  const b = await one("select * from buildings where id = $1", [req.user.building_id]);
  const p = await getPlatform();
  res.json({ ...feeOut(b), platform: { easypaisaNumber: p.easypaisaNumber, jazzcashNumber: p.jazzcashNumber, cashNote: p.cashNote } });
}));

app.post("/api/building/fee/pay", feeAdmin, h(async (req, res) => {
  const b = await one("select * from buildings where id = $1", [req.user.building_id]);
  if (b.fee_status === "paid") return res.status(400).json({ error: "Already paid" });
  const { method, reference } = req.body || {};
  if (!METHODS.includes(method)) return res.status(400).json({ error: "Choose a payment method" });
  if (method !== "cash" && !reference) return res.status(400).json({ error: "Enter the transaction ID" });
  await pool.query("update buildings set fee_status = 'submitted', fee_method = $2, fee_reference = $3, fee_submitted_at = now() where id = $1", [b.id, method, reference || ""]);
  res.json(feeOut(await one("select * from buildings where id = $1", [b.id])));
}));

// ---------- super admin ----------
app.get("/api/super/stats", superAuth, h(async (_req, res) => {
  const s = await one(`select
    (select count(*)::int from buildings) as total,
    (select count(*)::int from buildings where fee_status = 'paid') as active,
    (select count(*)::int from buildings where fee_status = 'submitted') as to_verify,
    (select count(*)::int from buildings where fee_status = 'unpaid') as unpaid,
    (select coalesce(sum(fee_amount), 0)::int from buildings where fee_status = 'paid') as collected,
    (select count(*)::int from users where role = 'admin') as admins`);
  const adminList = await many("select u.id, u.name, u.email, b.name as building, (u.reset_requested_at is not null) as \"resetRequested\" from users u join buildings b on b.id = u.building_id where u.role = 'admin' order by b.id desc, u.id");
  res.json({ total: s.total, active: s.active, toVerify: s.to_verify, unpaid: s.unpaid, collected: s.collected, admins: s.admins, adminList });
}));

// super admin sets a new password for a building admin, or ignores the request (no password sent)
app.patch("/api/super/admins/:id", superAuth, h(async (req, res) => {
  const id = num(req.params.id);
  if (!(await one("select 1 from users where id = $1 and role = 'admin'", [id]))) return res.status(404).json({ error: "Admin not found" });
  const password = String(req.body?.password || "");
  if (!password && !req.body?.ignoreReset) return res.status(400).json({ error: "Enter a new password" });
  if (password && password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
  if (password) await setPassword(id, password);
  else await pool.query("update users set reset_requested_at = null where id = $1", [id]);
  res.json({ ok: true });
}));

app.patch("/api/super/buildings/:id", superAuth, h(async (req, res) => {
  const id = num(req.params.id);
  if (!(await one("select 1 from buildings where id = $1", [id]))) return res.status(404).json({ error: "Building not found" });
  const { name, feeAmount } = req.body || {};
  if (name !== undefined) {
    if (!String(name).trim()) return res.status(400).json({ error: "Building name is required" });
    await pool.query("update buildings set name = $2 where id = $1", [id, String(name).trim()]);
  }
  if (feeAmount !== undefined && Number(feeAmount) >= 0) await pool.query("update buildings set fee_amount = $2 where id = $1", [id, Math.round(Number(feeAmount))]);
  res.json({ ok: true });
}));

// deletes the building with all its members, invoices, complaints and parking slots
app.delete("/api/super/buildings/:id", superAuth, h(async (req, res) => {
  const r = await pool.query("delete from buildings where id = $1", [num(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: "Building not found" });
  res.json({ ok: true });
}));

app.get("/api/super/buildings", superAuth, h(async (_req, res) => {
  const rows = await many(`select b.*,
    (select count(*)::int from users u where u.building_id = b.id and u.role = 'admin') as admin_count,
    (select string_agg(u.name || ' (' || u.email || ')', ', ') from users u where u.building_id = b.id and u.role = 'admin') as admins
    from buildings b order by b.id desc`);
  res.json(rows.map((b) => ({ ...feeOut(b), adminCount: b.admin_count, admins: b.admins || "-", createdAt: b.created_at })));
}));

app.post("/api/super/buildings/:id/approve-fee", superAuth, h(async (req, res) => {
  const id = num(req.params.id);
  const b = await one("select * from buildings where id = $1", [id]);
  if (!b) return res.status(404).json({ error: "Building not found" });
  if (b.fee_status === "paid") return res.status(400).json({ error: "Already paid" });
  const method = METHODS.includes(req.body?.method) ? req.body.method : b.fee_method || "cash";
  await pool.query(
    "update buildings set fee_status = 'paid', fee_method = $2, fee_paid_at = now(), fee_receipt_no = 'BRF-' || lpad(nextval('fee_receipt_seq')::text, 4, '0') where id = $1",
    [id, method]
  );
  res.json(feeOut(await one("select * from buildings where id = $1", [id])));
}));

app.post("/api/super/buildings/:id/reject-fee", superAuth, h(async (req, res) => {
  const id = num(req.params.id);
  const b = await one("select * from buildings where id = $1", [id]);
  if (!b) return res.status(404).json({ error: "Building not found" });
  if (b.fee_status === "paid") return res.status(400).json({ error: "Already paid" });
  await pool.query("update buildings set fee_status = 'unpaid', fee_method = null, fee_reference = null where id = $1", [id]);
  res.json(feeOut(await one("select * from buildings where id = $1", [id])));
}));

app.get("/api/super/settings", superAuth, h(async (_req, res) => res.json(await getPlatform())));
app.put("/api/super/settings", superAuth, h(async (req, res) => {
  for (const k of ["feeAmount", "easypaisaNumber", "jazzcashNumber", "cashNote"]) {
    if (req.body?.[k] !== undefined)
      await pool.query("insert into platform_settings(key, value) values ($1,$2) on conflict (key) do update set value = excluded.value", [k, String(req.body[k])]);
  }
  res.json(await getPlatform());
}));

// ---------- PDF invoices / receipts ----------
// The app asks for a short-lived link (10 min), then opens it in the browser to download.
const docToken = (userId, doc) => jwt.sign({ id: userId, doc }, SECRET, { expiresIn: "10m" });
const readDocToken = (req, doc) => {
  try {
    const p = jwt.verify(String(req.query.t || ""), SECRET);
    return p.doc === doc ? p : null;
  } catch {
    return null;
  }
};
const dstr = (d) => (d ? new Date(d).toLocaleDateString("en-GB") : "-");
const money = (n) => `Rs ${Number(n).toLocaleString("en-US")}`;

function sendPdf(res, filename, { building, title, paid, rows }) {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  doc.pipe(res);
  doc.fontSize(24).fillColor("#2563eb").text("LivingSync", 50, 50);
  doc.fontSize(12).fillColor("#6b7280").text(building);
  doc.moveDown(1.5);
  doc.fontSize(20).fillColor("#111827").text(title);
  if (paid) doc.fontSize(14).fillColor("#16a34a").text("PAID");
  doc.moveDown(0.8);
  let y = doc.y;
  doc.moveTo(50, y).lineTo(545, y).strokeColor("#e5e7eb").stroke();
  y += 14;
  for (const [k, v] of rows) {
    doc.fontSize(11).fillColor("#6b7280").text(k, 50, y, { width: 170 });
    const a = doc.y;
    doc.fillColor("#111827").text(String(v), 230, y, { width: 315 });
    y = Math.max(a, doc.y) + 8;
  }
  doc.moveTo(50, y).lineTo(545, y).strokeColor("#e5e7eb").stroke();
  doc.fontSize(9).fillColor("#9ca3af").text(`Generated by LivingSync on ${dstr(new Date())}. This is a computer generated document.`, 50, y + 14, { width: 495 });
  doc.end();
}

// resident (own invoice) or admin of the same building
app.get("/api/invoices/:id/pdf-link", auth, h(async (req, res) => {
  const id = num(req.params.id);
  const inv = req.user.role === "admin" ? await buildingInvoice(id, req.user.building_id) : await one("select * from invoices where id = $1 and user_id = $2", [id, req.user.id]);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  res.json({ url: `/api/pdf/invoice/${id}?t=${docToken(req.user.id, `invoice:${id}`)}` });
}));

app.get("/api/pdf/invoice/:id", h(async (req, res) => {
  const id = num(req.params.id);
  const p = readDocToken(req, `invoice:${id}`);
  if (!p) return res.status(401).send("This link expired. Go back to the app and tap download again.");
  const viewer = await one(`${USER_SQL} where u.id = $1`, [p.id]);
  const r = await one(
    `select i.*, ${U}, u.building_id, b.name as building_name from invoices i
     join users u on u.id = i.user_id join buildings b on b.id = u.building_id where i.id = $1`,
    [id]
  );
  if (!viewer || !r || !(viewer.id === r.user_id || (viewer.role === "admin" && viewer.building_id === r.building_id))) return res.status(404).send("Not found");

  const paid = r.status === "paid";
  const rows = [
    ["Invoice no.", `INV-${pad(r.id)}`],
    ["Resident", r.u_name],
    ["Flat / House", r.u_flat],
    ["Maintenance month", r.month],
    ["Due date", r.due_date || "-"],
    ["Amount", money(r.amount)],
    ["Status", paid ? "Paid" : r.status === "submitted" ? "Payment submitted - waiting for confirmation" : "Unpaid"],
  ];
  if (r.method) rows.push(["Payment method", { cash: "Cash", easypaisa: "EasyPaisa", jazzcash: "JazzCash" }[r.method]]);
  if (r.reference) rows.push(["Transaction ID", r.reference]);
  if (paid) rows.push(["Receipt no.", r.receipt_no], ["Paid on", dstr(r.paid_at)]);
  sendPdf(res, `${paid ? r.receipt_no : `INV-${pad(r.id)}`}.pdf`, { building: r.building_name, title: paid ? "PAYMENT RECEIPT" : "MAINTENANCE INVOICE", paid, rows });
}));

// building registration fee invoice / receipt (for the building admin)
app.get("/api/building/fee/pdf-link", feeAdmin, h(async (req, res) => {
  res.json({ url: `/api/pdf/fee/${req.user.building_id}?t=${docToken(req.user.id, `fee:${req.user.building_id}`)}` });
}));

app.get("/api/pdf/fee/:id", h(async (req, res) => {
  const id = num(req.params.id);
  const p = readDocToken(req, `fee:${id}`);
  if (!p) return res.status(401).send("This link expired. Go back to the app and tap download again.");
  const viewer = await one(`${USER_SQL} where u.id = $1`, [p.id]);
  const b = await one("select * from buildings where id = $1", [id]);
  if (!viewer || !b || !((viewer.role === "admin" && viewer.building_id === b.id) || viewer.role === "superadmin")) return res.status(404).send("Not found");
  const paid = b.fee_status === "paid";
  const rows = [
    ["Building", b.name],
    ["Fee", "Building registration"],
    ["Amount", money(b.fee_amount)],
    ["Status", paid ? "Paid" : b.fee_status === "submitted" ? "Payment submitted - waiting for confirmation" : "Unpaid"],
  ];
  if (b.fee_method) rows.push(["Payment method", { cash: "Cash", easypaisa: "EasyPaisa", jazzcash: "JazzCash" }[b.fee_method]]);
  if (b.fee_reference) rows.push(["Transaction ID", b.fee_reference]);
  if (paid && b.fee_receipt_no) rows.push(["Receipt no.", b.fee_receipt_no], ["Paid on", dstr(b.fee_paid_at)]);
  sendPdf(res, `${paid && b.fee_receipt_no ? b.fee_receipt_no : `FEE-${pad(b.id)}`}.pdf`, {
    building: b.name,
    title: paid ? "REGISTRATION FEE RECEIPT" : "REGISTRATION FEE INVOICE",
    paid,
    rows,
  });
}));

app.get("/", (_req, res) => res.send("LivingSync API running"));
app.get("/api/health", (_req, res) => res.json({ ok: true }));

export default app;

if (!process.env.VERCEL) {
  await ensureReady();
  app.listen(PORT, "0.0.0.0", () => console.log(`API running on http://localhost:${PORT} (Postgres connected)`));
}
