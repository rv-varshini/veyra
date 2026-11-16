from typing import List, Optional
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import LoanAdvance, Employee, AuditLog
from backend.app.schemas.schemas import LoanAdvanceOut, LoanAdvanceCreate
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/advances", tags=["Loans and Advances"])

@router.get("", response_model=List[LoanAdvanceOut])
def list_advances(
    employee_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(LoanAdvance)
    if employee_id:
        query = query.filter(LoanAdvance.employee_id == employee_id)
    if status:
        query = query.filter(LoanAdvance.status == status)

    advances = query.order_by(LoanAdvance.id.desc()).all()
    results = []
    for a in advances:
        emp = a.employee
        results.append(LoanAdvanceOut(
            id=a.id,
            employee_id=a.employee_id,
            employee_code=emp.employee_id if emp else None,
            employee_name=f"{emp.first_name} {emp.last_name}" if emp else None,
            amount_issued=a.amount_issued,
            issued_date=a.issued_date,
            monthly_deduction=a.monthly_deduction,
            recovered_amount=a.recovered_amount,
            outstanding_balance=a.outstanding_balance,
            purpose=a.purpose,
            status=a.status
        ))
    return results

@router.post("", response_model=LoanAdvanceOut, status_code=status.HTTP_201_CREATED)
def issue_advance(
    payload: LoanAdvanceCreate,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == payload.employee_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    advance = LoanAdvance(
        employee_id=payload.employee_id,
        amount_issued=payload.amount_issued,
        issued_date=payload.issued_date,
        monthly_deduction=payload.monthly_deduction,
        recovered_amount=0.0,
        outstanding_balance=payload.amount_issued,
        purpose=payload.purpose,
        status="ACTIVE"
    )
    db.add(advance)
    db.commit()
    db.refresh(advance)

    db.add(AuditLog(
        username=current_user.username if current_user else "admin",
        action="ISSUE_ADVANCE",
        target_entity="LOAN_ADVANCE",
        target_id=str(advance.id),
        details=f"Issued advance of INR {advance.amount_issued} to {emp.employee_id}"
    ))
    db.commit()

    return LoanAdvanceOut(
        id=advance.id,
        employee_id=advance.employee_id,
        employee_code=emp.employee_id,
        employee_name=f"{emp.first_name} {emp.last_name}",
        amount_issued=advance.amount_issued,
        issued_date=advance.issued_date,
        monthly_deduction=advance.monthly_deduction,
        recovered_amount=advance.recovered_amount,
        outstanding_balance=advance.outstanding_balance,
        purpose=advance.purpose,
        status=advance.status
    )

