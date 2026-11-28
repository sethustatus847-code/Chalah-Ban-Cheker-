const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const UPSTREAM_API = "https://wastatus-8mg57tmn.manus.space/v1/status";

app.disable("x-powered-by");
app.use(express.json({ limit: "8kb" }));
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

app.listen(PORT, () => console.log(`WhatsApp Ban Checker Pro running on port ${PORT}`));
