import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

# Load backend configuration before importing modules that create the database
# engine or initialize LLM clients. Process environment variables take
# precedence over values in the local .env file.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from app.api.routes.rules import router as rules_router
from app.api.routes.experiments import router as experiments_router
from app.api.routes.analytics import router as analytics_router
from app.database.connection import engine, init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="StressTheBot API",
    description="Clinical AI Safety Stress-Testing Platform",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "STRESSTHEBOT_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(rules_router)
app.include_router(experiments_router)
app.include_router(analytics_router)


@app.get("/")
def home():

    return {
        "message": "StressTheBot API is running",
        "status": "active"
    }


@app.get("/health")
def health():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database connection is unavailable.") from exc

    configured_providers = [
        provider
        for provider, key_name in (
            ("groq", "GROQ_API_KEY"),
            ("openai", "OPENAI_API_KEY"),
        )
        if os.getenv(key_name, "").strip()
    ]
    return {
        "status": "healthy",
        "database": "connected",
        "configured_providers": configured_providers,
    }
