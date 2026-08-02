import express from "express";
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import multer from "multer";
import { fileURLToPath } from "url";
import path from "path";

// Setup __dirname untuk ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB
  },
});

const app = express();
app.use(express.json());

/* =========================================================
   STATIC FILES (FRONTEND)
========================================================= */
// Menyajikan semua file di dalam folder public (index.html, css/style.css, dll)
app.use(express.static(path.join(__dirname, "public")));

/* =========================================================
   CONFIG
========================================================= */

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "models/gemini-2.0-flash";

if (!apiKey) {
  console.error("❌ GEMINI_API_KEY tidak ditemukan pada file .env");
  process.exit(1);
}

console.log("==========================================");
console.log("🚀 Gemini Chatbot API");
console.log("==========================================");
console.log("API Key :", `${apiKey.substring(0, 8)}...`);
console.log("Model   :", model);
console.log("==========================================");

const ai = new GoogleGenAI({ apiKey });

/* =========================================================
   LIST AVAILABLE MODELS
========================================================= */

(async () => {
  try {
    console.log("\n========== AVAILABLE MODELS ==========");

    const models = await ai.models.list();

    for await (const item of models) {
      console.log(item.name);
    }

    console.log("======================================\n");
  } catch (err) {
    console.error("❌ Gagal mengambil daftar model");
    console.error(err);
  }
})();

/* =========================================================
   ROUTES
========================================================= */

// Endpoint status API dipindah ke /api/health agar tidak menimpa index.html
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Gemini Chatbot API is running.",
    model,
  });
});

app.post("/api/chat", upload.single("file"), async (req, res) => {
  const started = Date.now();

  try {
    const message = req.body.message;

    if (!message) {
      return res.status(400).json({
        success: false,
        message: "message wajib diisi",
      });
    }

    const parts = [];

    // Prompt
    parts.push({
      text: message,
    });

    // Jika ada file (Foto/Audio/Dokumen)
    if (req.file) {
      console.log("========== FILE ==========");
      console.log("Original :", req.file.originalname);
      console.log("MimeType :", req.file.mimetype);
      console.log("Size     :", req.file.size);
      console.log("==========================");

      parts.push({
        inlineData: {
          mimeType: req.file.mimetype,
          data: req.file.buffer.toString("base64"),
        },
      });
    }

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts,
        },
      ],
    });

    res.json({
      success: true,
      model_used: model,
      response_time: `${Date.now() - started} ms`,
      file_uploaded: req.file
        ? {
            filename: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size,
          }
        : null,
      reply: response.text,
    });
  } catch (error) {
    console.error("❌ Error API Chat:", error);

    let status = error.status || 500;
    let message = error.message;

    try {
      const parsed = JSON.parse(error.message);

      status = parsed.error.code;
      message = parsed.error.message;
    } catch {}

    res.status(status).json({
      success: false,
      message,
    });
  }
});

/* =========================================================
   SERVER
========================================================= */

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Server berjalan di http://localhost:${PORT}`);
});
