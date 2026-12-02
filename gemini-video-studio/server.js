import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.static(path.join(__dirname, "public")));

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.warn("⚠️ GEMINI_API_KEY is missing in .env");
}

/* --------------------------------------------------
   Gemini Text Assistant
-------------------------------------------------- */

app.post("/api/assistant", async (req, res) => {
  try {
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({
        error: "Message is required"
      });
    }

    if (!GEMINI_API_KEY) {
      return res.status(500).json({
        error: "Gemini API key is not configured."
      });
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `
You are the AI assistant inside Gemini Video Studio.

The user may speak Tamil, English, or Tanglish.

Reply naturally and briefly.

You can help with:
- video prompts
- cinematic prompts
- camera settings
- lighting
- aspect ratio
- duration
- video ideas
- prompt enhancement

User message:
${message}
`
                }
              ]
            }
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini API error"
      });
    }

    const text =
      data.candidates?.[0]?.content?.parts
        ?.map(p => p.text || "")
        .join("") || "Sorry, I couldn't generate a response.";

    res.json({ reply: text });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Assistant request failed"
    });
  }
});

/* --------------------------------------------------
   Real Video Generation
-------------------------------------------------- */

app.post("/api/generate-video", async (req, res) => {
  try {
    const {
      prompt,
      aspectRatio = "9:16",
      duration = "5s",
      resolution = "720p"
    } = req.body;

    if (!prompt) {
      return res.status(400).json({
        error: "Video prompt is required"
      });
    }

    if (!GEMINI_API_KEY) {
      return res.status(500).json({
        error: "Gemini API key is not configured."
      });
    }

    const payload = {
      model: "gemini-omni-1.2-flash",

      input: [
        {
          type: "text",
          text: prompt
        }
      ],

      response_format: {
        type: "video",
        duration: duration,
        resolution: resolution,
        aspect_ratio: aspectRatio
      }
    };

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY
        },

        body: JSON.stringify(payload)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini video error:", data);

      return res.status(response.status).json({
        error:
          data.error?.message ||
          "Gemini video generation failed"
      });
    }

    /*
      Gemini may return the video directly in the
      interaction response.

      We search the returned steps for a video object.
    */

    let video = null;

    if (Array.isArray(data.steps)) {
      for (const step of data.steps) {
        if (
          step.type === "model_output" &&
          Array.isArray(step.content)
        ) {
          for (const item of step.content) {
            if (
              item.type === "video" &&
              item.data
            ) {
              video = {
                type: "base64",
                mimeType: item.mime_type || "video/mp4",
                data: item.data
              };
            }

            if (
              item.type === "video" &&
              item.uri
            ) {
              video = {
                type: "uri",
                mimeType: item.mime_type || "video/mp4",
                uri: item.uri
              };
            }
          }
        }
      }
    }

    /*
      Some responses may expose the generated
      video through response fields.
    */

    if (!video && data.response?.video) {
      const v = data.response.video;

      if (v.data) {
        video = {
          type: "base64",
          mimeType: v.mime_type || "video/mp4",
          data: v.data
        };
      }

      if (v.uri) {
        video = {
          type: "uri",
          mimeType: v.mime_type || "video/mp4",
          uri: v.uri
        };
      }
    }

    if (!video) {
      return res.status(502).json({
        error:
          "Gemini accepted the request but did not return a video in the expected response format.",
        interaction: data
      });
    }

    res.json({
      success: true,
      video,
      interactionId: data.id || null
    });

  } catch (error) {
    console.error("VIDEO ERROR:", error);

    res.status(500).json({
      error: error.message || "Video generation failed"
    });
  }
});

/* --------------------------------------------------
   Health Check
-------------------------------------------------- */

app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    geminiConfigured: Boolean(GEMINI_API_KEY)
  });
});

/* --------------------------------------------------
   Frontend
-------------------------------------------------- */

app.get("/{*splat}", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

app.listen(PORT, () => {
  console.log("");
  console.log("====================================");
  console.log("🚀 Gemini Video Studio");
  console.log("====================================");
  console.log(`🌐 http://localhost:${PORT}`);
  console.log(
    `🔑 Gemini API: ${
      GEMINI_API_KEY ? "Configured" : "Missing"
    }`
  );
  console.log("====================================");
});