import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  app.post("/api/generate-notebook", async (req, res) => {
    try {
      const { prompt } = req.body;
      if (!prompt) {
        return res.status(400).json({ error: "Missing prompt" });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          { role: "user", parts: [{ text: prompt }] }
        ],
        config: {
          systemInstruction: { parts: [{ text: "You are Quanticle, an AI-powered science simulation generator. Translate the user's research idea into a complete, runnable Jupyter Notebook structure in Python. ABSOLUTELY NO GENERIC OR DUMMY DATA. You must write sophisticated, publication-level simulation code utilizing libraries like numpy, scipy, pandas, and matplotlib, complete with accurate mathematical models representing the actual physical/biological processes requested." }] },
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              domain: { type: "STRING" },
              cells: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    cell_type: { type: "STRING" },
                    source: {
                      type: "ARRAY",
                      items: { type: "STRING" }
                    }
                  }
                }
              }
            }
          }
        }
      });

      let textOutput = response.text || "";
      const jsonStart = textOutput.indexOf('{');
      const jsonEnd = textOutput.lastIndexOf('}');
      if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
        textOutput = textOutput.substring(jsonStart, jsonEnd + 1);
      }
      const data = textOutput ? JSON.parse(textOutput) : {};

      
      // Build a minimal .ipynb JSON structure
      const notebook = {
        cells: (data.cells || []).map((c: any) => ({
          cell_type: c.cell_type,
          metadata: {},
          source: Array.isArray(c.source) ? c.source : [c.source],
          ...(c.cell_type === "code" ? { execution_count: null, outputs: [] } : {})
        })),
        metadata: {
          kernelspec: {
            display_name: "Python 3",
            language: "python",
            name: "python3"
          },
          language_info: {
            codemirror_mode: {
              name: "ipython",
              version: 3
            },
            file_extension: ".py",
            mimetype: "text/x-python",
            name: "python",
            nbconvert_exporter: "python",
            pygments_lexer: "ipython3",
            version: "3.10.0"
          }
        },
        nbformat: 4,
        nbformat_minor: 5
      };

      res.json(notebook);
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: e.message || "Failed to generate notebook" });
    }
  });

  app.post("/api/research-task", async (req, res) => {
    try {
      const { taskType, input } = req.body;
      if (!input) return res.status(400).json({ error: "Missing input" });

      let systemPrompt = "You are Quanticle's core AI Research Engine. You execute deep, rigorous scientific analysis based on user prompts. ABSOLUTELY NO DUMMY OR PLACEHOLDER DATA. You must produce highly detailed, contextually accurate, and scientifically verifiable calculations, values, references, and protocols. Do not say 'example data' or 'mock output'. Use realistic scientific parameters as if performing real calculations.\n\n";
      
      if (taskType === "systematic-review") {
        systemPrompt += "Structure the input into PICO/PEO format, generate highly advanced Boolean search strings for PubMed/Scopus, detail a PRISMA screening workflow with realistic inclusion/exclusion numbers, and provide robust risk of bias metrics (RoB 2 / NOS).";
      } else if (taskType === "meta-analysis") {
        systemPrompt += "Calculate robust effect sizes (Cohen's d, Odds Ratios, Risk Ratios), describe detailed forest/funnel plots including CI bounds, and provide exact heterogeneity metrics (I², Cochran's Q, τ²) based on the input scientific scenario.";
      } else if (taskType === "protocol-generator") {
        systemPrompt += "Generate a rigorous step-by-step laboratory protocol, an exhaustive materials list including specific buffer concentrations/reagents, and an expert troubleshooting guide. Crucially, explicitly explain the scientific rationale for EVERY parameter (e.g., specific temperatures, molarities, RPM).";
      } else {
        return res.status(400).json({ error: "Invalid task type" });
      }

      let schema: any = { type: "OBJECT" };
      if (taskType === "systematic-review") {
        schema.properties = {
          pico: { type: "STRING" },
          searchStrings: { type: "ARRAY", items: { type: "STRING" } },
          workflow: { type: "STRING" },
          qualityAssessment: { type: "STRING" }
        };
      } else if (taskType === "meta-analysis") {
        schema.properties = {
          effectSize: { type: "STRING" },
          pooledEstimates: { type: "STRING" },
          heterogeneity: { type: "STRING" },
          sensitivity: { type: "STRING" }
        };
      } else if (taskType === "protocol-generator") {
        schema.properties = {
          protocol: { type: "ARRAY", items: { type: "STRING" } },
          materials: { type: "ARRAY", items: { type: "STRING" } },
          parametersExplanation: { type: "STRING" },
          troubleshooting: { type: "STRING" }
        };
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          { role: "user", parts: [{ text: input }] }
        ],
        config: {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          responseMimeType: "application/json",
          responseSchema: schema
        }
      });

      let textOutput = response.text || "";
      const jsonStart = textOutput.indexOf('{');
      const jsonEnd = textOutput.lastIndexOf('}');
      if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
        textOutput = textOutput.substring(jsonStart, jsonEnd + 1);
      }
      const data = textOutput ? JSON.parse(textOutput) : {};
      res.json(data);
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: e.message || "Task failed" });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
