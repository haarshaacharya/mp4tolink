const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_SIZE = 200 * 1024 * 1024;
const STATS_FILE = path.join(__dirname, "stats.json");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE }
});

function readCount() {
  try {
    const raw = JSON.parse(fs.readFileSync(STATS_FILE, "utf8"));
    return Number(raw.generatedLinks) || 0;
  } catch {
    return 0;
  }
}

function incrementCount() {
  const next = readCount() + 1;
  try {
    fs.writeFileSync(STATS_FILE, JSON.stringify({ generatedLinks: next }));
  } catch {}
  return next;
}

const ALLOWED_ORIGINS = new Set([
  "https://mp4tolink.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || ALLOWED_ORIGINS.has(origin)) return cb(null, true);
      return cb(new Error("Not allowed by CORS"));
    }
  })
);
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ ok: true, generatedLinks: readCount() });
});

app.get("/stats", (req, res) => {
  res.json({ generatedLinks: readCount() });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

async function uploadToCatbox(file) {
  const formData = new FormData();
  formData.append("reqtype", "fileupload");
  formData.append(
    "fileToUpload",
    new Blob([file.buffer], { type: file.mimetype || "video/mp4" }),
    file.originalname || "demo.mp4"
  );

  const res = await fetch("https://catbox.moe/user/api.php", {
    method: "POST",
    headers: { "User-Agent": "Mozilla/5.0" },
    body: formData,
    signal: AbortSignal.timeout(120000)
  });

  const text = (await res.text()).trim();
  if (!res.ok || !text.startsWith("http")) {
    throw new Error(`Catbox (${res.status}): ${text || "failed"}`);
  }
  return text;
}

async function uploadToLitterbox(file) {
  const formData = new FormData();
  formData.append("reqtype", "fileupload");
  formData.append("time", "72h");
  formData.append(
    "fileToUpload",
    new Blob([file.buffer], { type: file.mimetype || "video/mp4" }),
    file.originalname || "demo.mp4"
  );

  const res = await fetch("https://litterbox.catbox.moe/resources/internals/api.php", {
    method: "POST",
    headers: { "User-Agent": "Mozilla/5.0" },
    body: formData,
    signal: AbortSignal.timeout(120000)
  });

  const text = (await res.text()).trim();
  if (!res.ok || !text.startsWith("http")) {
    throw new Error(`Litterbox (${res.status}): ${text || "failed"}`);
  }
  return text;
}

app.post("/api/upload", (req, res) => {
  upload.single("video")(req, res, async (err) => {
    if (err) {
      const msg = err.code === "LIMIT_FILE_SIZE" ? "File 200 MB se badi hai" : err.message;
      return res.status(400).json({ error: msg });
    }
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    try {
      const url = await uploadToCatbox(req.file);
      const totalLinks = incrementCount();
      return res.json({ url, host: "catbox", totalLinks });
    } catch {
      try {
        const url = await uploadToLitterbox(req.file);
        const totalLinks = incrementCount();
        return res.json({ url, host: "litterbox (72h)", totalLinks });
      } catch (litterErr) {
        return res.status(502).json({ error: litterErr.message || "Upload failed" });
      }
    }
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Eork API running on port ${PORT}`);
});