# Vector RAG NerveCenter

NerveCenter is a powerful Semantic Query Platform built with **Node.js**, **PostgreSQL (pgvector)**, and **DeepSeek API**. It allows users to query a vectorized database using natural language and receive valid **SQL Server (T-SQL)** queries as responses.

## Features
- **Semantic Search**: Uses local embeddings (`Xenova/all-mpnet-base-v2`) to find relevant SQL snippets and schema context.
- **RAG for SQL**: Enhances LLM prompts with rich metadata (tables, relationships, query types) to produce accurate SQL Server code.
- **Modern UI**: A sleek, "glassmorphism" inspired dark-mode interface for interacting with the Vector DB.
- **T-SQL Optimized**: Specifically tuned to generate T-SQL compatible with SQL Server environments.

## Architecture
- **Backend**: Express.js server handling embedding generation and LLM synthesis.
- **Database**: PostgreSQL with `pgvector` extension for efficient vector similarity searches.
- **LLM**: DeepSeek-67B (via API) for high-quality SQL generation.
- **Frontend**: Vanilla JavaScript/CSS SPA for a responsive user experience.

## Setup Instructions

### Prerequisites
- Node.js installed.
- Docker (for running PostgreSQL with pgvector).
- DeepSeek API Key.

### 1. Database Setup
Run the PostgreSQL container (standard pgvector image):
```bash
docker run --name pgvector -e POSTGRES_PASSWORD=password -p 5433:5432 -d ankane/pgvector
```

### 2. Environment Configuration
Create a `.env` file in the root directory:
```env
DEEPSEEK_API_KEY=your_api_key_here
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
PG_HOST=127.0.0.1
PG_PORT=5433
PG_USER=postgres
PG_PWD=password
PG_DB=graphrag
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Migration and Seeding
Initialize the schema and seed it with meaningful SQL context:
```bash
node migrate_schema.js
node seed_sql_context.js
```

### 5. Start the Application
```bash
node server.js
```
The application will be accessible at `http://localhost:3033`.

## Usage
1. Enter a natural language request like: *"Show me total sales for each product including description"*.
2. The system retrieves relevant schema and SQL snippets from the vector store.
3. DeepSeek synthesizes a complete, valid T-SQL query and explains the logic.

## Created By
[cmaxtt](https://github.com/cmaxtt)
