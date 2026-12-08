"""
One-off repair: make shift_assignments agree with the shift shown on the Employees page.
Employee record is treated as the master.  Dry run by default.

  python -m backend.repair_shift_drift          # show what would change
  python -m backend.repair_shift_drift --apply  # write the changes (back up hrms.db first)
"""
import sys
from datetime import date
from backend.app.core.database import SessionLocal
from backend.app.models.entities import Employee, ShiftAssignment, Shift
from backend.app.api.routes_roster import sync_shift_assignment

apply = "--apply" in sys.argv
db = SessionLocal()
today = date.today()
changes = 0
for emp in db.query(Employee).order_by(Employee.id):
    master = emp.shift_id or emp.default_shift_id
    cur = (db.query(ShiftAssignment)
           .filter(ShiftAssignment.employee_id == emp.id, ShiftAssignment.start_date <= today,
                   (ShiftAssignment.end_date.is_(None)) | (ShiftAssignment.end_date >= today))
           .order_by(ShiftAssignment.start_date.desc()).first())
    cur_id = cur.shift_id if cur else None
    if emp.shift_id != emp.default_shift_id and master:
        print(f"[{emp.employee_id}] shift_id={emp.shift_id} default_shift_id={emp.default_shift_id} -> {master}")
        emp.shift_id = emp.default_shift_id = master
        changes += 1
    if master and master != cur_id:
        name = lambda i: (db.get(Shift, i).name if i else "none")
        print(f"[{emp.employee_id}] {emp.name or emp.first_name}: roster has {name(cur_id)}, employee has {name(master)} -> use {name(master)}")
        sync_shift_assignment(db, emp.id, master, effective=today)
        changes += 1
print(f"\n{changes} change(s) {'applied' if apply else 'found (dry run)'}")
if apply: db.commit()
else: db.rollback()
