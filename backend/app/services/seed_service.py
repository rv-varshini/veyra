from datetime import date, datetime, timedelta
from sqlalchemy.orm import Session
from backend.app.core.security import get_password_hash
from backend.app.models.entities import (
    Organization, Department, Designation, Shift, Employee, ShiftAssignment,
    WorkSession, DailyWorkSummary, AttendanceRecord, LeaveType, LeaveApplication,
    OvertimeRule, OvertimeRecord, LoanAdvance, BonusScheme, BonusRecord,
    PayrollRun, PayrollItem, User, AuditLog
)
from backend.app.services.calculation_engine import (
    WorkingHoursCalculationEngine, SessionCalculationInput
)

def seed_database(db: Session):
    # Check if already seeded
    if db.query(Organization).first():
        return

    # 1. Organization
    org = Organization(
        name="MillCore Spinning Mills Pvt Ltd",
        code="MILL-01",
        address="Plot 42-48, Textile Park, Palladam Road, Coimbatore, Tamil Nadu",
        phone="+91 422 2891000",
        email="operations@millcoretextiles.com"
    )
    db.add(org)
    db.flush()

    # 2. Departments
    dept_names = [
        ("Blow Room", "BLW", "Cotton opening, blending and cleaning machinery"),
        ("Carding", "CRD", "Sliver formation and carding engines"),
        ("Drawing", "DRW", "Doubling and leveling slivers"),
        ("Simplex", "SMP", "Roving frame preparation"),
        ("Ring Frame", "RNG", "Main spinning frames converting roving to yarn"),
        ("Winding", "WND", "Auto-coner yarn winding and packaging"),
        ("Packing", "PCK", "Yarn bundle weighing and container packing"),
        ("Maintenance", "MNT", "Mechanical and electrical plant maintenance"),
        ("Quality Control", "QC", "Yarn count, strength, and evenness testing"),
        ("Administration", "ADM", "Mill management, HR and accounting")
    ]
    dept_map = {}
    for name, code, desc in dept_names:
        d = Department(organization_id=org.id, name=name, code=code, description=desc)
        db.add(d)
        db.flush()
        dept_map[code] = d

    # 3. Designations
    desigs = [
        ("Ring Frame Operator", "RFO", dept_map["RNG"].id, "OPERATOR"),
        ("Doffer", "DOF", dept_map["RNG"].id, "OPERATOR"),
        ("Sider", "SDR", dept_map["RNG"].id, "OPERATOR"),
        ("Carding Operator", "CRD_OP", dept_map["CRD"].id, "OPERATOR"),
        ("Blow Room Operator", "BLW_OP", dept_map["BLW"].id, "OPERATOR"),
        ("Drawing Tender", "DRW_TND", dept_map["DRW"].id, "OPERATOR"),
        ("Simplex Operator", "SMP_OP", dept_map["SMP"].id, "OPERATOR"),
        ("Auto Coner Operator", "WND_OP", dept_map["WND"].id, "OPERATOR"),
        ("Packing Helper", "PCK_HLP", dept_map["PCK"].id, "HELPER"),
        ("Maintenance Technician", "MNT_TECH", dept_map["MNT"].id, "TECHNICIAN"),
        ("Quality Inspector", "QC_INSP", dept_map["QC"].id, "INSPECTOR"),
        ("Shift Supervisor", "SHF_SUP", dept_map["RNG"].id, "SUPERVISOR"),
        ("Timekeeper", "TM_KP", dept_map["ADM"].id, "STAFF"),
        ("HR Manager", "HR_MGR", dept_map["ADM"].id, "OFFICER")
    ]
    desig_map = {}
    for title, code, dept_id, grade in desigs:
        dg = Designation(title=title, code=code, department_id=dept_id, grade=grade)
        db.add(dg)
        db.flush()
        desig_map[code] = dg

    # 4. Shifts (Spinning Mill 2-Shift System: Morning 8am-8pm, Night 8pm-8am, + 24-Hour Option)
    shifts = [
        Shift(name="Morning Shift (08:00 - 20:00)", shift_code="M", start_time="08:00", end_time="20:00", duration_hours=12.0, is_overnight=False, color_code="#3B82F6"),
        Shift(name="Night Shift (20:00 - 08:00)", shift_code="N", start_time="20:00", end_time="08:00", duration_hours=12.0, is_overnight=True, color_code="#8B5CF6"),
        Shift(name="24-Hour Continuous Shift", shift_code="24H", start_time="08:00", end_time="08:00", duration_hours=24.0, is_overnight=True, color_code="#10B981"),
        # Compatibility / Legacy shifts
        Shift(name="A Shift (Legacy Morning)", shift_code="A", start_time="08:00", end_time="20:00", duration_hours=12.0, is_overnight=False, color_code="#94A3B8", is_active=False),
        Shift(name="B Shift (Legacy Evening)", shift_code="B", start_time="14:00", end_time="22:00", duration_hours=8.0, is_overnight=False, color_code="#94A3B8", is_active=False),
        Shift(name="C Shift (Legacy Night)", shift_code="C", start_time="20:00", end_time="08:00", duration_hours=12.0, is_overnight=True, color_code="#94A3B8", is_active=False),
        Shift(name="General Shift (Legacy)", shift_code="G", start_time="09:00", end_time="17:30", break_duration_minutes=30, duration_hours=8.0, is_overnight=False, color_code="#94A3B8", is_active=False)
    ]
    shift_map = {}
    for s in shifts:
        db.add(s)
        db.flush()
        shift_map[s.shift_code] = s

    # 5. Default Users
    users = [
        User(username="admin", email="admin@millcore.com", hashed_password=get_password_hash("admin123"), full_name="Admin Director", role="ADMINISTRATOR"),
        User(username="hr_manager", email="hr@millcore.com", hashed_password=get_password_hash("admin123"), full_name="S. Ramasamy", role="HR_MANAGER"),
        User(username="supervisor", email="supervisor@millcore.com", hashed_password=get_password_hash("admin123"), full_name="K. Velusamy", role="SUPERVISOR"),
        User(username="timekeeper", email="timekeeper@millcore.com", hashed_password=get_password_hash("admin123"), full_name="M. Selvaraj", role="TIMEKEEPER")
    ]
    for u in users:
        db.add(u)
    db.flush()

    # 6. Leave Types (Strict No-Paid-Leave Policy: All Leaves are Unpaid / Loss of Pay - LWP)
    ltypes = [
        LeaveType(name="Leave Without Pay (LWP)", code="LWP", days_allowed_per_year=0, is_paid=False),
        LeaveType(name="Medical Emergency (Unpaid)", code="MED", days_allowed_per_year=0, is_paid=False),
        LeaveType(name="Authorized Absence (Unpaid)", code="ABS", days_allowed_per_year=0, is_paid=False),
        LeaveType(name="Mill Stoppage / Maintenance Off", code="STP", days_allowed_per_year=0, is_paid=False),
        # Legacy aliases (marked unpaid)
        LeaveType(name="Casual Absence (Unpaid)", code="CL", days_allowed_per_year=0, is_paid=False),
        LeaveType(name="Sick Absence (Unpaid)", code="SL", days_allowed_per_year=0, is_paid=False),
        LeaveType(name="Earned Leave (Unpaid)", code="EL", days_allowed_per_year=0, is_paid=False),
        LeaveType(name="Compensatory Off (Unpaid)", code="CO", days_allowed_per_year=0, is_paid=False)
    ]
    for lt in ltypes:
        db.add(lt)
    db.flush()

    # 7. Overtime Rule & Bonus Scheme (12-Hour Threshold)
    ot_rule = OvertimeRule(name="Spinning Mill 12-Hour OT Policy", daily_threshold_hours=12.0, rate_multiplier=1.5)
    db.add(ot_rule)

    bonus_att = BonusScheme(name="Monthly Full Attendance Bonus", bonus_type="ATTENDANCE", flat_amount=1500.0, min_attendance_days=25)
    bonus_prod = BonusScheme(name="Spinning Production Incentive", bonus_type="PRODUCTION", flat_amount=1000.0, min_attendance_days=22)
    db.add(bonus_att)
    db.add(bonus_prod)
    db.flush()

    # 8. Employees (Realistic Spinning Mill Operators)
    sample_employees = [
        ("SPN0001", "Murugan", "K", "MALE", "RNG", "RFO", "M", 750.0, "9842100001"),
        ("SPN0002", "Palanisamy", "R", "MALE", "CRD", "CRD_OP", "M", 720.0, "9842100002"),
        ("SPN0003", "Dharmaraj", "A", "MALE", "BLW", "BLW_OP", "N", 740.0, "9842100003"),
        ("SPN0004", "Selvaraj", "M", "MALE", "WND", "WND_OP", "N", 710.0, "9842100004"),
        ("SPN0005", "Senthil Kumar", "P", "MALE", "MNT", "MNT_TECH", "M", 850.0, "9842100005"),
        ("SPN0006", "Manickam", "S", "MALE", "RNG", "DOF", "N", 680.0, "9842100006"),
        ("SPN0007", "Velusamy", "K", "MALE", "RNG", "SHF_SUP", "M", 950.0, "9842100007"),
        ("SPN0008", "Kannan", "R", "MALE", "RNG", "RFO", "N", 750.0, "9842100008"),
        ("SPN0101", "Murugan", "K", "MALE", "RNG", "RFO", "M", 750.0, "9842100101"),
        ("SPN0102", "Palanisamy", "R", "MALE", "CRD", "CRD_OP", "M", 720.0, "9842100102"),
        ("SPN0107", "Dharmaraj", "A", "MALE", "BLW", "BLW_OP", "N", 740.0, "9842100107"),
        ("SPN0108", "Kannan", "R", "MALE", "RNG", "RFO", "N", 750.0, "9842100108"),
    ]
    emp_map = {}
    today = date.today()
    for code, fn, ln, gender, dept_code, desig_code, shift_code, wage, mob in sample_employees:
        emp = Employee(
            employee_id=code,
            first_name=fn,
            last_name=ln,
            gender=gender,
            department_id=dept_map[dept_code].id,
            designation_id=desig_map[desig_code].id,
            default_shift_id=shift_map[shift_code].id,
            basic_salary_or_daily_wage=wage,
            wage_type="DAILY",
            mobile_number=mob,
            bank_account_number=f"501004{code[3:]}89",
            bank_ifsc="HDFC0001234",
            employment_status="ACTIVE",
            date_of_joining=today - timedelta(days=180)
        )
        db.add(emp)
        db.flush()
        emp_map[code] = emp

        # Add shift assignment
        assign = ShiftAssignment(
            employee_id=emp.id,
            shift_id=shift_map[shift_code].id,
            start_date=today - timedelta(days=60)
        )
        db.add(assign)

        # Seed attendance record for today
        s_obj = shift_map[shift_code]
        att = AttendanceRecord(
            employee_id=emp.id,
            date=today,
            status="PRESENT",
            check_in_time=s_obj.start_time,
            check_out_time=s_obj.end_time,
            total_hours=12.0,
            regular_hours=12.0,
            extra_hours=0.0,
            ot_hours=0.0,
            shift_code=shift_code,
            remarks=f"{s_obj.name} - Present"
        )
        db.add(att)

        # Seed daily work summary for today
        summary = DailyWorkSummary(
            employee_id=emp.id,
            work_date=today,
            assigned_shift_code=shift_code,
            scheduled_hours=12.0,
            regular_hours=12.0,
            extra_shift_hours=0.0,
            eligible_ot_hours=0.0,
            total_recorded_hours=12.0,
            break_hours=0.0,
            net_payable_hours=12.0,
            late_minutes=0,
            early_exit_minutes=0,
            is_overnight=s_obj.is_overnight,
            attendance_status="PRESENT",
            approval_status="APPROVED"
        )
        db.add(summary)

        # Seed regular work session
        ws = WorkSession(
            employee_id=emp.id,
            work_date=today,
            session_type="REGULAR_SHIFT",
            assigned_shift_id=s_obj.id,
            start_time=s_obj.start_time,
            end_time=s_obj.end_time,
            break_duration_minutes=0,
            duration_hours=12.0,
            is_overnight=s_obj.is_overnight,
            approval_status="APPROVED",
            remarks=f"Standard {s_obj.name}"
        )
        db.add(ws)

    # 9. Initial Audit Log
    db.add(AuditLog(
        username="admin",
        action="SYSTEM_INIT_SEED",
        target_entity="DATABASE",
        details="Initialized spinning mill 2-shift operations (Morning 8am-8pm, Night 8pm-8am, 24h option, strict no-paid-leave policy)"
    ))

    db.commit()

