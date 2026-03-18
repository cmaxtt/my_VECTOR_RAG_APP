import { Pool } from "pg";
import dotenv from "dotenv";
import { pipeline } from "@xenova/transformers";

dotenv.config();

const pool = new Pool({
  host: process.env.PG_HOST || "127.0.0.1",
  port: parseInt(process.env.PG_PORT) || 5433,
  user: process.env.PG_USER || "postgres",
  password: process.env.PG_PWD || "password",
  database: process.env.PG_DB || "graphrag",
});

async function migrate() {
  const client = await pool.connect();
  try {
    console.log("Starting migration...");

    // 1. Create the new table
    await client.query(`
      CREATE EXTENSION IF NOT EXISTS vector;

      CREATE TABLE IF NOT EXISTS query_embeddings (
          id BIGSERIAL PRIMARY KEY,
          question TEXT NOT NULL,
          description TEXT,
          sql_query TEXT NOT NULL,
          query_type VARCHAR(50),
          associated_tables TEXT[],
          table_links JSONB,
          used_columns JSONB,
          version INTEGER NOT NULL DEFAULT 1,
          is_active BOOLEAN DEFAULT true,
          embedding VECTOR(768) NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_query_embeddings_active ON query_embeddings(is_active);
      CREATE INDEX IF NOT EXISTS idx_query_embeddings_embedding_cosine 
          ON query_embeddings 
          USING hnsw (embedding vector_cosine_ops);
    `);
    console.log("Table 'query_embeddings' created/verified.");

    // 2. Load the embedding model
    console.log("Loading embedding model...");
    const extractor = await pipeline("feature-extraction", "Xenova/all-mpnet-base-v2");

    // 3. Migrate existing data from 'chunks' if any
    const existingChunks = await client.query("SELECT content FROM chunks");
    if (existingChunks.rows.length > 0) {
      console.log(`Migrating ${existingChunks.rows.length} existing chunks...`);
      for (const row of existingChunks.rows) {
        const content = row.content;
        
        // Basic heuristic: if it looks like SQL, treat it as such
        const isSql = content.trim().toUpperCase().startsWith("SELECT");
        const question = isSql ? "General query for sales/inventory" : content;
        const sql = isSql ? content : "-- No SQL identified";

        const output = await extractor(question, { pooling: "mean", normalize: true });
        const vector = Array.from(output.data);
        const vectorString = `[${vector.join(",")}]`;

        await client.query(
          "INSERT INTO query_embeddings (question, sql_query, embedding, query_type) VALUES ($1, $2, $3, $4)",
          [question, sql, vectorString, "SELECT"]
        );
      }
      console.log("Migration of existing data complete.");
    }

  } catch (err) {
    console.error("Migration failed:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
