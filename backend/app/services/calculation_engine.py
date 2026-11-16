from datetime import datetime, date, time, timedelta
from typing import List, Dict, Any, Optional, Tuple
from pydantic import BaseModel

class SessionCalculationInput(BaseModel):
    session_id: Optional[int] = None
    session_type: str = "REGULAR_SHIFT" # REGULAR_SHIFT, EXTRA_SHIFT, OVERTIME_CALLOUT
    start_time: str # "HH:MM" e.g. "08:00", "20:00"
    end_time: str   # "HH:MM" e.g. "20:00", "08:00"
    break_duration_minutes: int = 0
    assigned_shift_start: Optional[str] = "08:00"
    assigned_shift_end: Optional[str] = "20:00"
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
    scheduled_hours: float = 12.0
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

class WorkingHoursCalculationEngine:
    """
    Dedicated calculation engine for spinning mill workforce hours.
    Processes:
    - 2-Shift Spinning Operations: Morning (08:00-20:00) & Night (20:00-08:00)
    - 24-Hour Continuous Shift Option (08:00-08:00)
    - Overnight shifts crossing midnight
    - Break deductions
    - Multiple sessions per employee per day
    - Strict classification between Regular hours, Extra shift hours, and Overtime
    - Grace period and late/early departure checks
    - Overlapping session detection
    """

    DEFAULT_GRACE_PERIOD_MINUTES: int = 15
    REGULAR_SHIFT_HOURS: float = 12.0

    @classmethod
    def parse_time(cls, time_str: str) -> time:
        clean = time_str.strip()
        parts = clean.split(":")
        h = int(parts[0])
        m = int(parts[1]) if len(parts) > 1 else 0
        return time(hour=h, minute=m)

    @classmethod
    def time_to_minutes(cls, t: time) -> int:
        return t.hour * 60 + t.minute

    @classmethod
    def calculate_single_session_duration(
        cls,
        start_time_str: str,
        end_time_str: str,
        break_minutes: int = 0,
        is_overnight: Optional[bool] = None,
        is_24_hour: Optional[bool] = None
    ) -> Tuple[float, float, float, bool]:
        """
        Calculates raw duration, break hours, net hours, and whether session crosses midnight.
        Properly handles 24-hour continuous shifts (e.g. 08:00 to 08:00 next day = 24.0 hours).
        Returns (raw_duration, break_hours, net_hours, is_overnight).
        """
        start_t = cls.parse_time(start_time_str)
        end_t = cls.parse_time(end_time_str)

        start_min = cls.time_to_minutes(start_t)
        end_min = cls.time_to_minutes(end_t)

        is_overnight_result = False
        # Check if 24-hour continuous shift
        if is_24_hour or (start_min == end_min and (is_overnight is True or is_24_hour is True)):
            is_overnight_result = True
            duration_min = 1440
        elif end_min < start_min:
            # Crosses midnight (e.g., 20:00 to 08:00)
            is_overnight_result = True
            duration_min = (1440 - start_min) + end_min
        elif end_min == start_min:
            duration_min = 0
        else:
            duration_min = end_min - start_min

        raw_hours = round(duration_min / 60.0, 2)
        break_hours = round(break_minutes / 60.0, 2)
        net_hours = round(max(0.0, raw_hours - break_hours), 2)

        return raw_hours, break_hours, net_hours, is_overnight_result

    @classmethod
    def detect_overlaps(cls, sessions: List[SessionCalculationInput]) -> bool:
        """
        Check if any work sessions overlap in chronological minutes.
        """
        if len(sessions) <= 1:
            return False

        intervals = []
        for s in sessions:
            start_m = cls.time_to_minutes(cls.parse_time(s.start_time))
            end_m = cls.time_to_minutes(cls.parse_time(s.end_time))
            if end_m <= start_m: # Overnight
                end_m += 1440
            intervals.append((start_m, end_m))

        intervals.sort(key=lambda x: x[0])
        for i in range(len(intervals) - 1):
            if intervals[i][1] > intervals[i+1][0]:
                return True
        return False

    @classmethod
    def calculate_daily_work(
        cls,
        sessions: List[SessionCalculationInput],
        assigned_shift_code: str = "M",
        scheduled_hours: float = 12.0,
        shift_start: str = "08:00",
        shift_end: str = "20:00",
        ot_threshold_hours: float = 12.0,
        grace_period_minutes: int = 15
    ) -> DailySummaryCalculationResult:
        """
        Core aggregation:
        Sums regular sessions and extra shifts separately.
        Evaluates overtime eligibility.
        Detects late arrival / early departure against assigned shift.
        Supports 2-shift mill operations (M/N) and 24-hour continuous runs.
        """
        result = DailySummaryCalculationResult(scheduled_hours=scheduled_hours)

        if not sessions:
            result.attendance_status = "ABSENT"
            return result

        if cls.detect_overlaps(sessions):
            result.has_overlapping_sessions = True
            result.validation_errors.append("Overlapping work sessions detected for this date.")

        regular_hours = 0.0
        extra_shift_hours = 0.0
        overtime_callout_hours = 0.0
        total_break_hours = 0.0

        first_regular_start: Optional[time] = None
        last_regular_end: Optional[time] = None

        for s in sessions:
            raw_h, brk_h, net_h, is_overnight = cls.calculate_single_session_duration(
                s.start_time, s.end_time, s.break_duration_minutes, s.is_overnight, s.is_24_hour
            )
            total_break_hours += brk_h

            if s.session_type == "REGULAR_SHIFT":
                regular_hours += net_h
                s_start = cls.parse_time(s.start_time)
                s_end = cls.parse_time(s.end_time)
                if first_regular_start is None:
                    first_regular_start = s_start
                last_regular_end = s_end

            elif s.session_type == "EXTRA_SHIFT":
                extra_shift_hours += net_h

            elif s.session_type == "OVERTIME_CALLOUT":
                overtime_callout_hours += net_h

            else:
                # Default to regular
                regular_hours += net_h

        # Calculate late arrival / early exit if scheduled regular shift is provided
        late_min = 0
        early_min = 0
        if first_regular_start and shift_start:
            sched_start = cls.parse_time(shift_start)
            actual_start_m = cls.time_to_minutes(first_regular_start)
            sched_start_m = cls.time_to_minutes(sched_start)
            if actual_start_m > sched_start_m + grace_period_minutes:
                late_min = actual_start_m - sched_start_m

        if last_regular_end and shift_end:
            sched_end = cls.parse_time(shift_end)
            actual_end_m = cls.time_to_minutes(last_regular_end)
            sched_end_m = cls.time_to_minutes(sched_end)
            # If overnight shift end
            if sched_end_m < cls.time_to_minutes(cls.parse_time(shift_start)):
                sched_end_m += 1440
                if actual_end_m < cls.time_to_minutes(cls.parse_time(shift_start)):
                    actual_end_m += 1440
            if actual_end_m < sched_end_m:
                early_min = sched_end_m - actual_end_m

        total_recorded = round(regular_hours + extra_shift_hours + overtime_callout_hours, 2)
        net_payable = total_recorded

        # Overtime eligibility:
        # Separate overtime callouts or regular hours that exceed scheduled threshold
        eligible_ot = round(overtime_callout_hours + max(0.0, regular_hours - ot_threshold_hours), 2)
        # Regular hours capped to scheduled shift
        capped_regular = min(regular_hours, scheduled_hours)

        # Status
        if total_recorded >= (scheduled_hours * 0.75):
            status = "PRESENT"
            if late_min > grace_period_minutes:
                status = "LATE"
        elif total_recorded >= (scheduled_hours * 0.4):
            status = "HALF_DAY"
        elif total_recorded > 0:
            status = "INCOMPLETE"
        else:
            status = "ABSENT"

        result.regular_hours = round(capped_regular, 2)
        result.extra_shift_hours = round(extra_shift_hours, 2)
        result.eligible_ot_hours = round(eligible_ot, 2)
        result.total_recorded_hours = total_recorded
        result.total_break_hours = round(total_break_hours, 2)
        result.net_payable_hours = net_payable
        result.late_minutes = late_min
        result.early_exit_minutes = early_min
        result.attendance_status = status

        return result

