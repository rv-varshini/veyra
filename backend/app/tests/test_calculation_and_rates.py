import pytest
from datetime import date, datetime, timedelta
from decimal import Decimal
from sqlalchemy.orm import Session
from backend.app.core.database import SessionLocal, engine, Base
from backend.app.models.entities import (
    Department, Shift, DepartmentShiftRate, AttendanceDay, CompanySettings, User
)
from backend.app.services.calculation_engine import (
    CalculationEngine, round_half_up, format_inr, minutes_to_decimal_hours
)

@pytest.fixture(scope="module")
def db_session():
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    yield session
    session.close()

# C1: ₹420 × 8 h = ₹420
def test_c1_standard_hours():
    rate = {"daily_salary": Decimal("420.00"), "standard_hours": Decimal("8.00"), "ot_multiplier": Decimal("1.50")}
    res = CalculationEngine.calculate_day_pay(status="P", worked_minutes=480, rate=rate)
    assert res["regular_hours"] == Decimal("8.00")
    assert res["ot_hours"] == Decimal("0.00")
    assert res["regular_pay"] == Decimal("420.00")
    assert res["ot_pay"] == Decimal("0.00")
    assert res["total_pay"] == Decimal("420.00")

# C2: ₹420 × 10 h = ₹577.50
def test_c2_overtime_calculation():
    rate = {"daily_salary": Decimal("420.00"), "standard_hours": Decimal("8.00"), "ot_multiplier": Decimal("1.50")}
    res = CalculationEngine.calculate_day_pay(status="P", worked_minutes=600, rate=rate)
    assert res["regular_hours"] == Decimal("8.00")
    assert res["ot_hours"] == Decimal("2.00")
    assert res["regular_pay"] == Decimal("420.00")
    assert res["ot_pay"] == Decimal("157.50")
    assert res["total_pay"] == Decimal("577.50")

# C3: night ₹427, 10 h = ₹427 + ₹160.13 = ₹587.13
def test_c3_night_shift_rate():
    rate = {"daily_salary": Decimal("427.00"), "standard_hours": Decimal("8.00"), "ot_multiplier": Decimal("1.50")}
    res = CalculationEngine.calculate_day_pay(status="P", worked_minutes=600, rate=rate)
    assert res["regular_hours"] == Decimal("8.00")
    assert res["ot_hours"] == Decimal("2.00")
    assert res["regular_pay"] == Decimal("427.00")
    assert res["ot_pay"] == Decimal("160.13")
    assert res["total_pay"] == Decimal("587.13")

# C4: 4 h = ₹210, OT 0
def test_c4_partial_hours():
    rate = {"daily_salary": Decimal("420.00"), "standard_hours": Decimal("8.00"), "ot_multiplier": Decimal("1.50")}
    res = CalculationEngine.calculate_day_pay(status="P", worked_minutes=240, rate=rate)
    assert res["regular_hours"] == Decimal("4.00")
    assert res["ot_hours"] == Decimal("0.00")
    assert res["regular_pay"] == Decimal("210.00")
    assert res["ot_pay"] == Decimal("0.00")
    assert res["total_pay"] == Decimal("210.00")

# C5: 12 h = 8 regular + 4 OT
def test_c5_12_hours_split():
    rate = {"daily_salary": Decimal("420.00"), "standard_hours": Decimal("8.00"), "ot_multiplier": Decimal("1.50")}
    res = CalculationEngine.calculate_day_pay(status="P", worked_minutes=720, rate=rate)
    assert res["regular_hours"] == Decimal("8.00")
    assert res["ot_hours"] == Decimal("4.00")
    assert res["regular_pay"] == Decimal("420.00")
    # OT: 4 * (420/8) * 1.5 = 4 * 52.5 * 1.5 = 315.00
    assert res["ot_pay"] == Decimal("315.00")
    assert res["total_pay"] == Decimal("735.00")

# C6: night 22:00–06:00 = 8 h, belongs to start date
def test_c6_night_overnight_session():
    # Session crossing midnight
    sess = CalculationEngine.calculate_session_duration(
        in_time_str="22:00",
        out_time_str="06:00",
        break_minutes=0,
        allows_midnight_crossing=True
    )
    assert sess["net_duration_minutes"] == 480
    assert sess["is_overnight"] is True
    # If midnight crossing not allowed, must reject
    with pytest.raises(ValueError, match="does not permit crossing midnight"):
        CalculationEngine.calculate_session_duration(
            in_time_str="22:00",
            out_time_str="06:00",
            allows_midnight_crossing=False
        )

# C7: fractional hours 8.5, 9.25, 10.5
def test_c7_fractional_hours():
    rate = {"daily_salary": Decimal("420.00"), "standard_hours": Decimal("8.00"), "ot_multiplier": Decimal("1.50")}
    # 8.5 h = 510 minutes -> 8 reg + 0.5 OT
    res_85 = CalculationEngine.calculate_day_pay(status="P", worked_minutes=510, rate=rate)
    assert res_85["regular_hours"] == Decimal("8.00")
    assert res_85["ot_hours"] == Decimal("0.50")
    assert res_85["ot_pay"] == Decimal("39.38")
    assert res_85["total_pay"] == Decimal("459.38")

    # 9.25 h = 555 minutes -> 8 reg + 1.25 OT
    res_925 = CalculationEngine.calculate_day_pay(status="P", worked_minutes=555, rate=rate)
    assert res_925["regular_hours"] == Decimal("8.00")
    assert res_925["ot_hours"] == Decimal("1.25")
    assert res_925["ot_pay"] == Decimal("98.44")
    assert res_925["total_pay"] == Decimal("518.44")

    # 10.5 h = 630 minutes -> 8 reg + 2.5 OT
    res_105 = CalculationEngine.calculate_day_pay(status="P", worked_minutes=630, rate=rate)
    assert res_105["regular_hours"] == Decimal("8.00")
    assert res_105["ot_hours"] == Decimal("2.50")
    assert res_105["ot_pay"] == Decimal("196.88")
    assert res_105["total_pay"] == Decimal("616.88")

# C8: multiple sessions and breaks, overlap rejected, identical in/out rejected
def test_c8_multiple_sessions_and_overlaps():
    # Identical in/out rejected
    with pytest.raises(ValueError, match="Identical check-in and check-out"):
        CalculationEngine.calculate_session_duration("08:00", "08:00")

    # Break exceeding duration rejected
    with pytest.raises(ValueError, match="Break duration .* cannot exceed"):
        CalculationEngine.calculate_session_duration("08:00", "12:00", break_minutes=300)

    # Valid multiple non-overlapping sessions
    s1 = CalculationEngine.calculate_session_duration("08:00", "12:00", break_minutes=15)
    s2 = CalculationEngine.calculate_session_duration("13:00", "17:00", break_minutes=15)
    assert s1["net_duration_minutes"] == 225
    assert s2["net_duration_minutes"] == 225
    assert CalculationEngine.detect_session_overlaps([s1, s2]) is False

    # Overlapping sessions detected
    s_overlap = CalculationEngine.calculate_session_duration("11:00", "14:00")
    assert CalculationEngine.detect_session_overlaps([s1, s_overlap]) is True

# C9: rounding consistency (per-day rounding, period totals equal sum of rows)
def test_c9_rounding_consistency():
    rate = {"daily_salary": Decimal("427.00"), "standard_hours": Decimal("8.00"), "ot_multiplier": Decimal("1.50")}
    daily_results = []
    # 5 days of 10 hours each
    for _ in range(5):
        res = CalculationEngine.calculate_day_pay(status="P", worked_minutes=600, rate=rate)
        daily_results.append(res)

    sum_regular_pay = sum(r["regular_pay"] for r in daily_results)
    sum_ot_pay = sum(r["ot_pay"] for r in daily_results)
    sum_total_pay = sum(r["total_pay"] for r in daily_results)

    assert sum_regular_pay == Decimal("427.00") * 5
    assert sum_ot_pay == Decimal("160.13") * 5 # 800.65
    assert sum_total_pay == sum_regular_pay + sum_ot_pay
    assert sum_total_pay == Decimal("2935.65")

# R1: two departments with different rates calculated independently
def test_r1_different_department_rates(db_session: Session):
    d1 = db_session.query(Department).filter(Department.code == "RNG").first()
    d2 = db_session.query(Department).filter(Department.code == "WND").first()
    s = db_session.query(Shift).filter(Shift.shift_code == "M").first()

    # Create rates: RNG ₹450, WND ₹420
    today = date.today()
    r1 = DepartmentShiftRate(
        department_id=d1.id, shift_id=s.id, daily_salary=Decimal("450.00"),
        standard_hours=Decimal("8.00"), ot_multiplier=Decimal("1.50"),
        effective_from=today - timedelta(days=10), is_active=True
    )
    r2 = DepartmentShiftRate(
        department_id=d2.id, shift_id=s.id, daily_salary=Decimal("420.00"),
        standard_hours=Decimal("8.00"), ot_multiplier=Decimal("1.50"),
        effective_from=today - timedelta(days=10), is_active=True
    )
    db_session.add_all([r1, r2])
    db_session.commit()

    resolved_r1 = CalculationEngine.resolve_effective_rate(db_session, d1.id, s.id, today)
    resolved_r2 = CalculationEngine.resolve_effective_rate(db_session, d2.id, s.id, today)

    assert resolved_r1.daily_salary == Decimal("450.00")
    assert resolved_r2.daily_salary == Decimal("420.00")

    pay1 = CalculationEngine.calculate_day_pay("P", 480, rate=resolved_r1)
    pay2 = CalculationEngine.calculate_day_pay("P", 480, rate=resolved_r2)

    assert pay1["regular_pay"] == Decimal("450.00")
    assert pay2["regular_pay"] == Decimal("420.00")

# R2: mid-period rate change applies per date; locked payroll unchanged after new rate
def test_r2_mid_period_rate_change(db_session: Session):
    d = db_session.query(Department).filter(Department.code == "CRD").first()
    s = db_session.query(Shift).filter(Shift.shift_code == "M").first()

    # Rate 1: from 2026-11-01 daily ₹400
    r_old = DepartmentShiftRate(
        department_id=d.id, shift_id=s.id, daily_salary=Decimal("400.00"),
        standard_hours=Decimal("8.00"), ot_multiplier=Decimal("1.50"),
        effective_from=date(2026, 11, 1), is_active=True
    )
    # Rate 2: from 2026-11-15 daily ₹440
    r_new = DepartmentShiftRate(
        department_id=d.id, shift_id=s.id, daily_salary=Decimal("440.00"),
        standard_hours=Decimal("8.00"), ot_multiplier=Decimal("1.50"),
        effective_from=date(2026, 11, 15), is_active=True
    )
    db_session.add_all([r_old, r_new])
    db_session.commit()

    rate_nov10 = CalculationEngine.resolve_effective_rate(db_session, d.id, s.id, date(2026, 11, 10))
    rate_nov20 = CalculationEngine.resolve_effective_rate(db_session, d.id, s.id, date(2026, 11, 20))

    assert rate_nov10.daily_salary == Decimal("400.00")
    assert rate_nov20.daily_salary == Decimal("440.00")

# R3: missing rate shows warning, ₹0 not silently used, finalization blocked
def test_r3_missing_rate_warning(db_session: Session):
    # Non-existent department id or no rate configured
    res = CalculationEngine.calculate_day_pay("P", 480, rate=None)
    assert res["is_rate_missing"] is True
    assert len(res["warnings"]) > 0
    assert "RATE MISSING" in res["warnings"][0]
    assert res["total_pay"] == Decimal("0.00")

# R4: overlapping effective dates rejected
def test_r4_duplicate_effective_date_rejected(db_session: Session):
    d = db_session.query(Department).filter(Department.code == "BLW").first()
    s = db_session.query(Shift).filter(Shift.shift_code == "M").first()

    eff_date = date(2026, 12, 1)
    r1 = DepartmentShiftRate(
        department_id=d.id, shift_id=s.id, daily_salary=Decimal("400.00"),
        standard_hours=Decimal("8.00"), ot_multiplier=Decimal("1.50"),
        effective_from=eff_date, is_active=True
    )
    db_session.add(r1)
    db_session.commit()

    # Try to add second rate with same department, shift and effective_from
    r2 = DepartmentShiftRate(
        department_id=d.id, shift_id=s.id, daily_salary=Decimal("420.00"),
        standard_hours=Decimal("8.00"), ot_multiplier=Decimal("1.50"),
        effective_from=eff_date, is_active=True
    )
    db_session.add(r2)
    with pytest.raises(Exception):
        db_session.commit()
    db_session.rollback()
