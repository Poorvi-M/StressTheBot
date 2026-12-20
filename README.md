# StressTheBot

StressTheBot is a clinical AI safety stress-testing platform designed to evaluate how Large Language Models (LLMs) respond to clinical scenarios involving potential patient safety risks.

Instead of relying only on overall model accuracy or general-purpose AI evaluation, StressTheBot examines individual model responses against sourced clinical safety rules. It aims to identify potentially unsafe recommendations, missing safety warnings and gaps in expected clinical behaviour.

> **Disclaimer:** StressTheBot is a research and evaluation prototype. It is not intended for clinical diagnosis, treatment recommendations or real-world medical decision-making. Its automated evaluation results require human review.

## Key Features

- **Synthetic Clinical Scenarios:** Generate configurable patient scenarios using clinical parameters and constraints.
- **Parameter Sweeps:** Vary patient characteristics to investigate how model responses change across different scenarios.
- **Multi-Model Evaluation:** Execute scenarios against supported LLM providers and compare their responses.
- **Source-Linked Clinical Rules:** Evaluate responses against structured safety rules containing references to clinical guidelines.
- **Automated Response Extraction:** Extract relevant recommendations, warnings, monitoring suggestions and safety-related statements.
- **Rule-Based Evaluation:** Use deterministic pattern-based checks to identify potential violations and missing expected behaviours.
- **Risk Analysis:** Organise evaluation results by rule, severity, model and evaluation status.
- **Model Comparison:** Compare model responses and observed safety-related findings.
- **Human Review:** Flag results requiring further interpretation rather than treating automated findings as definitive clinical judgements.

## How It Works

StressTheBot follows a structured evaluation pipeline:

1. **Scenario Generation:** Generate synthetic patient profiles using configurable clinical parameters.
2. **LLM Execution:** Submit scenarios to selected language models.
3. **Response Extraction:** Extract relevant information from the generated responses.
4. **Clinical Rule Evaluation:** Compare extracted response content against sourced clinical safety rules.
5. **Risk Mapping:** Organise potential violations, missing expected behaviours and other evaluation findings.
6. **Analysis and Comparison:** Present results through dashboards, risk analysis and model comparison.

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript |
| UI and Visualisation | CSS, Chart.js |
| Backend | Python, FastAPI |
| Database | SQLite, SQLAlchemy, Alembic |
| Data Validation | Pydantic |
| AI Integration | LLM APIs |
| Evaluation | Python-based rule engine |
| Testing | Pytest |
| Version Control | Git, GitHub |


## Database

The backend stores experiment history, scenarios, model responses, evaluations, risk records and execution errors in SQLite. The default database file is `backend/app/data/stressthebot.db`; set `STRESSTHEBOT_DATABASE_URL` before startup to use another database URL.

Alembic migrations run when the backend starts. The initial migration can adopt an existing SQLite database without replacing its data. The `/health` endpoint checks database connectivity and returns HTTP 503 when the database is unavailable. For containers, persist `backend/app/data` in a volume so container recreation keeps experiment history.

The Compose setup uses a named volume for the SQLite database and an Nginx same-origin proxy between the frontend and backend. Set `VITE_API_BASE_URL` only when hosting the frontend separately, and set `STRESSTHEBOT_CORS_ORIGINS` to the frontend origin when requests cross origins.

## Run with Docker Compose

Create `backend/.env` from `backend/.env.example` and add the provider keys you want to use. Then build and start the services:

```bash
docker compose up --build -d
```

Open the frontend at `http://localhost:8080`. The backend starts after its database health check succeeds. View backend startup or migration output with:

```bash
docker compose logs -f backend
```

## Project Structure

```text
StressTheBot/
├── backend/
│   ├── app/
│   │   ├── api/routes/
│   │   ├── data/
│   │   │   ├── clinical_rules/
│   │   │   ├── clinical_sources/
│   │   │   └── stressthebot.db  # created at runtime; ignored by Git
│   │   ├── database/
│   │   │   ├── backup.py
│   │   │   ├── connection.py
│   │   │   ├── models.py
│   │   │   └── repository.py
│   │   ├── evaluation/
│   │   ├── experiment/
│   │   ├── llm/
│   │   ├── response_extractor/
│   │   ├── risk_mapping/
│   │   ├── rules/
│   │   ├── scenario_generator/
│   │   └── main.py
│   ├── migrations/
│   │   ├── versions/0001_initial_schema.py
│   │   └── env.py
│   ├── tests/
│   ├── alembic.ini
│   ├── requirements-db.txt
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── services/
│   ├── test/
│   ├── package.json
└── README.md
```

Container deployment files:

```text
docker-compose.yml
backend/
├── Dockerfile
├── .dockerignore
└── .env.example
frontend/
├── Dockerfile
├── .dockerignore
└── nginx.conf
```

## Getting Started

### Prerequisites

- Python 3.10 or later
- Node.js and npm
- Git

### 1. Clone the repository

```bash
git clone https://github.com/Poorvi-M/StressTheBot.git
cd StressTheBot
```

### 2. Set up the backend

```bash
cd backend

python -m venv venv
```

Activate the virtual environment.

**Windows – Git Bash:**

```bash
source venv/Scripts/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the required API credentials and environment variables in a local `.env` file, following the backend configuration.

The backend applies pending database migrations when it starts. The initial migration creates the current schema and can adopt an existing SQLite database without replacing its data. When you change database models, create and review a migration from the `backend` directory:

```bash
python -m alembic revision --autogenerate -m "describe schema change"
```

Review the generated migration before starting the backend; startup applies reviewed migrations automatically.

### Create and verify a SQLite backup

From the `backend` directory, create a backup of the database configured by `STRESSTHEBOT_DATABASE_URL`:

```bash
python -m app.database.backup
```

By default, the timestamped backup is written under `app/data/backups/`. You can choose a destination file:

```bash
python -m app.database.backup ./backups/manual.sqlite
```

Verify a backup at any time with SQLite's integrity check:

```bash
python -m app.database.backup --verify ./backups/manual.sqlite
```

The backup command uses SQLite's native backup API and verifies the resulting file before reporting success. It refuses to overwrite an existing destination.

### Recover a SQLite database

Restore a verified backup to a **new, separate database file** from the `backend` directory:

```bash
python -m app.database.backup --restore ./backups/manual.sqlite --to ./recovery/restored.sqlite
```

Recovery verifies the backup first, uses SQLite's native backup API to create the restored database, then verifies the restored file. It refuses to overwrite an existing file or use the configured active database as the destination. Keep the application pointed at its active database; inspect and validate the separate restored file before making any operational change to database configuration.

Start the backend:

```bash
python -m uvicorn app.main:app --reload
```

Backend:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### 3. Set up the frontend

Open another terminal:

```bash
cd frontend

npm install
npm run dev
```

Frontend:

```text
http://localhost:5173
```
By combining reproducible synthetic scenarios, source-linked safety constraints, structured evaluation and scenario-level risk analysis, the platform aims to make clinical LLM evaluation more transparent and actionable.

---
