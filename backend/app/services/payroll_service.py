from datetime import date, datetime
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from backend.app.models.entities import (
    Employee, DailyWorkSummary, AttendanceRecord, PayrollRun, PayrollItem,
    LoanAdvance, BonusRecord, OvertimeRecord, AuditLog
)

class PayrollService:

    @classmethod
    def generate_monthly_payroll(cls, db: Session, month_year: str) -> PayrollRun:
        """
        Generates or recalculates a payroll run for a given month (e.g. '2026-11').
        Aggregates days worked, extra shift hours, overtime hours from approved records.
        """
        # Look for existing run
        run = db.query(PayrollRun).filter(PayrollRun.month_year == month_year).first()
        if run and run.status == "LOCKED":
            raise ValueError(f"Payroll run {month_year} is locked and cannot be recalculated.")

        if not run:
            run = PayrollRun(
                month_year=month_year,
                status="DRAFT"
            )
            db.add(run)
            db.flush()
        else:
            # Clear old draft items
            db.query(PayrollItem).filter(PayrollItem.payroll_run_id == run.id).delete()

        # Parse year and month
        parts = month_year.split("-")
        year = int(parts[0])
        month = int(parts[1])

        # Date range for the month
        start_date = date(year, month, 1)
        if month == 12:
            end_date = date(year + 1, 1, 1)
        else:
            end_date = date(year, month + 1, 1)

        employees = db.query(Employee).filter(Employee.employment_status == "ACTIVE").all()

        total_gross = 0.0
        total_deductions = 0.0
        total_net = 0.0
        count = 0

        for emp in employees:
            # Query all daily summaries for this employee in this month
            summaries = db.query(DailyWorkSummary).filter(
                DailyWorkSummary.employee_id == emp.id,
                DailyWorkSummary.work_date >= start_date,
                DailyWorkSummary.work_date < end_date
            ).all()

            payable_days = 0.0
            total_reg_hours = 0.0
            total_extra_hours = 0.0
            total_ot_hours = 0.0

            for s in summaries:
                if s.attendance_status in ["PRESENT", "LATE"]:
                    payable_days += 1.0
                elif s.attendance_status == "HALF_DAY":
                    payable_days += 0.5
                total_reg_hours += s.regular_hours
                total_extra_hours += s.extra_shift_hours
                total_ot_hours += s.eligible_ot_hours

            # If no summaries seeded yet, default to standard spinning month (26 payable days * 12h shifts)
            if not summaries:
                payable_days = 26.0
                total_reg_hours = 312.0

            # Calculate Earnings (Spinning Mill 12-Hour Shift Standard)
            if emp.wage_type == "DAILY":
                daily_rate = emp.basic_salary_or_daily_wage
                basic_wage = round(payable_days * daily_rate, 2)
                hourly_rate = round(daily_rate / 12.0, 2)
            else:
                basic_wage = emp.basic_salary_or_daily_wage
                hourly_rate = round(emp.basic_salary_or_daily_wage / 312.0, 2)

            hra = round((emp.hra_allowance or 0) * (payable_days / 26.0), 2)
            conveyance = round((emp.conveyance_allowance or 0) * (payable_days / 26.0), 2)
            special = round((emp.special_allowance or 0) * (payable_days / 26.0), 2)
            total_allowances = hra + conveyance + special

            # Extra shift pay (Standard hourly rate)
            extra_shift_pay = round(total_extra_hours * hourly_rate, 2)

            # Overtime pay (1.5x multiplier)
            overtime_pay = round(total_ot_hours * hourly_rate * 1.5, 2)

            # Bonus query (attendance bonus or festive)
            bonuses = db.query(BonusRecord).filter(
                BonusRecord.employee_id == emp.id,
                BonusRecord.payout_month == month_year,
                BonusRecord.status == "APPROVED"
            ).all()
            bonus_pay = sum(b.amount for b in bonuses)

            gross = basic_wage + total_allowances + extra_shift_pay + overtime_pay + bonus_pay

            # Deductions:
            # 1. Advance recovery
            advance = db.query(LoanAdvance).filter(
                LoanAdvance.employee_id == emp.id,
                LoanAdvance.status == "ACTIVE"
            ).first()

            advance_ded = 0.0
            if advance and advance.outstanding_balance > 0:
                advance_ded = min(advance.monthly_deduction, advance.outstanding_balance)

            # 2. Statutory PF & ESI
            pf_ded = round(basic_wage * 0.12, 2) if gross > 10000 else 0.0
            esi_ded = round(gross * 0.0075, 2) if gross <= 21000 else 0.0

            emp_deductions = advance_ded + pf_ded + esi_ded
            net = round(gross - emp_deductions, 2)

            item = PayrollItem(
                payroll_run_id=run.id,
                employee_id=emp.id,
                payable_days=payable_days,
                regular_hours=total_reg_hours,
                extra_shift_hours=total_extra_hours,
                overtime_hours=total_ot_hours,
                basic_wage=basic_wage,
                hra=hra,
                allowances=total_allowances,
                extra_shift_pay=extra_shift_pay,
                overtime_pay=overtime_pay,
                bonus_pay=bonus_pay,
                gross_earnings=gross,
                advance_deduction=advance_ded,
                pf_deduction=pf_ded,
                esi_deduction=esi_ded,
                other_deductions=0.0,
                total_deductions=emp_deductions,
                net_salary=net,
                payment_status="UNPAID"
            )
            db.add(item)

            total_gross += gross
            total_deductions += emp_deductions
            total_net += net
            count += 1

        run.total_gross = round(total_gross, 2)
        run.total_deductions = round(total_deductions, 2)
        run.total_net = round(total_net, 2)
        run.processed_count = count
        run.status = "CALCULATED"

        db.commit()
        db.refresh(run)
        return run

    @classmethod
    def approve_payroll_run(cls, db: Session, run_id: int, approver: str = "Admin") -> PayrollRun:
        """
        Approves payroll, locking deductions and reducing loan advance balances.
        """
        run = db.query(PayrollRun).filter(PayrollRun.id == run_id).first()
        if not run:
            raise ValueError(f"Run {run_id} not found")

        # Update advance balances for employees who had advance deductions
        items = db.query(PayrollItem).filter(PayrollItem.payroll_run_id == run_id).all()
        for it in items:
            if it.advance_deduction > 0:
                loan = db.query(LoanAdvance).filter(
                    LoanAdvance.employee_id == it.employee_id,
                    LoanAdvance.status == "ACTIVE"
                ).first()
                if loan:
                    loan.recovered_amount += it.advance_deduction
                    loan.outstanding_balance = max(0.0, loan.outstanding_balance - it.advance_deduction)
                    if loan.outstanding_balance <= 0:
                        loan.status = "FULLY_RECOVERED"

        run.status = "APPROVED"
        run.approved_at = datetime.utcnow()
        run.approved_by = approver

        db.add(AuditLog(
            username=approver,
            action="APPROVE_PAYROLL",
            target_entity="PAYROLL_RUN",
            target_id=str(run.id),
            details=f"Approved payroll for {run.month_year}: Gross {run.total_gross}, Net {run.total_net}"
        ))

        db.commit()
        db.refresh(run)
        return run

