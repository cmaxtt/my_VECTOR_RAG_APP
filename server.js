import express from "express";
import { Pool } from "pg";
import { pipeline } from "@xenova/transformers";
import OpenAI from "openai";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const port = 3033;

app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

// JSON parsing error handler
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.error('JSON Syntax Error:', err.message);
    return res.status(400).json({ error: "Invalid JSON in request body" });
  }
  next();
});

// For serving the vanilla HTML/CSS/JS frontend
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, "public")));

// Configure PostgreSQL Pool to connect to Docker DB running on 5433
const pool = new Pool({
  host: process.env.PG_HOST || "127.0.0.1",
  port: parseInt(process.env.PG_PORT) || 5433,
  user: process.env.PG_USER || "postgres",
  password: process.env.PG_PWD || "password",
  database: process.env.PG_DB || "graphrag",
});

pool.on("error", (err) => {
  console.error("Unexpected error on idle client", err);
  process.exit(-1);
});

// Configure OpenAI SDK to hit DeepSeek
const openai = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com/v1", // Adjust as necessary
});

// Load the embedding model (Singleton approach)
let extractor;
async function getExtractor() {
  if (!extractor) {
    console.log("Loading local embeddings model (Xenova/all-mpnet-base-v2)...");
    // This model produces 768 dims vectors matching the target python environment
    extractor = await pipeline("feature-extraction", "Xenova/all-mpnet-base-v2");
    console.log("Model loaded successfully.");
  }
  return extractor;
}

// Ensure model triggers loading early
getExtractor().catch(console.error);

app.post("/api/query", async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: "Missing prompt" });
    }

    console.log(`Processing query: "${prompt}"`);

    // 1. Generate text embeddings utilizing same model
    const ext = await getExtractor();
    const output = await ext(prompt, { pooling: "mean", normalize: true });
    
    // Convert to standard JS array and stringify for postgres
    let vector = Array.from(output.data);
    const vectorString = `[${vector.join(",")}]`;

    // 2. Query Postgres vector DB
    // Using `<=>` for cosine distance natively supported by pgvector
    const query = `
      SELECT id, question, sql_query, associated_tables, table_links, query_type
      FROM query_embeddings
      WHERE is_active = true
      ORDER BY embedding <=> $1
      LIMIT 5
    `;

    const result = await pool.query(query, [vectorString]);
    const matches = result.rows;

    if (matches.length === 0) {
      return res.json({ 
        response: "No relevant SQL context found in the database.",
        contextUsed: []
      });
    }

    // Combine retrieved context into a structured format for the LLM
    const contextStr = matches.map((m, i) => {
      let snippet = `--- Example ${i + 1} ---\n`;
      snippet += `User Question: ${m.question}\n`;
      snippet += `SQL Query (SQL Server): ${m.sql_query}\n`;
      if (m.associated_tables && m.associated_tables.length > 0) {
        snippet += `Tables: ${m.associated_tables.join(", ")}\n`;
      }
      if (m.table_links && Object.keys(m.table_links).length > 0) {
        snippet += `Relationships: ${JSON.stringify(m.table_links)}\n`;
      }
      return snippet;
    }).join("\n\n");

    // 3. System Prompt for SQL Generation
    const systemPrompt = `You are an expert SQL Server developer. Your task is to generate a valid T-SQL (SQL Server) query based on the user's natural language request.
Use the provided context snippets from a vector database to understand the schema, table relationships, and common query patterns.

==== CONTEXT SNIPPETS ====
${contextStr}
==========================

Rules:
1. Generate ONLY valid SQL Server (T-SQL) code.
2. Use schema prefixes like 'dbo.' if suggested by the context.
3. If the request is not clear, ask for clarification.
4. If you cannot generate the query from the context, explain why.
5. Provide a brief explanation of what the query does.`;

    console.log("Synthesizing SQL response via DeepSeek API...");
    // 4. Pass back to LLM via DeepSeek
    const completion = await openai.chat.completions.create({
      model: "deepseek-chat",
      messages: [
        { role: "system", "content": systemPrompt },
        { role: "user", "content": prompt }
      ]
    });

    const llmAnswer = completion.choices[0].message.content;

    console.log("Operation complete.");
    return res.json({
      response: llmAnswer,
      contextUsed: matches.map(m => m.id)
    });

  } catch (error) {
    console.error("Error processing query:", error);
    res.status(500).json({ error: "Internal server error", details: error.message });
  }
});

app.listen(port, () => {
  console.log(`Vector RAG Web App executing at http://localhost:${port}`);
  console.log("Waiting for embedder...");
});
