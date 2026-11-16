from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import or_
from backend.app.core.database import get_db
from backend.app.models.entities import (
    Employee, Department, Designation, Shift, AuditLog,
    WorkSession, DailyWorkSummary, AttendanceRecord,
    LeaveApplication, LoanAdvance, BonusRecord, PayrollItem, ShiftAssignment
)
from backend.app.schemas.schemas import (
    EmployeeOut, EmployeeCreate, EmployeeUpdate,
    DepartmentOut, DesignationOut, DepartmentCreate, DesignationCreate
)
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/employees", tags=["Employees"])

@router.get("", response_model=List[EmployeeOut])
def list_employees(
    search: Optional[str] = Query(None),
    department_id: Optional[int] = Query(None),
    shift_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(Employee)

    if search:
        search_filter = f"%{search}%"
        query = query.filter(
            or_(
                Employee.employee_id.ilike(search_filter),
                Employee.first_name.ilike(search_filter),
                Employee.last_name.ilike(search_filter),
                Employee.mobile_number.ilike(search_filter)
            )
        )

    if department_id:
        query = query.filter(Employee.department_id == department_id)
    if shift_id:
        query = query.filter(Employee.default_shift_id == shift_id)
    if status:
        query = query.filter(Employee.employment_status == status)

    employees = query.order_by(Employee.employee_id.asc()).all()

    result = []
    for emp in employees:
        out = EmployeeOut.from_orm(emp)
        out.department_name = emp.department.name if emp.department else None
        out.designation_title = emp.designation.title if emp.designation else None
        out.shift_name = emp.default_shift.name if emp.default_shift else None
        result.append(out)

    return result

@router.post("", response_model=EmployeeOut, status_code=status.HTTP_201_CREATED)
def create_employee(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    existing = db.query(Employee).filter(Employee.employee_id == payload.employee_id.strip().upper()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Employee ID '{payload.employee_id}' already registered."
        )

    emp_data = payload.dict()
    emp_data["employee_id"] = emp_data["employee_id"].strip().upper()
    emp = Employee(**emp_data)
    db.add(emp)
    db.commit()
    db.refresh(emp)

    db.add(AuditLog(
        username=current_user.username if current_user else "admin",
        action="CREATE_EMPLOYEE",
        target_entity="EMPLOYEE",
        target_id=emp.employee_id,
        details=f"Created employee {emp.first_name} {emp.last_name} in department {emp.department_id}"
    ))
    db.commit()

    out = EmployeeOut.from_orm(emp)
    out.department_name = emp.department.name if emp.department else None
    out.designation_title = emp.designation.title if emp.designation else None
    out.shift_name = emp.default_shift.name if emp.default_shift else None
    return out

@router.get("/{id}", response_model=EmployeeOut)
def get_employee(id: int, db: Session = Depends(get_db)):
    emp = db.query(Employee).filter(Employee.id == id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    out = EmployeeOut.from_orm(emp)
    out.department_name = emp.department.name if emp.department else None
    out.designation_title = emp.designation.title if emp.designation else None
    out.shift_name = emp.default_shift.name if emp.default_shift else None
    return out

@router.put("/{id}", response_model=EmployeeOut)
def update_employee(
    id: int,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    update_data = payload.dict(exclude_unset=True)
    for field, val in update_data.items():
        setattr(emp, field, val)

    db.add(AuditLog(
        username=current_user.username if current_user else "admin",
        action="UPDATE_EMPLOYEE",
        target_entity="EMPLOYEE",
        target_id=emp.employee_id,
        details=f"Updated employee fields: {list(update_data.keys())}"
    ))
    db.commit()
    db.refresh(emp)

    out = EmployeeOut.from_orm(emp)
    out.department_name = emp.department.name if emp.department else None
    out.designation_title = emp.designation.title if emp.designation else None
    out.shift_name = emp.default_shift.name if emp.default_shift else None
    return out

@router.delete("/{id}")
def delete_employee(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    emp_id_code = emp.employee_id
    # Cascade cleanup
    db.query(PayrollItem).filter(PayrollItem.employee_id == id).delete()
    db.query(LoanAdvance).filter(LoanAdvance.employee_id == id).delete()
    db.query(BonusRecord).filter(BonusRecord.employee_id == id).delete()
    db.query(LeaveApplication).filter(LeaveApplication.employee_id == id).delete()
    db.query(ShiftAssignment).filter(ShiftAssignment.employee_id == id).delete()
    db.query(WorkSession).filter(WorkSession.employee_id == id).delete()
    db.query(DailyWorkSummary).filter(DailyWorkSummary.employee_id == id).delete()
    db.query(AttendanceRecord).filter(AttendanceRecord.employee_id == id).delete()

    db.delete(emp)
    db.add(AuditLog(
        username=current_user.username if current_user else "admin",
        action="DELETE_EMPLOYEE",
        target_entity="EMPLOYEE",
        target_id=emp_id_code,
        details=f"Permanently removed employee {emp_id_code}"
    ))
    db.commit()
    return {"message": f"Employee {emp_id_code} successfully removed"}

# Departments & Designations endpoints
@router.get("/meta/departments", response_model=List[DepartmentOut])
def list_departments(db: Session = Depends(get_db)):
    return db.query(Department).filter(Department.is_active == True).order_by(Department.name.asc()).all()

@router.post("/meta/departments", response_model=DepartmentOut)
def create_department(payload: DepartmentCreate, db: Session = Depends(get_db)):
    existing = db.query(Department).filter(Department.code == payload.code.upper()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Department code already exists")
    dept = Department(name=payload.name, code=payload.code.upper(), description=payload.description)
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return dept

@router.get("/meta/designations", response_model=List[DesignationOut])
def list_designations(department_id: Optional[int] = Query(None), db: Session = Depends(get_db)):
    query = db.query(Designation).filter(Designation.is_active == True)
    if department_id:
        query = query.filter(Designation.department_id == department_id)
    return query.order_by(Designation.title.asc()).all()

