import json
from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import ImportBatch, ImportRow, AuditLog
from backend.app.schemas.schemas import ImportBatchOut, ImportPreviewRow
from backend.app.services.excel_service import ExcelService
from backend.app.services.hours_sheet_service import generate_attendance_template
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/excel", tags=["Excel Integration"])

@router.get("/template/work-register")
def download_template():
    buf = ExcelService.generate_work_register_template()
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=MillCore_Work_Register_Template.xlsx"}
    )

@router.get("/template/attendance")
def download_attendance_template_excel(
    start_date: Optional[str] = Query(None),
    days: int = Query(7, ge=1, le=31),
    db: Session = Depends(get_db)
):
    """
    Downloads an Excel attendance template pre-filled with active workers' ID and Name,
    and date column headers (e.g. 22/10/26, 23/10/26...).
    """
    buf = generate_attendance_template(db, start_date_str=start_date, num_days=days)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=MillCore_Attendance_Template.xlsx"}
    )

@router.post("/upload", response_model=ImportBatchOut)
async def upload_excel_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    if not (file.filename.endswith(".xlsx") or file.filename.endswith(".xls") or file.filename.endswith(".csv")):
        raise HTTPException(
            status_code=400,
            detail="Only .xlsx, .xls, and .csv spreadsheet files are supported."
        )

    contents = await file.read()
    try:
        batch = ExcelService.parse_and_stage_excel(db, contents, file.filename)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse file: {str(e)}")

    # Fetch preview rows
    rows = db.query(ImportRow).filter(ImportRow.batch_id == batch.id).limit(100).all()
    preview = [
        ImportPreviewRow(
            row_number=r.row_number,
            data=json.loads(r.raw_data),
            is_valid=r.is_valid,
            validation_message=r.validation_message
        ) for r in rows
    ]

    return ImportBatchOut(
        id=batch.id,
        file_name=batch.file_name,
        import_type=batch.import_type,
        status=batch.status,
        total_rows=batch.total_rows,
        valid_rows=batch.valid_rows,
        error_rows=batch.error_rows,
        created_at=batch.created_at,
        preview_rows=preview
    )

@router.get("/batches/{batch_id}", response_model=ImportBatchOut)
def get_import_batch(batch_id: int, db: Session = Depends(get_db)):
    batch = db.query(ImportBatch).filter(ImportBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import batch not found")

    rows = db.query(ImportRow).filter(ImportRow.batch_id == batch.id).all()
    preview = [
        ImportPreviewRow(
            row_number=r.row_number,
            data=json.loads(r.raw_data),
            is_valid=r.is_valid,
            validation_message=r.validation_message
        ) for r in rows
    ]

    return ImportBatchOut(
        id=batch.id,
        file_name=batch.file_name,
        import_type=batch.import_type,
        status=batch.status,
        total_rows=batch.total_rows,
        valid_rows=batch.valid_rows,
        error_rows=batch.error_rows,
        created_at=batch.created_at,
        preview_rows=preview
    )

@router.post("/batches/{batch_id}/commit")
def commit_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    try:
        inserted, recalculated = ExcelService.commit_staged_batch(db, batch_id)
        db.add(AuditLog(
            username=current_user.username if current_user else "admin",
            action="COMMIT_EXCEL_IMPORT",
            target_entity="IMPORT_BATCH",
            target_id=str(batch_id),
            details=f"Committed {inserted} sessions, recalculated {recalculated} daily employee summaries."
        ))
        db.commit()
        return {
            "message": "Batch successfully committed to live work registers",
            "inserted_sessions": inserted,
            "recalculated_days": recalculated
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/export/work-register")
def export_work_register(
    target_date: Optional[date] = Query(None),
    db: Session = Depends(get_db)
):
    buf = ExcelService.export_daily_work_register(db, target_date)
    date_str = target_date.strftime("%Y%m%d") if target_date else "all"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=MillCore_Work_Register_{date_str}.xlsx"}
    )

