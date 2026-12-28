const express = require("express");
const multer = require("multer");
const path = require("path");

const app = express();
const MAX_SIZE = 200 * 1024 * 1024; // 200 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE }
});

app.use(express.static(path.join(__dirname, "public")));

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

    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    console.log("Uploading:", req.file.originalname, req.file.size, "bytes");

    try {
      const url = await uploadToCatbox(req.file);
      return res.json({ url, host: "catbox" });
    } catch (catboxErr) {
      console.error("Catbox failed:", catboxErr.message);
      try {
        const url = await uploadToLitterbox(req.file);
        return res.json({ url, host: "litterbox (72h)" });
      } catch (litterErr) {
        console.error("Litterbox failed:", litterErr.message);
        return res.status(502).json({
          error: `${catboxErr.message} | ${litterErr.message}`
        });
      }
    }
  });
});

app.listen(3000, "127.0.0.1", () => {
  console.log("Running on http://127.0.0.1:3000");
});
