import os
import pytest
from backend.app.core.database import SessionLocal, Base, engine
from backend.app.services.seed_service import seed_database
from backend.app.services.excel_service import ExcelService
from backend.app.models.entities import ImportBatch, ImportRow

@pytest.fixture(scope="module")
def db_session():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_database(db)
    yield db
    db.close()

def test_parse_and_stage_valid_excel(db_session):
    filepath = "storage/sample_data/MillCore_Sample_Work_Register.xlsx"
    assert os.path.exists(filepath)

    with open(filepath, "rb") as f:
        contents = f.read()

    batch = ExcelService.parse_and_stage_excel(db_session, contents, "MillCore_Sample_Work_Register.xlsx")
    assert batch.total_rows == 6
    assert batch.valid_rows == 6
    assert batch.error_rows == 0
    assert batch.status == "VALIDATED"

    # Commit the batch
    inserted, recalculated = ExcelService.commit_staged_batch(db_session, batch.id)
    assert inserted >= 0
    assert recalculated > 0

    # Verify batch is now marked COMMITTED
    db_session.refresh(batch)
    assert batch.status == "COMMITTED"

def test_parse_and_stage_excel_with_errors(db_session):
    filepath = "storage/sample_data/MillCore_Sample_Import_With_Errors.xlsx"
    assert os.path.exists(filepath)

    with open(filepath, "rb") as f:
        contents = f.read()

    batch = ExcelService.parse_and_stage_excel(db_session, contents, "MillCore_Sample_Import_With_Errors.xlsx")
    assert batch.total_rows == 4
    assert batch.valid_rows == 1  # Only row 1 is valid
    assert batch.error_rows == 3  # Row 2 (SPN9999), Row 3 (invalid date), Row 4 (25:99)

    rows = db_session.query(ImportRow).filter(ImportRow.batch_id == batch.id).order_by(ImportRow.row_number.asc()).all()
    assert rows[0].is_valid is True
    assert rows[1].is_valid is False
    assert "not found" in rows[1].validation_message
    assert rows[2].is_valid is False
    assert "date" in rows[2].validation_message.lower()
    assert rows[3].is_valid is False
    assert "time" in rows[3].validation_message.lower()

