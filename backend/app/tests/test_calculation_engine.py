import pytest
from backend.app.services.calculation_engine import (
    WorkingHoursCalculationEngine, SessionCalculationInput
)

def test_single_regular_session():
    # 06:00 to 14:00 with 0 break = 8.0 hours
    raw, brk, net, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        "06:00", "14:00", break_minutes=0
    )
    assert raw == 8.0
    assert brk == 0.0
    assert net == 8.0
    assert overnight is False

def test_session_with_break():
    # 06:00 to 14:00 with 30m break = 7.5 hours net
    raw, brk, net, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        "06:00", "14:00", break_minutes=30
    )
    assert raw == 8.0
    assert brk == 0.5
    assert net == 7.5
    assert overnight is False

def test_overnight_shift():
    # C Shift: 22:00 to 06:00 next morning (crosses midnight)
    raw, brk, net, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        "22:00", "06:00", break_minutes=0
    )
    assert raw == 8.0
    assert net == 8.0
    assert overnight is True

def test_multiple_sessions_same_day():
    """
    As specified in Section 6:
    Employee works Session 1 (Regular): 06:00 to 14:00 (8h)
    Employee works Session 2 (Extra Shift): 16:00 to 20:00 (4h)
    Daily Calculation:
      Regular hours: 8
      Extra shift hours: 4
      Total recorded work: 12 hours
    """
    sessions = [
        SessionCalculationInput(
            session_type="REGULAR_SHIFT",
            start_time="06:00",
            end_time="14:00",
            break_duration_minutes=0
        ),
        SessionCalculationInput(
            session_type="EXTRA_SHIFT",
            start_time="16:00",
            end_time="20:00",
            break_duration_minutes=0
        )
    ]
    summary = WorkingHoursCalculationEngine.calculate_daily_work(
        sessions=sessions,
        assigned_shift_code="A",
        scheduled_hours=8.0,
        shift_start="06:00",
        shift_end="14:00"
    )

    assert summary.regular_hours == 8.0
    assert summary.extra_shift_hours == 4.0
    assert summary.total_recorded_hours == 12.0
    assert summary.attendance_status == "PRESENT"
    assert summary.has_overlapping_sessions is False

def test_overlapping_sessions_detection():
    sessions = [
        SessionCalculationInput(
            session_type="REGULAR_SHIFT",
            start_time="06:00",
            end_time="14:00"
        ),
        SessionCalculationInput(
            session_type="EXTRA_SHIFT",
            start_time="12:00", # Overlaps with 06:00-14:00!
            end_time="16:00"
        )
    ]
    summary = WorkingHoursCalculationEngine.calculate_daily_work(sessions)
    assert summary.has_overlapping_sessions is True
    assert len(summary.validation_errors) > 0

def test_late_arrival():
    # Scheduled 08:00, worker arrived at 08:30 (exceeds 15 min grace on 12h shift)
    sessions = [
        SessionCalculationInput(
            session_type="REGULAR_SHIFT",
            start_time="08:30",
            end_time="20:00"
        )
    ]
    summary = WorkingHoursCalculationEngine.calculate_daily_work(
        sessions=sessions,
        shift_start="08:00",
        shift_end="20:00",
        scheduled_hours=12.0,
        grace_period_minutes=15
    )
    assert summary.late_minutes == 30
    assert summary.attendance_status == "LATE"

def test_mill_12h_morning_shift():
    # Morning Shift: 08:00 to 20:00 = 12.0 hours
    raw, brk, net, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        "08:00", "20:00", break_minutes=0
    )
    assert raw == 12.0
    assert brk == 0.0
    assert net == 12.0
    assert overnight is False

def test_mill_12h_night_shift():
    # Night Shift: 20:00 to 08:00 (crosses midnight) = 12.0 hours
    raw, brk, net, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        "20:00", "08:00", break_minutes=0
    )
    assert raw == 12.0
    assert net == 12.0
    assert overnight is True

def test_mill_24h_continuous_shift():
    # 24-Hour Continuous Shift: 08:00 to 08:00 next day = 24.0 hours
    raw, brk, net, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        "08:00", "08:00", break_minutes=0, is_24_hour=True
    )
    assert raw == 24.0
    assert net == 24.0
    assert overnight is True

