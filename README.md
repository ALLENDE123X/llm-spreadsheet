# LLM Spreadsheet

A web spreadsheet application with async LLM formula execution.

## Features

- **Web Spreadsheet**: Create, open, edit, and save spreadsheets with data persisted in Supabase
- **LLM Formulas**: Two custom formulas powered by OpenAI:
  - `=findCasNumber(input)` - Returns CAS registry number for chemicals (with 85%+ confidence)
  - `=getQuantity(input)` - Parses messy quantity descriptions into normalized format
- **Cell References**: Formulas support A1-style cell references (e.g., `=findCasNumber(A1)`)
- **Async Execution**: LLM calls run asynchronously via Inngest; cells show "Queued" → "Running" → result
- **Rate Limiting**: 30 formula executions per minute to prevent API abuse
- **Persistence**: Leave and come back later - all data and formula results are saved

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 App Router + TypeScript |
| Database | Supabase (Postgres) |
| Async Jobs | Inngest |
| LLM | OpenAI GPT-4o-mini |
| Spreadsheet UI | Handsontable |
| Data Fetching | TanStack Query (polling) |

## Setup

### Prerequisites

- Node.js 18+
- npm
- Supabase project (for Postgres database)
- OpenAI API key
- Inngest account (free tier works)

### 1. Environment Variables

The `.env` file should already contain:

```env
OPENAI_API_KEY=sk-...

NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...

INNGEST_EVENT_KEY=...
INNGEST_SIGNING_KEY=...
```

### 2. Run Database Migrations

Copy the contents of `supabase/migrations/0001_init.sql` and run it in your Supabase SQL Editor:

1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Paste the migration SQL
4. Click **Run**

This creates the following tables:
- `spreadsheets` - Spreadsheet metadata
- `cells` - Cell data with (row, col) positioning
- `formula_runs` - Track async formula execution
- `rate_limit_windows` - Per-minute rate limiting

### 3. Install Dependencies

```bash
npm install
```

### 4. Start Development Server

```bash
npm run dev
```

The app will be available at [http://localhost:3000](http://localhost:3000)

### 5. Start Inngest Dev Server

In a separate terminal:

```bash
npx inngest-cli@latest dev
```

This starts the Inngest dev server at [http://localhost:8288](http://localhost:8288).

Visit the Inngest dashboard to:
- Verify your app is connected
- Monitor formula executions
- Debug any issues

## Usage

### Creating a Spreadsheet

1. Visit the home page (`/`)
2. Click **+ New Spreadsheet**
3. You'll be redirected to the editor

### Entering Data

- Click any cell to edit
- Type text, numbers, or formulas
- Press Enter or click away to save

### Using Formulas

**Find CAS Number:**
```
=findCasNumber("sodium bicarbonate")
=findCasNumber(A1)  // Uses value from cell A1
```

**Parse Quantity:**
```
=getQuantity("three boxes of 12 gallon containers")
=getQuantity(B2)  // Uses value from cell B2
```

### Formula Status

- **Queued...** - Formula is waiting to run
- **Running...** - LLM call in progress
- **[result]** - Completed successfully
- **ERR: ...** - Something went wrong

## Architecture

```
┌─────────────────┐      ┌─────────────────┐
│   Next.js App   │◀────▶│    Supabase     │
│                 │      │   (Postgres)    │
│  ┌───────────┐  │      └────────┬────────┘
│  │Handsontable│  │               │
│  └───────────┘  │               │
│        │        │      ┌────────▼────────┐
│        ▼        │      │    Inngest      │
│  ┌───────────┐  │◀────▶│  (Async Jobs)   │
│  │API Routes │  │      └────────┬────────┘
│  └───────────┘  │               │
└─────────────────┘      ┌────────▼────────┐
                         │     OpenAI      │
                         │  (GPT-4o-mini)  │
                         └─────────────────┘
```

### Data Flow

1. User edits cell → POST to `/api/spreadsheets/[id]/cells`
2. If formula detected → create `formula_run` → send Inngest event
3. Inngest function:
   - Checks rate limit (30/min)
   - Updates cell to "Running…"
   - Calls OpenAI with strict JSON output
   - Updates cell with result
4. Client polls cells every 2s → UI updates automatically

### Security Model

- **Reads**: Client uses `NEXT_PUBLIC_SUPABASE_*` (anon key via RLS)
- **Writes**: All mutations via Next.js API routes using `SUPABASE_SERVICE_ROLE_KEY`
- **No Auth**: This is a demo app; production would add authentication

## Design Tradeoffs

### Polling vs Realtime Subscriptions

**Choice**: 2-second polling with TanStack Query

**Why**:
- Simpler to implement and debug
- No WebSocket connection management
- Good enough for demo (2s latency is acceptable)
- Supabase Realtime adds complexity for edge cases

**Alternative**: Supabase Realtime for instant updates

### Idempotency via Input Hash

**Choice**: SHA-256 hash of `(formula_name + input_resolved)`

**Why**:
- Prevents duplicate LLM calls for same input
- Allows cache reuse (if formula already succeeded, skip LLM)
- Simple and deterministic

**Tradeoff**: Changing a referenced cell (A1) doesn't auto-update dependent cells. Would need a dependency graph for that.

### Rate Limiting via Database

**Choice**: `rate_limit_windows` table with atomic SQL function

**Why**:
- No external service required
- Works across all Inngest workers
- Atomic check-and-increment prevents race conditions

**Tradeoff**: Simple minute-bucket approach; production might want sliding window or token bucket.

### Formula Confidence Thresholds

- `findCasNumber`: 85% confidence + CAS regex validation
- `getQuantity`: 80% confidence

**Why**: LLMs hallucinate; high thresholds reduce false positives. Returns "N/A" when uncertain.

## API Reference

### Spreadsheets

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/spreadsheets` | List all spreadsheets |
| POST | `/api/spreadsheets` | Create spreadsheet |
| GET | `/api/spreadsheets/[id]` | Get spreadsheet metadata |

### Cells

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/spreadsheets/[id]/cells` | Get all cells |
| POST | `/api/spreadsheets/[id]/cells` | Upsert cell (triggers formula if applicable) |

### Formula Runs

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/spreadsheets/[id]/runs` | Get formula runs (optional `?status=QUEUED`) |

## File Structure

```
src/
├── app/
│   ├── api/
│   │   ├── inngest/route.ts      # Inngest webhook handler
│   │   └── spreadsheets/         # REST API routes
│   ├── s/[id]/page.tsx           # Spreadsheet editor page
│   ├── page.tsx                  # Home page
│   ├── layout.tsx                # Root layout
│   └── globals.css               # Styles
├── components/
│   └── SpreadsheetEditor.tsx     # Handsontable wrapper
├── inngest/
│   ├── client.ts                 # Inngest client
│   └── functions.ts              # runFormula function
└── lib/
    ├── formula/                  # Parser, hash utils
    ├── openai/                   # LLM functions
    ├── query/                    # TanStack Query hooks
    ├── supabase/                 # DB clients
    └── types.ts                  # TypeScript types

supabase/
└── migrations/
    └── 0001_init.sql             # Database schema
```

## License

MIT
