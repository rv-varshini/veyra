import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from backend.app.core.config import settings
from backend.app.core.database import engine, SessionLocal, Base
from backend.app.services.seed_service import seed_database

# Routers
from backend.app.api.routes_auth import router as auth_router
from backend.app.api.routes_dashboard import router as dashboard_router
from backend.app.api.routes_employees import router as employees_router
from backend.app.api.routes_shifts import router as shifts_router
from backend.app.api.routes_work import router as work_router
from backend.app.api.routes_attendance import router as attendance_router
from backend.app.api.routes_leave import router as leave_router
from backend.app.api.routes_payroll import router as payroll_router
from backend.app.api.routes_advances import router as advances_router
from backend.app.api.routes_bonus import router as bonus_router
from backend.app.api.routes_excel import router as excel_router
from backend.app.api.routes_reports import router as reports_router
from backend.app.api.routes_rates import router as rates_router
from backend.app.api.routes_hours_sheet import router as hours_sheet_router
from backend.app.api.routes_roster import router as roster_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database tables exist
    Base.metadata.create_all(bind=engine)
    # Seed default mill data if empty
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="MillCore Spinning Mill HR, Workforce, Shift, Attendance, and Payroll Management System",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount all API routers under /api/v1
api_v1 = settings.API_V1_STR
app.include_router(auth_router, prefix=api_v1)
app.include_router(dashboard_router, prefix=api_v1)
app.include_router(employees_router, prefix=api_v1)
app.include_router(shifts_router, prefix=api_v1)
app.include_router(work_router, prefix=api_v1)
app.include_router(attendance_router, prefix=api_v1)
app.include_router(leave_router, prefix=api_v1)
app.include_router(payroll_router, prefix=api_v1)
app.include_router(advances_router, prefix=api_v1)
app.include_router(bonus_router, prefix=api_v1)
app.include_router(excel_router, prefix=api_v1)
app.include_router(reports_router, prefix=api_v1)
app.include_router(rates_router, prefix=api_v1)
app.include_router(hours_sheet_router, prefix=api_v1)
app.include_router(roster_router, prefix=api_v1)

@app.get("/health")
@app.get("/api/v1/health")
def health():
    return {"status": "healthy"}

# Serve frontend build if dist folder exists
frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend/dist"))
if os.path.exists(frontend_dist):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dist, "assets")), name="assets")

    @app.get("/")
    def serve_frontend_root():
        return FileResponse(os.path.join(frontend_dist, "index.html"))

    @app.get("/{full_path:path}")
    def serve_frontend_spa(full_path: str):
        # Don't intercept API routes or documentation
        if full_path.startswith("api/") or full_path.startswith("docs") or full_path.startswith("openapi.json"):
            return {"detail": "Not Found"}
        file_path = os.path.join(frontend_dist, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(frontend_dist, "index.html"))
else:
    @app.get("/")
    def root():
        return {
            "system": settings.PROJECT_NAME,
            "status": "online",
            "docs_url": "/docs",
            "api_v1": api_v1
        }

