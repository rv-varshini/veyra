from typing import List, Optional
from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from backend.app.core.database import get_db
from backend.app.models.entities import (
    Employee, Department, Designation, Shift, AuditLog, User
)
from backend.app.schemas.schemas import (
    EmployeeOut, EmployeeCreate, EmployeeUpdate,
    DepartmentOut, DesignationOut, DepartmentCreate, DesignationCreate,
    AadhaarRevealResponse
)
from backend.app.core.aadhaar_security import (
    validate_aadhaar, encrypt_aadhaar, decrypt_aadhaar,
    compute_aadhaar_hash, mask_aadhaar
)
from backend.app.api.deps import get_current_user, require_role
from backend.app.api.routes_roster import sync_shift_assignment

router = APIRouter(prefix="/employees", tags=["Employees"])

class AadhaarRevealRequest(BaseModel):
    reason: str

def _build_employee_out(emp: Employee) -> EmployeeOut:
    dept_name = emp.department.name if emp.department else None
    desig_title = emp.designation_rel.title if emp.designation_rel else emp.designation
    shift_name = emp.shift.name if emp.shift else (emp.default_shift.name if emp.default_shift else None)

    is_assigned = bool(emp.department_id and (emp.shift_id or emp.default_shift_id))
    missing_warning = None
    if not is_assigned:
        missing_parts = []
        if not emp.department_id:
            missing_parts.append("Department missing")
        if not (emp.shift_id or emp.default_shift_id):
            missing_parts.append("Shift missing")
        missing_warning = f"RATE NOT APPLICABLE: {', '.join(missing_parts)}. Employee will not be paid at any default rate."

    return EmployeeOut(
        id=emp.id,
        employee_id=emp.employee_id,
        employee_code=emp.employee_code or emp.employee_id,
        name=emp.name or f"{emp.first_name or ''} {emp.last_name or ''}".strip(),
        first_name=emp.first_name,
        last_name=emp.last_name,
        gender=emp.gender or "MALE",
        date_of_birth=emp.date_of_birth,
        mobile_number=emp.mobile or emp.mobile_number,
        mobile=emp.mobile or emp.mobile_number,
        email=emp.email,
        address=emp.address,
        department_id=emp.department_id,
        department_name=dept_name,
        designation_id=emp.designation_id,
        designation_title=desig_title,
        default_shift_id=emp.default_shift_id or emp.shift_id,
        shift_id=emp.shift_id or emp.default_shift_id,
        shift_name=shift_name,
        employment_type=emp.employment_type or "PERMANENT",
        employment_status=emp.status or emp.employment_status or "ACTIVE",
        status=emp.status or emp.employment_status or "ACTIVE",
        joining_date=emp.joining_date or emp.date_of_joining,
        date_of_joining=emp.joining_date or emp.date_of_joining,
        exit_date=emp.exit_date or emp.date_of_exit,
        date_of_exit=emp.exit_date or emp.date_of_exit,
        bank_account_number=emp.bank_account_number,
        bank_ifsc=emp.bank_ifsc,
        payment_method=emp.payment_method or "BANK_TRANSFER",
        aadhaar_last4=emp.aadhaar_last4, # Never plain aadhaar!
        is_assigned=is_assigned,
        missing_assignment_warning=missing_warning,
        created_at=emp.created_at
    )

@router.get("", response_model=List[EmployeeOut])
def list_employees(
    search: Optional[str] = Query(None),
    department_id: Optional[int] = Query(None),
    shift_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Employee)

    # Supervisor role restricted to own department
    if current_user.role == "SUPERVISOR" and current_user.department_id:
        query = query.filter(Employee.department_id == current_user.department_id)

    if not include_inactive and not status:
        query = query.filter(or_(Employee.status == "ACTIVE", Employee.status == None))
    elif status:
        query = query.filter(or_(Employee.status == status, Employee.employment_status == status))

    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Employee.employee_id.ilike(s),
                Employee.employee_code.ilike(s),
                Employee.name.ilike(s),
                Employee.first_name.ilike(s),
                Employee.last_name.ilike(s),
                Employee.mobile.ilike(s),
                Employee.mobile_number.ilike(s)
            )
        )

    if department_id:
        query = query.filter(Employee.department_id == department_id)
    if shift_id:
        query = query.filter(or_(Employee.shift_id == shift_id, Employee.default_shift_id == shift_id))

    employees = query.order_by(Employee.employee_id.asc()).all()
    return [_build_employee_out(emp) for emp in employees]

@router.post("", response_model=EmployeeOut, status_code=status.HTTP_201_CREATED)
def create_employee(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["ADMINISTRATOR", "ADMIN", "SUPERVISOR"]))
):
    clean_code = payload.employee_id.strip().upper()
    if not clean_code:
        raise HTTPException(status_code=400, detail="Employee ID is required.")

    # Check uniqueness
    existing = db.query(Employee).filter(
        or_(
            Employee.employee_code == clean_code,
            Employee.employee_id.ilike(clean_code)
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Employee ID '{clean_code}' is already registered."
        )

    # Process Aadhaar if provided
    aadhaar_enc = None
    aadhaar_h = None
    aadhaar_l4 = None
    if payload.aadhaar:
        clean_aadhaar = payload.aadhaar.strip()
        if not validate_aadhaar(clean_aadhaar):
            raise HTTPException(
                status_code=400,
                detail="Invalid Aadhaar number. Must be exactly 12 digits, cannot start with 0/1, and must pass Verhoeff checksum."
            )
        aadhaar_h = compute_aadhaar_hash(clean_aadhaar)
        # Check uniqueness via hash
        existing_aadhaar = db.query(Employee).filter(Employee.aadhaar_hash == aadhaar_h).first()
        if existing_aadhaar:
            raise HTTPException(
                status_code=400,
                detail="An employee with this Aadhaar number is already registered."
            )
        aadhaar_enc = encrypt_aadhaar(clean_aadhaar)
        aadhaar_l4 = mask_aadhaar(clean_aadhaar)

    # Clean Name
    name = payload.name.strip()
    if not name:
        name = f"{payload.first_name or ''} {payload.last_name or ''}".strip()
    if not name:
        raise HTTPException(status_code=400, detail="Employee Name is required.")

    # Compatibility with legacy NOT NULL constraints on first_name/last_name
    fn = payload.first_name
    ln = payload.last_name
    if not fn:
        parts = name.split(" ", 1)
        fn = parts[0]
        if not ln:
            ln = parts[1] if len(parts) > 1 else ""
    if not ln:
        ln = ""

    emp = Employee(
        employee_id=clean_code,
        employee_code=clean_code,
        name=name,
        first_name=fn,
        last_name=ln,
        gender=payload.gender or "MALE",
        date_of_birth=payload.date_of_birth,
        mobile=payload.mobile or payload.mobile_number,
        mobile_number=payload.mobile or payload.mobile_number,
        email=payload.email,
        address=payload.address,
        department_id=payload.department_id,
        designation_id=payload.designation_id,
        designation=payload.designation,
        shift_id=payload.shift_id or payload.default_shift_id,
        default_shift_id=payload.shift_id or payload.default_shift_id,
        employment_type=payload.employment_type or "PERMANENT",
        employment_status=payload.status or "ACTIVE",
        status=payload.status or "ACTIVE",
        joining_date=payload.joining_date or payload.date_of_joining or date.today(),
        date_of_joining=payload.joining_date or payload.date_of_joining or date.today(),
        bank_account_number=payload.bank_account_number,
        bank_ifsc=payload.bank_ifsc,
        bank_details=payload.bank_details,
        payment_method=payload.payment_method or "BANK_TRANSFER",
        aadhaar_encrypted=aadhaar_enc,
        aadhaar_hash=aadhaar_h,
        aadhaar_last4=aadhaar_l4
    )
    db.add(emp)
    db.commit()
    db.refresh(emp)
    if emp.shift_id:
        sync_shift_assignment(db, emp.id, emp.shift_id, effective=emp.joining_date or date.today())
        db.commit()

    # Audit creation (never log Aadhaar plaintext!)
    db.add(AuditLog(
        user_id=current_user.id,
        username=current_user.username,
        action="CREATE_EMPLOYEE",
        target_entity="EMPLOYEE",
        target_id=emp.employee_code,
        details=f"Registered employee {emp.employee_code} ({emp.name}), Department: {emp.department_id}, Shift: {emp.shift_id}"
    ))
    db.commit()

    return _build_employee_out(emp)

@router.get("/{emp_id}", response_model=EmployeeOut)
def get_employee(
    emp_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == emp_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    if current_user.role == "SUPERVISOR" and current_user.department_id:
        if emp.department_id != current_user.department_id:
            raise HTTPException(status_code=403, detail="Supervisor can only view employees of their own department.")

    return _build_employee_out(emp)

@router.put("/{emp_id}", response_model=EmployeeOut)
def update_employee(
    emp_id: int,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["ADMINISTRATOR", "ADMIN", "SUPERVISOR"]))
):
    emp = db.query(Employee).filter(Employee.id == emp_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    if current_user.role == "SUPERVISOR" and current_user.department_id:
        if emp.department_id != current_user.department_id:
            raise HTTPException(status_code=403, detail="Supervisor can only edit employees of their own department.")

    if payload.name:
        emp.name = payload.name.strip()
    if payload.gender:
        emp.gender = payload.gender
    if payload.mobile or payload.mobile_number:
        emp.mobile = payload.mobile or payload.mobile_number
        emp.mobile_number = emp.mobile
    if payload.email is not None:
        emp.email = payload.email
    if payload.address is not None:
        emp.address = payload.address
    if payload.department_id is not None:
        emp.department_id = payload.department_id
    if payload.designation_id is not None:
        emp.designation_id = payload.designation_id
    if payload.designation is not None:
        emp.designation = payload.designation
    if payload.shift_id is not None:
        emp.shift_id = payload.shift_id
        emp.default_shift_id = payload.shift_id
    elif payload.default_shift_id is not None:
        emp.shift_id = payload.default_shift_id
        emp.default_shift_id = payload.default_shift_id
    if payload.shift_id is not None or payload.default_shift_id is not None:
        sync_shift_assignment(db, emp.id, emp.shift_id)  # keep the roster in step with this edit
    if payload.employment_type:
        emp.employment_type = payload.employment_type
    if payload.status:
        emp.status = payload.status
        emp.employment_status = payload.status
    if payload.joining_date or payload.date_of_joining:
        emp.joining_date = payload.joining_date or payload.date_of_joining
        emp.date_of_joining = emp.joining_date
    if payload.exit_date or payload.date_of_exit:
        emp.exit_date = payload.exit_date or payload.date_of_exit
        emp.date_of_exit = emp.exit_date
    if payload.exit_reason is not None:
        emp.exit_reason = payload.exit_reason
    if payload.bank_account_number is not None:
        emp.bank_account_number = payload.bank_account_number
    if payload.bank_ifsc is not None:
        emp.bank_ifsc = payload.bank_ifsc
    if payload.bank_details is not None:
        emp.bank_details = payload.bank_details
    if payload.payment_method is not None:
        emp.payment_method = payload.payment_method

    # Aadhaar update
    if payload.aadhaar:
        clean_aadhaar = payload.aadhaar.strip()
        if not validate_aadhaar(clean_aadhaar):
            raise HTTPException(
                status_code=400,
                detail="Invalid Aadhaar number. Must be exactly 12 digits, cannot start with 0/1, and must pass Verhoeff checksum."
            )
        aadhaar_h = compute_aadhaar_hash(clean_aadhaar)
        duplicate = db.query(Employee).filter(
            Employee.aadhaar_hash == aadhaar_h,
            Employee.id != emp.id
        ).first()
        if duplicate:
            raise HTTPException(
                status_code=400,
                detail="Another employee is already registered with this Aadhaar number."
            )
        emp.aadhaar_encrypted = encrypt_aadhaar(clean_aadhaar)
        emp.aadhaar_hash = aadhaar_h
        emp.aadhaar_last4 = mask_aadhaar(clean_aadhaar)

    db.commit()
    db.refresh(emp)

    # Audit update
    db.add(AuditLog(
        user_id=current_user.id,
        username=current_user.username,
        action="UPDATE_EMPLOYEE",
        target_entity="EMPLOYEE",
        target_id=emp.employee_code,
        details=f"Updated employee {emp.employee_code} ({emp.name})"
    ))
    db.commit()

    return _build_employee_out(emp)

@router.delete("/{emp_id}")
def delete_employee(
    emp_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["ADMINISTRATOR", "ADMIN"]))
):
    emp = db.query(Employee).filter(Employee.id == emp_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    # Soft delete only (Section 2)
    emp.status = "INACTIVE"
    emp.employment_status = "INACTIVE"
    emp.exit_date = date.today()
    db.commit()

    db.add(AuditLog(
        user_id=current_user.id,
        username=current_user.username,
        action="SOFT_DELETE_EMPLOYEE",
        target_entity="EMPLOYEE",
        target_id=emp.employee_code,
        details=f"Soft deleted (deactivated) employee {emp.employee_code} ({emp.name}). Retained for historical reports."
    ))
    db.commit()

    return {"message": f"Employee {emp.employee_code} deactivated successfully."}

@router.post("/{emp_id}/reveal-aadhaar", response_model=AadhaarRevealResponse)
def reveal_aadhaar(
    emp_id: int,
    payload: AadhaarRevealRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["ADMINISTRATOR", "ADMIN"]))
):
    """
    Reveal full 12-digit Aadhaar.
    Strictly restricted to Admin role with mandatory justification and audit logging.
    """
    emp = db.query(Employee).filter(Employee.id == emp_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    if not emp.aadhaar_encrypted:
        raise HTTPException(status_code=404, detail="No Aadhaar registered for this employee.")

    decrypted = decrypt_aadhaar(emp.aadhaar_encrypted)
    if not decrypted:
        raise HTTPException(status_code=500, detail="Failed to decrypt Aadhaar data.")

    # Audit full Aadhaar reveal
    db.add(AuditLog(
        user_id=current_user.id,
        username=current_user.username,
        action="REVEAL_FULL_AADHAAR",
        target_entity="EMPLOYEE",
        target_id=emp.employee_code,
        details=f"Admin {current_user.username} revealed full Aadhaar for employee {emp.employee_code} ({emp.name}). Reason: {payload.reason}",
        reason=payload.reason
    ))
    db.commit()

    return AadhaarRevealResponse(
        employee_id=emp.id,
        employee_code=emp.employee_code or emp.employee_id,
        name=emp.name or f"{emp.first_name} {emp.last_name}",
        full_aadhaar=decrypted,
        revealed_by=current_user.username,
        revealed_at=datetime.utcnow(),
        reason=payload.reason
    )

# Meta endpoints for dropdowns
@router.get("/meta/departments", response_model=List[DepartmentOut])
def get_departments(db: Session = Depends(get_db)):
    return db.query(Department).filter(Department.is_active == True).order_by(Department.name.asc()).all()

@router.get("/meta/designations", response_model=List[DesignationOut])
def get_designations(department_id: Optional[int] = None, db: Session = Depends(get_db)):
    query = db.query(Designation).filter(Designation.is_active == True)
    if department_id:
        query = query.filter(or_(Designation.department_id == department_id, Designation.department_id == None))
    return query.order_by(Designation.title.asc()).all()
