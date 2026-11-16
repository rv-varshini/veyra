# MillCore HRMS
## Enterprise Spinning Mill Workforce, Shift, Attendance & Payroll Management System

**MillCore HRMS** is a purpose-built, production-oriented Human Resource and Workforce Management System engineered specifically for spinning mills. It directly replaces fragmented spreadsheet workflows with a centralized, auditable application while providing bidirectional Excel import/export compatibility.

---

## 🏭 Core Spinning Mill Operational Architecture

Unlike generic corporate HR platforms, MillCore HRMS is designed around spinning mill dynamics:
1. **Multi-Session Daily Work Tracking**: Supports multiple production sessions per worker per day (e.g. Session 1: 06:00-14:00 Regular Shift + Session 2: 16:00-20:00 Extra Spindle Run).
2. **Dedicated Working Hours Calculation Engine**: Automatically computes raw duration, break hours, net payable hours, scheduled vs actual hours, late arrival grace tolerances, and overnight shifts crossing midnight (e.g. C Shift: 22:00 to 06:00 next day).
3. **Strict Separation of Extra Shifts vs Overtime**: Extra production shifts and statutory overtime hours are segregated into separate classifications with configurable approval policies and rate multipliers (default 1.5x).
4. **Staged Excel Import & Validation Engine**: Upload XLSX / CSV spreadsheets into a staging pipeline (`Upload` &rarr; `Parse & Map` &rarr; `Validate IDs & Times` &rarr; `Preview Valid vs Error Rows` &rarr; `Atomic Commit`).
5. **Auditable Payroll Engine**: Automatically aggregates approved days worked, regular hours, extra shift wages, eligible overtime, attendance bonuses, and advances into monthly payroll runs with ReportLab PDF payslip generation.

---

## 💻 Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Router 7.
- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.0 (configured for SQLite or PostgreSQL), Pydantic v2.
- **Calculations & Analytics**: Working Hours Engine, Pandas, OpenPyXL, ReportLab.
- **Authentication & Security**: PBKDF2-SHA256 password hashing, JWT tokens, Role-Based Access Control (RBAC).
- **Testing**: PyTest with automated test coverage.
- **Deployment**: Docker Compose (FastAPI backend + PostgreSQL 16 + React Nginx).

---

## 📂 Repository Structure

```
millcore-hrms/
├── backend/
│   ├── app/
│   │   ├── api/             # FastAPI routers (auth, dashboard, employees, shifts, work, attendance, payroll, excel, etc.)
│   │   ├── core/            # Config, database engine, PBKDF2 security
│   │   ├── models/          # Normalized SQLAlchemy entities
│   │   ├── schemas/         # Pydantic v2 request/response models
│   │   ├── services/        # WorkingHoursCalculationEngine, ExcelService, PayrollService, ReportService, SeedService
│   │   ├── tests/           # Calculation engine, integration & Excel validator tests
│   │   └── main.py          # Application entrypoint & static frontend serving
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/      # Sidebar (Dark Navy), Header, Stat cards
│   │   ├── layouts/         # Main enterprise layout
│   │   ├── features/        # 13 dedicated modular pages:
│   │   │   ├── dashboard/   # Live KPIs, shift turnout, department headcounts
│   │   │   ├── employees/   # Worker master register, registration & edit modals
│   │   │   ├── work-management/ # Daily Work Register with multi-session entry
│   │   │   ├── attendance/  # Daily attendance & manual override register
│   │   │   ├── shifts/      # A/B/C/General shifts, overnight support, rostering
│   │   │   ├── leave/       # Leave applications & approval workflows
│   │   │   ├── overtime/    # Overtime vs extra shifts & multiplier rules
│   │   │   ├── payroll/     # Monthly payroll generation & PDF payslips
│   │   │   ├── bonus/       # Attendance & production incentive schemes
│   │   │   ├── advances/    # Loan issuance, repayment schedules & balance tracking
│   │   │   ├── excel-import/# Staged Excel/CSV upload, preview & commit
│   │   │   ├── reports/     # Headcount, turnout %, and work-hours analytics
│   │   │   └── settings/    # Mill policy parameters & audit logs
│   │   ├── services/        # Typed API client
│   │   └── types/           # TypeScript interfaces
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── Dockerfile
│   └── nginx.conf
├── storage/
│   └── sample_data/         # Pre-built realistic Excel workbooks
│       ├── MillCore_Sample_Work_Register.xlsx
│       └── MillCore_Sample_Import_With_Errors.xlsx
├── docker-compose.yml       # Production multi-container composition
└── README.md
```

---

## 🚀 Quickstart & Setup

### 1. Run via Python & Node.js

#### Backend Setup
```bash
# From workspace root
cd backend
python -m venv venv

# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# Linux/macOS:
# source venv/bin/activate

pip install -r requirements.txt

# Start backend server (auto-seeds master data & serves on port 8000)
$env:PYTHONPATH="."
uvicorn backend.app.main:app --reload --port 8000
```
Interactive Swagger API documentation is available at: `http://localhost:8000/docs`

#### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open your browser at: `http://localhost:3000`

---

### 2. Run via Docker Compose

```bash
docker-compose up --build -d
```
- Frontend UI: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- PostgreSQL 16: `localhost:5432`

---

## 🧪 Automated Test Suite

Run the full PyTest suite covering calculation engine rules, overnight shifts, break deductions, multiple sessions, database transactions, Excel staging validation, and payroll PDF generation:

```bash
$env:PYTHONPATH="."
backend\venv\Scripts\pytest.exe backend/app/tests/ -v
```

All 14 unit and integration tests execute in < 3 seconds.

---

## 📑 Default Credentials & Initial Seeds
The database automatically seeds on startup with:
- **Default Admin Account**: `admin` / `admin123`
- **10 Mill Departments**: Blow Room, Carding, Drawing, Simplex, Ring Frame, Winding, Packing, Maintenance, Quality Control, Administration.
- **Configured Shifts**:
  - `A Shift`: 06:00 – 14:00 (8h, Morning)
  - `B Shift`: 14:00 – 22:00 (8h, Evening)
  - `C Shift`: 22:00 – 06:00 (8h, Night / Overnight crossing midnight)
  - `General Shift`: 09:00 – 17:30 (8h + 30m break)
- **14 Pre-Seeded Realistic Spinning Mill Operators** with bank accounts, wage rates, and historical work sessions.

