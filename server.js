const express = require("express");
const path = require("path");
const crypto = require("crypto");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;
const UPSTREAM_API = "https://wastatus-8mg57tmn.manus.space/v1/status";

// ---- Visitor counter (Supabase / PostgreSQL) ----
const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 1 })
  : null;

let dbReady = null;
function initDb() {
  if (!dbReady) dbReady = createTable().catch((e) => { dbReady = null; throw e; });
  return dbReady;
}

async function createTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS visitors (
      visitor_id TEXT PRIMARY KEY,
      first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
      last_seen  TIMESTAMPTZ NOT NULL DEFAULT now(),
      visits     INTEGER NOT NULL DEFAULT 1
    )`);
}

async function getCounts() {
  await initDb();
  const { rows } = await pool.query("SELECT COUNT(*)::int AS visitors, COALESCE(SUM(visits),0)::int AS visits FROM visitors");
  return rows[0];
}

function readCookie(req, name) {
  const m = (req.headers.cookie || "").match(new RegExp("(?:^|; )" + name + "=([^;]+)"));
  return m ? m[1] : null;
}

app.disable("x-powered-by");
app.use(express.json({ limit: "8kb" }));
app.post("/api/visit", async (req, res) => {
  if (!pool) return res.json({ ok: false, reason: "DATABASE_URL is not set" });
  try {
    let id = readCookie(req, "vid");
    const isValid = id && /^[a-f0-9]{32}$/.test(id);
    if (!isValid) {
      id = crypto.randomBytes(16).toString("hex");
      res.setHeader("Set-Cookie", `vid=${id}; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax`);
    }
    await initDb();
    await pool.query(
      `INSERT INTO visitors (visitor_id) VALUES ($1)
       ON CONFLICT (visitor_id) DO UPDATE SET visits = visitors.visits + 1, last_seen = now()`,
      [id]
    );
    res.json({ ok: true, ...(await getCounts()) });
  } catch (e) {
    console.error("visit error:", e.message);
    res.status(500).json({ ok: false, reason: e.message });
  }
});

app.get("/api/visitors", async (_req, res) => {
  if (!pool) return res.json({ ok: false, reason: "DATABASE_URL is not set" });
  try { res.json({ ok: true, ...(await getCounts()) }); }
  catch (e) { res.status(500).json({ ok: false, reason: e.message }); }
});

app.use(express.static(path.join(__dirname, "public")));

app.post("/api/check", async (req, res) => {
  const number = String(req.body?.number || "").trim();

  // Require international format; allow spaces/dashes in input, normalize them.
  const normalized = number.replace(/[\s()-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    return res.status(400).json({
      ok: false,
      error: { code: "invalid_phone_number", message: "Enter a valid international number, e.g. +94771234567." }
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const upstream = await fetch(UPSTREAM_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ number: normalized }),
      signal: controller.signal
    });

    const raw = await upstream.text();
    let data;
    try { data = JSON.parse(raw); }
    catch { data = { ok: false, error: { message: "The status provider returned an unreadable response." } }; }

    res.status(upstream.ok ? 200 : upstream.status).json(data);
  } catch (error) {
    const timedOut = error.name === "AbortError";
    res.status(502).json({
      ok: false,
      error: { code: timedOut ? "upstream_timeout" : "upstream_unavailable",
        message: timedOut ? "The status provider took too long to respond. Try again." : "Could not reach the status provider. Try again later." }
    });
  } finally {
    clearTimeout(timeout);
  }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

module.exports = app; // for Vercel

if (require.main === module) {
  app.listen(PORT, () => console.log(`WhatsApp Ban Checker Pro running on port ${PORT}`));
}
