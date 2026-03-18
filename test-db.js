import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

const pool = new Pool({
  host: process.env.PG_HOST || "127.0.0.1",
  port: parseInt(process.env.PG_PORT) || 5433,
  user: process.env.PG_USER || "postgres",
  password: process.env.PG_PWD || "password",
  database: process.env.PG_DB || "graphrag",
});

async function testConnection() {
  try {
    const client = await pool.connect();
    console.log("Connected to database successfully");
    
    const res = await client.query("SELECT * FROM information_schema.tables WHERE table_name = 'chunks'");
    if (res.rowCount > 0) {
      console.log("Table 'chunks' exists");
      const countRes = await client.query("SELECT count(*) FROM chunks");
      console.log(`Table 'chunks' has ${countRes.rows[0].count} rows`);
      
      if (parseInt(countRes.rows[0].count) > 0) {
        const sampleRes = await client.query("SELECT id, content FROM chunks LIMIT 1");
        console.log("Sample chunk:", sampleRes.rows[0]);
      }
    } else {
      console.log("Table 'chunks' does not exist");
    }
    
    client.release();
  } catch (err) {
    console.error("Database connection error:", err.message);
  } finally {
    await pool.end();
  }
}

testConnection();
