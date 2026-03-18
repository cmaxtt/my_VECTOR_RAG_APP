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

const seedData = [
  {
    question: "Get total quantity sold per product including description and stock levels",
    sql_query: `SELECT p.ProductCode, p.Description, SUM(id.Quantity) AS TotalSold, p.StockingUM, p.QuantityOnHand
FROM dbo.tblInvoiceDetails AS id
INNER JOIN dbo.tblInvoices AS i ON id.InvoiceID = i.InvoiceID
INNER JOIN dbo.tblProducts AS p ON id.ProductCode = p.ProductCode
GROUP BY p.ProductCode, p.Description, p.StockingUM, p.QuantityOnHand`,
    associated_tables: ["tblInvoices", "tblInvoiceDetails", "tblProducts"],
    table_links: {
      joins: [
        { from: "tblInvoiceDetails", to: "tblInvoices", on: "tblInvoiceDetails.InvoiceID = tblInvoices.InvoiceID" },
        { from: "tblInvoiceDetails", to: "tblProducts", on: "tblInvoiceDetails.ProductCode = tblProducts.ProductCode" }
      ]
    },
    query_type: "aggregate"
  },
  {
    question: "List products with low inventory matching sales history",
    sql_query: `SELECT p.ProductCode, p.Description, p.QuantityOnHand
FROM dbo.tblProducts p
WHERE p.QuantityOnHand < 10`,
    associated_tables: ["tblProducts"],
    query_type: "SELECT"
  },
  {
    question: "How are products, invoices and invoice details related?",
    sql_query: "-- SCHEMA CONTEXT\n-- tblInvoices(InvoiceID, InvoiceDate)\n-- tblInvoiceDetails(InvoiceID, ProductCode, Quantity, Description)\n-- tblProducts(ProductCode, Description, StockingUM, QuantityOnHand)",
    associated_tables: ["tblInvoices", "tblInvoiceDetails", "tblProducts"],
    table_links: {
      relationships: "tblInvoices is the header, tblInvoiceDetails contains line items linked by InvoiceID. tblProducts contains master data linked by ProductCode."
    },
    query_type: "schema"
  }
];

async function seed() {
  const extractor = await pipeline("feature-extraction", "Xenova/all-mpnet-base-v2");
  const client = await pool.connect();

  try {
    console.log("Seeding meaningful SQL context...");
    for (const item of seedData) {
      const output = await extractor(item.question, { pooling: "mean", normalize: true });
      const vector = Array.from(output.data);
      const vectorString = `[${vector.join(",")}]`;

      await client.query(
        `INSERT INTO query_embeddings (question, sql_query, associated_tables, table_links, query_type, embedding) 
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [item.question, item.sql_query, item.associated_tables, JSON.stringify(item.table_links || {}), item.query_type, vectorString]
      );
    }
    console.log("Seeding complete.");
  } catch (err) {
    console.error("Seeding failed:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
