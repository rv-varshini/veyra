from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import PayrollRun, PayrollItem, Employee
from backend.app.schemas.schemas import PayrollRunOut, PayrollItemOut, PayrollRunGenerateRequest
from backend.app.services.payroll_service import PayrollService
from backend.app.services.report_service import ReportService
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/payroll", tags=["Payroll Management"])

@router.get("/runs", response_model=List[PayrollRunOut])
def list_payroll_runs(db: Session = Depends(get_db)):
    runs = db.query(PayrollRun).order_by(PayrollRun.id.desc()).all()
    results = []
    for r in runs:
        items = db.query(PayrollItem).filter(PayrollItem.payroll_run_id == r.id).all()
        item_outs = []
        for it in items:
            emp = it.employee
            item_outs.append(PayrollItemOut(
                id=it.id,
                employee_id=it.employee_id,
                employee_code=emp.employee_id if emp else "SPN",
                employee_name=f"{emp.first_name} {emp.last_name}" if emp else "Unknown",
                department_name=emp.department.name if emp and emp.department else "Spinning",
                payable_days=it.payable_days,
                regular_hours=it.regular_hours,
                extra_shift_hours=it.extra_shift_hours,
                overtime_hours=it.overtime_hours,
                basic_wage=it.basic_wage,
                hra=it.hra,
                allowances=it.allowances,
                extra_shift_pay=it.extra_shift_pay,
                overtime_pay=it.overtime_pay,
                bonus_pay=it.bonus_pay,
                gross_earnings=it.gross_earnings,
                advance_deduction=it.advance_deduction,
                pf_deduction=it.pf_deduction,
                esi_deduction=it.esi_deduction,
                other_deductions=it.other_deductions,
                total_deductions=it.total_deductions,
                net_salary=it.net_salary,
                payment_status=it.payment_status
            ))
        results.append(PayrollRunOut(
            id=r.id,
            month_year=r.month_year,
            status=r.status,
            total_gross=r.total_gross,
            total_deductions=r.total_deductions,
            total_net=r.total_net,
            processed_count=r.processed_count,
            created_at=r.created_at,
            approved_at=r.approved_at,
            items=item_outs
        ))
    return results

@router.post("/runs/generate", response_model=PayrollRunOut)
def generate_payroll_run(
    payload: PayrollRunGenerateRequest,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    try:
        run = PayrollService.generate_monthly_payroll(db, payload.month_year)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    items = db.query(PayrollItem).filter(PayrollItem.payroll_run_id == run.id).all()
    item_outs = []
    for it in items:
        emp = it.employee
        item_outs.append(PayrollItemOut(
            id=it.id,
            employee_id=it.employee_id,
            employee_code=emp.employee_id if emp else "SPN",
            employee_name=f"{emp.first_name} {emp.last_name}" if emp else "Unknown",
            department_name=emp.department.name if emp and emp.department else "Spinning",
            payable_days=it.payable_days,
            regular_hours=it.regular_hours,
            extra_shift_hours=it.extra_shift_hours,
            overtime_hours=it.overtime_hours,
            basic_wage=it.basic_wage,
            hra=it.hra,
            allowances=it.allowances,
            extra_shift_pay=it.extra_shift_pay,
            overtime_pay=it.overtime_pay,
            bonus_pay=it.bonus_pay,
            gross_earnings=it.gross_earnings,
            advance_deduction=it.advance_deduction,
            pf_deduction=it.pf_deduction,
            esi_deduction=it.esi_deduction,
            other_deductions=it.other_deductions,
            total_deductions=it.total_deductions,
            net_salary=it.net_salary,
            payment_status=it.payment_status
        ))

    return PayrollRunOut(
        id=run.id,
        month_year=run.month_year,
        status=run.status,
        total_gross=run.total_gross,
        total_deductions=run.total_deductions,
        total_net=run.total_net,
        processed_count=run.processed_count,
        created_at=run.created_at,
        approved_at=run.approved_at,
        items=item_outs
    )

@router.post("/runs/{id}/approve")
def approve_payroll_run(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    try:
        run = PayrollService.approve_payroll_run(db, id, approver=current_user.username if current_user else "admin")
        return {"message": "Payroll run approved successfully", "id": run.id, "status": run.status}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/payslip/{item_id}/pdf")
def download_payslip_pdf(item_id: int, db: Session = Depends(get_db)):
    try:
        pdf_stream = ReportService.generate_payslip_pdf(db, item_id)
        return StreamingResponse(
            pdf_stream,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=payslip_{item_id}.pdf"}
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

