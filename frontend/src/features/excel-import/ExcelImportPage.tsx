import React, { useState } from 'react';
import {
  FileSpreadsheet, Upload, Download, CheckCircle, AlertTriangle,
  ArrowRight, RefreshCw, FileText, Check, Database
} from 'lucide-react';
import { api } from '../../services/api';
import { ImportBatch } from '../../types';

export const ExcelImportPage: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [batch, setBatch] = useState<ImportBatch | null>(null);
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<{ inserted_sessions: number; recalculated_days: number } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
      setBatch(null);
      setCommitResult(null);
    }
  };

  const handleUploadAndStage = async () => {
    if (!selectedFile) return;
    try {
      setIsUploading(true);
      const res = await api.uploadExcelFile(selectedFile);
      setBatch(res);
      setCommitResult(null);
    } catch (err: any) {
      alert(`Excel upload error: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleCommit = async () => {
    if (!batch) return;
    try {
      setIsCommitting(true);
      const res = await api.commitImportBatch(batch.id);
      setCommitResult({
        inserted_sessions: res.inserted_sessions,
        recalculated_days: res.recalculated_days
      });
      // Reload batch
      const updated = await api.getImportBatch(batch.id);
      setBatch(updated);
    } catch (err: any) {
      alert(`Commit error: ${err.message}`);
    } finally {
      setIsCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro Header Card */}
      <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-800">Excel Import & Staging Engine</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Import spinning mill work registers and rosters from spreadsheet files (.xlsx, .csv).
            Rows are verified against master employee IDs and shift timing formats before committing to production.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={api.getAttendanceTemplateUrl()}
            download="MillCore_Attendance_Template.xlsx"
            className="flex items-center gap-2 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            <Download className="w-4 h-4 text-blue-600" />
            <span>Download Attendance Template (Workers & Dates)</span>
          </a>

          <a
            href={api.getExcelTemplateUrl()}
            download="MillCore_Work_Register_Template.xlsx"
            className="flex items-center gap-2 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Download Work Register Template</span>
          </a>

          <a
            href={api.getWorkRegisterExportUrl()}
            download="MillCore_Work_Register_Export.xlsx"
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>Export Live Registers</span>
          </a>
        </div>
      </div>

      {/* Staged Pipeline Flow */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center flex-shrink-0">
            1
          </div>
          <div>
            <div className="font-bold text-slate-800">Upload File</div>
            <div className="text-[11px] text-slate-500">Select .xlsx / .csv</div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center flex-shrink-0">
            2
          </div>
          <div>
            <div className="font-bold text-slate-800">Column Mapping</div>
            <div className="text-[11px] text-slate-500">Auto-identifies headers</div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center flex-shrink-0">
            3
          </div>
          <div>
            <div className="font-bold text-slate-800">Pre-Commit Validation</div>
            <div className="text-[11px] text-slate-500">Flags missing/invalid rows</div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center flex-shrink-0">
            4
          </div>
          <div>
            <div className="font-bold text-slate-800">Live Commit</div>
            <div className="text-[11px] text-slate-500">Calculates durations & attendance</div>
          </div>
        </div>
      </div>

      {/* Upload Box */}
      <div className="bg-white p-6 rounded-xl border border-dashed border-slate-300 hover:border-blue-400 transition-colors text-center">
        <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
          <Upload className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-bold text-slate-800">Upload Mill Workbook</h4>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Choose a spinning mill work register or attendance sheet. Rows will be previewed below before committing.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <label className="cursor-pointer px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200">
            <span>{selectedFile ? selectedFile.name : 'Choose Spreadsheet File'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <button
            onClick={handleUploadAndStage}
            disabled={!selectedFile || isUploading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
          >
            {isUploading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Parsing & Validating...</span>
              </>
            ) : (
              <>
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Stage & Validate Rows</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Batch Preview & Staging Table */}
      {batch && (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Batch Status Bar */}
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/60">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-700" />
                <span className="font-bold text-slate-800 text-sm">{batch.file_name}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  batch.status === 'COMMITTED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {batch.status}
                </span>
              </div>
              <div className="flex items-center gap-4 mt-1.5 text-xs text-slate-500">
                <span>Total: <b>{batch.total_rows}</b> rows</span>
                <span className="text-emerald-600 font-semibold">Valid: <b>{batch.valid_rows}</b></span>
                <span className="text-rose-600 font-semibold">Errors: <b>{batch.error_rows}</b></span>
              </div>
            </div>

            {batch.status !== 'COMMITTED' ? (
              <button
                onClick={handleCommit}
                disabled={batch.valid_rows === 0 || isCommitting}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
              >
                {isCommitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Committing to Database...</span>
                  </>
                ) : (
                  <>
                    <Database className="w-3.5 h-3.5" />
                    <span>Commit {batch.valid_rows} Valid Rows to Live Register</span>
                  </>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>Batch Successfully Committed to Live Work Register</span>
              </div>
            )}
          </div>

          {commitResult && (
            <div className="p-4 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between text-xs text-emerald-800">
              <span>
                Committed <b>{commitResult.inserted_sessions}</b> work sessions and recalculated <b>{commitResult.recalculated_days}</b> daily employee summary registers!
              </span>
              <a href="/work-register" className="font-bold underline text-emerald-900">
                View in Work Register &rarr;
              </a>
            </div>
          )}

          {/* Staged Rows Table */}
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3">Row #</th>
                  <th className="px-4 py-3">Validation</th>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Work Date</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Session Type</th>
                  <th className="px-4 py-3">Times</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {batch.preview_rows.map((row) => (
                  <tr
                    key={row.row_number}
                    className={row.is_valid ? 'hover:bg-slate-50' : 'bg-rose-50/40 hover:bg-rose-50'}
                  >
                    <td className="px-4 py-2.5 text-slate-500 font-sans">{row.row_number}</td>
                    <td className="px-4 py-2.5 font-sans">
                      {row.is_valid ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold flex items-center gap-1 w-max">
                          <Check className="w-3 h-3" /> Valid
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold flex items-center gap-1 w-max" title={row.validation_message}>
                          <AlertTriangle className="w-3 h-3" /> {row.validation_message}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-800">{row.data.employee_id || '-'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{row.data.work_date || '-'}</td>
                    <td className="px-4 py-2.5">{row.data.shift_code || 'A'}</td>
                    <td className="px-4 py-2.5 font-sans">{row.data.session_type || 'REGULAR_SHIFT'}</td>
                    <td className="px-4 py-2.5">{row.data.start_time} - {row.data.end_time}</td>
                    <td className="px-4 py-2.5 font-sans text-slate-500">{row.data.remarks || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
