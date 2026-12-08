import re
from datetime import date, datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Dict, Any, Optional, Tuple, Union
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_
from pydantic import BaseModel
from backend.app.models.entities import DepartmentShiftRate, AttendanceDay, CompanySettings

ZERO_2DP = Decimal("0.00")
ZERO_4DP = Decimal("0.0000")

# Backward-compatibility schemas for legacy callers
class SessionCalculationInput(BaseModel):
    session_id: Optional[int] = None
    session_type: str = "REGULAR_SHIFT"
    start_time: str
    end_time: str
    break_duration_minutes: int = 0
    assigned_shift_start: Optional[str] = "08:00"
    assigned_shift_end: Optional[str] = "16:00"
    is_overnight: Optional[bool] = None
    is_24_hour: Optional[bool] = None

class SessionCalculationResult(BaseModel):
    session_id: Optional[int] = None
    session_type: str
    duration_hours: float
    break_hours: float
    net_hours: float
    is_overnight: bool
    is_24_hour: bool = False
    is_valid: bool = True
    error_message: Optional[str] = None

class DailySummaryCalculationResult(BaseModel):
    scheduled_hours: float = 8.0
    regular_hours: float = 0.0
    extra_shift_hours: float = 0.0
    eligible_ot_hours: float = 0.0
    total_recorded_hours: float = 0.0
    total_break_hours: float = 0.0
    net_payable_hours: float = 0.0
    late_minutes: int = 0
    early_exit_minutes: int = 0
    attendance_status: str = "PRESENT"
    has_overlapping_sessions: bool = False
    validation_errors: List[str] = []

def round_half_up(value: Union[Decimal, float, int], places: int = 2) -> Decimal:
    """Exact financial rounding using ROUND_HALF_UP."""
    if value is None:
        return ZERO_2DP
    d = Decimal(str(value))
    exp = Decimal("10") ** -places
    return d.quantize(exp, rounding=ROUND_HALF_UP)

def format_inr(val: Union[Decimal, float, int, None]) -> str:
    """Format money into Indian grouping (e.g. ₹1,23,456.00)."""
    if val is None:
        return "₹0.00"
    dec = Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    is_neg = dec < 0
    dec = abs(dec)
    parts = f"{dec:.2f}".split(".")
    int_part, frac_part = parts[0], parts[1]
    if len(int_part) <= 3:
        formatted_int = int_part
    else:
        last3 = int_part[-3:]
        remaining = int_part[:-3]
        groups = []
        while len(remaining) > 2:
            groups.insert(0, remaining[-2:])
            remaining = remaining[:-2]
        if remaining:
            groups.insert(0, remaining)
        formatted_int = ",".join(groups) + "," + last3
    prefix = "-₹" if is_neg else "₹"
    return f"{prefix}{formatted_int}.{frac_part}"

def minutes_to_decimal_hours(minutes: int) -> Decimal:
    """Convert integer minutes to 2 decimal places hours (e.g. 510 min -> 8.50 h)."""
    if not minutes:
        return ZERO_2DP
    return round_half_up(Decimal(minutes) / Decimal(60), 2)

class CalculationEngine:
    """
    Authoritative single calculation engine for HRMS.
    Used by:
    - Daily attendance entry
    - Period attendance grid
    - Overtime page
    - Employee profile
    - Wage register / Payroll periods
    - Excel and PDF exports
    """

    @classmethod
    def parse_time(cls, time_str: str) -> time:
        h, m = cls.parse_flexible_time(time_str)
        return time(h % 24, m)

    @classmethod
    def parse_flexible_time(cls, time_str: str) -> Tuple[int, int]:
        """
        Parse flexible time input strings:
        - "08:00", "20:00", "8:30"
        - "8am", "8pm", "8:30am", "8:30 PM"
        - "0800", "2000"
        Returns (hour, minute) in 24-hour format.
        """
        clean = time_str.strip().lower()
        if not clean:
            raise ValueError("Time string cannot be empty")

        # Handle 12-hour AM/PM
        is_pm = "pm" in clean
        is_am = "am" in clean
        clean = clean.replace("am", "").replace("pm", "").strip()

        if ":" in clean:
            parts = clean.split(":")
            h = int(parts[0])
            m = int(parts[1]) if len(parts) > 1 else 0
        elif len(clean) in (3, 4) and clean.isdigit():
            # e.g. "800" -> 8:00, "2000" -> 20:00
            if len(clean) == 3:
                h = int(clean[0])
                m = int(clean[1:])
            else:
                h = int(clean[:2])
                m = int(clean[2:])
        elif clean.isdigit():
            h = int(clean)
            m = 0
        else:
            raise ValueError(f"Unrecognized time format: '{time_str}'")

        if is_pm and h < 12:
            h += 12
        elif is_am and h == 12:
            h = 0

        if not (0 <= h <= 23 and 0 <= m <= 59):
            raise ValueError(f"Time out of 24-hour range: {h:02d}:{m:02d}")

        return h, m

    @classmethod
    def format_time_str(cls, h: int, m: int) -> str:
        return f"{h:02d}:{m:02d}"

    @classmethod
    def calculate_session_duration(
        cls,
        in_time_str: str,
        out_time_str: str,
        break_minutes: int = 0,
        allows_midnight_crossing: bool = False
    ) -> Dict[str, Any]:
        """
        Calculate duration in minutes for an in/out session.
        Validates:
        - Identical in and out times rejected.
        - out <= in means next day ONLY when allows_midnight_crossing is True.
        - Break cannot exceed raw duration.
        - Warn above 16 h (960 min), reject above 24 h (1440 min).
        """
        in_h, in_m = cls.parse_flexible_time(in_time_str)
        out_h, out_m = cls.parse_flexible_time(out_time_str)

        in_total_min = in_h * 60 + in_m
        out_total_min = out_h * 60 + out_m

        if in_total_min == out_total_min:
            raise ValueError("Identical check-in and check-out times are rejected. Enter a direct duration or correct the punch times.")

        is_overnight = False
        if out_total_min < in_total_min:
            if not allows_midnight_crossing:
                raise ValueError("Check-out is earlier than check-in, but this shift does not permit crossing midnight.")
            is_overnight = True
            raw_duration_minutes = (1440 - in_total_min) + out_total_min
        else:
            raw_duration_minutes = out_total_min - in_total_min

        if break_minutes < 0:
            raise ValueError("Break minutes cannot be negative.")
        if break_minutes > raw_duration_minutes:
            raise ValueError(f"Break duration ({break_minutes} min) cannot exceed session duration ({raw_duration_minutes} min).")

        if raw_duration_minutes > 1440:
            raise ValueError(f"Session duration exceeds 24 hours ({raw_duration_minutes} min).")

        net_duration_minutes = max(0, raw_duration_minutes - break_minutes)
        warning = None
        if net_duration_minutes > 960: # 16 hours
            warning = f"High session duration warning: {minutes_to_decimal_hours(net_duration_minutes)} hours worked."

        return {
            "in_at": cls.format_time_str(in_h, in_m),
            "out_at": cls.format_time_str(out_h, out_m),
            "raw_duration_minutes": raw_duration_minutes,
            "break_minutes": break_minutes,
            "net_duration_minutes": net_duration_minutes,
            "is_overnight": is_overnight,
            "warning": warning
        }

    @classmethod
    def detect_session_overlaps(cls, sessions: List[Dict[str, Any]]) -> bool:
        """
        Check if chronological session intervals overlap.
        Each session dict should have 'in_at' and 'out_at'.
        """
        if len(sessions) <= 1:
            return False

        intervals = []
        for s in sessions:
            in_h, in_m = cls.parse_flexible_time(s["in_at"])
            out_h, out_m = cls.parse_flexible_time(s["out_at"])
            start_m = in_h * 60 + in_m
            end_m = out_h * 60 + out_m
            if end_m <= start_m:
                end_m += 1440
            intervals.append((start_m, end_m))

        intervals.sort(key=lambda x: x[0])
        for i in range(len(intervals) - 1):
            if intervals[i][1] > intervals[i + 1][0]:
                return True
        return False

    @classmethod
    def resolve_effective_rate(
        cls,
        db: Session,
        department_id: Optional[int],
        shift_id: Optional[int],
        work_date: date
    ) -> Optional[DepartmentShiftRate]:
        """
        Resolve the rate configuration effective on work_date for the department and shift.
        Returns the rate with the latest effective_from <= work_date, or None if missing.
        """
        if not department_id or not shift_id:
            return None

        rate = db.query(DepartmentShiftRate).filter(
            DepartmentShiftRate.department_id == department_id,
            DepartmentShiftRate.shift_id == shift_id,
            DepartmentShiftRate.effective_from <= work_date,
            DepartmentShiftRate.is_active == True
        ).order_by(DepartmentShiftRate.effective_from.desc()).first()

        return rate

    @classmethod
    def calculate_day_pay(
        cls,
        status: str,
        worked_minutes: int = 0,
        break_minutes: int = 0,
        rate: Optional[Any] = None, # DepartmentShiftRate or dict with daily_salary, standard_hours, ot_multiplier
        policy_settings: Optional[Dict[str, str]] = None
    ) -> Dict[str, Any]:
        """
        Calculates regular hours, OT hours, regular pay, OT pay, and total pay for a single attendance day.
        Follows Section 1.2 & 1.3 authoritative business rules:
        - standard_hours, ot_multiplier, daily_salary from rate configuration.
        - hourly_rate = daily_salary / standard_hours (kept at full precision).
        - regular_minutes = min(worked, standard_hours * 60).
        - ot_minutes = max(0, worked - standard_hours * 60).
        - regular_pay = round2(regular_hours * hourly_rate).
        - ot_pay = round2(ot_hours * hourly_rate * ot_multiplier).
        - day_total = regular_pay + ot_pay.
        - Statuses:
          - Present (P) and Half Day (HD) paid by hours worked. 0 hours is a validation error.
          - Absent (A) is unpaid and must have 0 hours.
          - Weekly Off (WO), Holiday (H), Leave (L) paid standard_hours regular pay if policy == PAID, else unpaid 0h. Hours entered on WO/H/L are validation errors.
        """
        status_norm = status.strip().upper() if status else "NM"
        if status_norm in ("P", "PRESENT"):
            status_code = "P"
        elif status_norm in ("A", "ABSENT"):
            status_code = "A"
        elif status_norm in ("HD", "HALF_DAY", "HALF DAY"):
            status_code = "HD"
        elif status_norm in ("WO", "WEEKLY_OFF", "WEEKLY OFF"):
            status_code = "WO"
        elif status_norm in ("H", "HOLIDAY"):
            status_code = "H"
        elif status_norm in ("L", "LEAVE"):
            status_code = "L"
        else:
            status_code = "NM"

        policies = policy_settings or {
            "payroll_policy_weekly_off": "UNPAID",
            "payroll_policy_holiday": "UNPAID",
            "payroll_policy_leave": "UNPAID"
        }

        # Resolve rate properties
        rate_id = None
        daily_salary = Decimal("0.00")
        standard_hours = Decimal("8.00")
        ot_multiplier = Decimal("1.50")
        is_rate_missing = False

        if rate is not None:
            if hasattr(rate, "id"):
                rate_id = rate.id
                daily_salary = Decimal(str(rate.daily_salary))
                standard_hours = Decimal(str(rate.standard_hours))
                ot_multiplier = Decimal(str(rate.ot_multiplier))
            elif isinstance(rate, dict):
                rate_id = rate.get("id")
                daily_salary = Decimal(str(rate.get("daily_salary", "0.00")))
                standard_hours = Decimal(str(rate.get("standard_hours", "8.00")))
                ot_multiplier = Decimal(str(rate.get("ot_multiplier", "1.50")))
        else:
            is_rate_missing = True

        if standard_hours <= Decimal("0"):
            standard_hours = Decimal("8.00")

        standard_minutes = int(standard_hours * 60)
        hourly_rate = (daily_salary / standard_hours) if (not is_rate_missing and standard_hours > 0) else Decimal("0")

        regular_minutes = 0
        ot_minutes = 0
        effective_worked_minutes = worked_minutes
        validation_errors = []
        warnings = []

        if is_rate_missing:
            warnings.append("RATE MISSING: No active rate configured for this department, shift and work date.")

        if status_code in ("P", "HD"):
            if worked_minutes <= 0:
                validation_errors.append(f"Status {status_code} requires hours worked > 0.")
            regular_minutes = min(worked_minutes, standard_minutes)
            ot_minutes = max(0, worked_minutes - standard_minutes)

        elif status_code == "A":
            if worked_minutes > 0:
                validation_errors.append("Absent days must have 0 hours worked.")
            effective_worked_minutes = 0
            regular_minutes = 0
            ot_minutes = 0

        elif status_code in ("WO", "H", "L"):
            if worked_minutes > 0:
                validation_errors.append(f"Hours entered on {status_code} day is invalid. Mark as Present if employee worked.")
                effective_worked_minutes = 0

            # Check payroll policy
            policy_key = {
                "WO": "payroll_policy_weekly_off",
                "H": "payroll_policy_holiday",
                "L": "payroll_policy_leave"
            }[status_code]
            policy_val = policies.get(policy_key, "UNPAID").upper()

            if policy_val == "PAID":
                # Paid at standard hours, regular pay only, no OT
                regular_minutes = standard_minutes
                ot_minutes = 0
                effective_worked_minutes = standard_minutes
            else:
                regular_minutes = 0
                ot_minutes = 0
                effective_worked_minutes = 0

        elif status_code == "NM":
            effective_worked_minutes = 0
            regular_minutes = 0
            ot_minutes = 0
            warnings.append("NOT MARKED: Employee has no attendance marked.")

        # Pay math
        regular_hours = Decimal(regular_minutes) / Decimal(60)
        ot_hours = Decimal(ot_minutes) / Decimal(60)
        worked_hours = Decimal(effective_worked_minutes) / Decimal(60)

        if is_rate_missing or hourly_rate <= Decimal("0"):
            regular_pay = ZERO_2DP
            ot_pay = ZERO_2DP
            total_pay = ZERO_2DP
        else:
            regular_pay = round_half_up(regular_hours * hourly_rate)
            ot_pay = round_half_up(ot_hours * hourly_rate * ot_multiplier)
            total_pay = regular_pay + ot_pay

        return {
            "status": status_code,
            "worked_minutes": effective_worked_minutes,
            "regular_minutes": regular_minutes,
            "ot_minutes": ot_minutes,
            "break_minutes": break_minutes,
            "worked_hours": round_half_up(worked_hours, 2),
            "regular_hours": round_half_up(regular_hours, 2),
            "ot_hours": round_half_up(ot_hours, 2),
            "rate_id": rate_id,
            "daily_salary": round_half_up(daily_salary, 2),
            "standard_hours": round_half_up(standard_hours, 2),
            "ot_multiplier": round_half_up(ot_multiplier, 2),
            "hourly_rate": round_half_up(hourly_rate, 4),
            "regular_pay": regular_pay,
            "ot_pay": ot_pay,
            "total_pay": total_pay,
            "is_rate_missing": is_rate_missing,
            "validation_errors": validation_errors,
            "warnings": warnings
        }

    @classmethod
    def check_backdated_rate_impact(
        cls,
        db: Session,
        department_id: int,
        shift_id: int,
        effective_from: date
    ) -> int:
        """
        Returns how many unlocked attendance records would be affected by adding
        or updating a rate with effective_from.
        Locked attendance records are excluded because locked history never changes.
        """
        count = db.query(AttendanceDay).filter(
            AttendanceDay.department_id == department_id,
            AttendanceDay.shift_id == shift_id,
            AttendanceDay.work_date >= effective_from,
            AttendanceDay.approval_status != "LOCKED"
        ).count()
        return count

    @classmethod
    def calculate_single_session_duration(
        cls,
        start_time_str: str,
        end_time_str: str,
        break_minutes: int = 0,
        is_overnight: Optional[bool] = None,
        is_24_hour: Optional[bool] = None
    ) -> Tuple[float, float, float, bool]:
        allows = (is_overnight is True) or (is_24_hour is True)
        if (is_24_hour or is_overnight) and start_time_str.strip() == end_time_str.strip():
            raw_h = 24.0
            brk_h = round(break_minutes / 60.0, 2)
            net_h = max(0.0, raw_h - brk_h)
            return raw_h, brk_h, net_h, True
        res = cls.calculate_session_duration(
            start_time_str, end_time_str, break_minutes=break_minutes,
            allows_midnight_crossing=allows
        )
        raw_h = round(res["raw_duration_minutes"] / 60.0, 2)
        brk_h = round(res["break_minutes"] / 60.0, 2)
        net_h = round(res["net_duration_minutes"] / 60.0, 2)
        return raw_h, brk_h, net_h, res["is_overnight"]

    @classmethod
    def calculate_daily_work(
        cls,
        sessions: List[SessionCalculationInput],
        assigned_shift_code: str = "A",
        scheduled_hours: float = 8.0,
        shift_start: str = "08:00",
        shift_end: str = "16:00",
        ot_threshold_hours: float = 8.0,
        grace_period_minutes: int = 15
    ) -> DailySummaryCalculationResult:
        result = DailySummaryCalculationResult(scheduled_hours=scheduled_hours)
        total_raw = 0.0
        total_break = 0.0
        total_reg = 0.0
        total_extra = 0.0

        raw_sessions = []
        for s in sessions:
            try:
                raw, brk, net, ovn = cls.calculate_single_session_duration(
                    s.start_time, s.end_time, s.break_duration_minutes,
                    is_overnight=s.is_overnight, is_24_hour=s.is_24_hour
                )
                raw_sessions.append({"in_at": s.start_time, "out_at": s.end_time})
                total_raw += raw
                total_break += brk
                if s.session_type == "EXTRA_SHIFT":
                    total_extra += net
                else:
                    total_reg += net
            except Exception as e:
                result.validation_errors.append(str(e))

        if len(raw_sessions) > 1:
            try:
                has_overlap = cls.detect_session_overlaps(raw_sessions)
                if has_overlap:
                    result.has_overlapping_sessions = True
                    result.validation_errors.append("Work sessions overlap in time.")
            except Exception:
                pass

        total_net = total_reg + total_extra
        reg_capped = min(total_net, scheduled_hours)
        ot_calc = max(0.0, total_net - scheduled_hours)

        result.total_recorded_hours = round(total_raw, 2)
        result.total_break_hours = round(total_break, 2)
        result.regular_hours = round(reg_capped, 2)
        result.extra_shift_hours = round(total_extra, 2)
        result.eligible_ot_hours = round(ot_calc, 2)
        result.net_payable_hours = round(total_net, 2)
        result.attendance_status = "PRESENT" if total_net > 0 else "ABSENT"
        return result

WorkingHoursCalculationEngine = CalculationEngine
