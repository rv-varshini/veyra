import io
from datetime import date
from typing import Optional
from sqlalchemy.orm import Session
from reportlab.lib.pagesizes import letter, A4
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from backend.app.models.entities import PayrollItem, PayrollRun, Employee, DailyWorkSummary

class ReportService:

    @classmethod
    def generate_payslip_pdf(cls, db: Session, payroll_item_id: int) -> io.BytesIO:
        """
        Generates an enterprise-grade PDF payslip for a spinning mill employee.
        """
        item = db.query(PayrollItem).filter(PayrollItem.id == payroll_item_id).first()
        if not item:
            raise ValueError("Payroll record not found")

        emp = item.employee
        run = item.payroll_run

        buf = io.BytesIO()
        doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=30, leftMargin=30, topMargin=30, bottomMargin=30)
        story = []
        styles = getSampleStyleSheet()

        title_style = ParagraphStyle(
            'TitleStyle',
            parent=styles['Heading1'],
            fontName='Helvetica-Bold',
            fontSize=16,
            textColor=colors.HexColor('#1E3A8A'),
            alignment=1, # Center
            spaceAfter=4
        )

        sub_style = ParagraphStyle(
            'SubStyle',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=10,
            textColor=colors.HexColor('#4B5563'),
            alignment=1,
            spaceAfter=15
        )

        header_cell_style = ParagraphStyle(
            'HCell',
            fontName='Helvetica-Bold',
            fontSize=9,
            textColor=colors.HexColor('#1F2937')
        )
        val_cell_style = ParagraphStyle(
            'VCell',
            fontName='Helvetica',
            fontSize=9,
            textColor=colors.HexColor('#374151')
        )

        story.append(Paragraph("MILLCORE SPINNING MILLS PVT LTD", title_style))
        story.append(Paragraph(f"PAYSLIP FOR THE MONTH OF: <b>{run.month_year}</b>", sub_style))
        story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#CBD5E1"), spaceAfter=15))

        # Employee Details Grid
        dept_name = emp.department.name if emp.department else "Spinning"
        desig_title = emp.designation.title if emp.designation else "Worker"

        emp_table_data = [
            [
                Paragraph("<b>Employee ID:</b>", header_cell_style), Paragraph(emp.employee_id, val_cell_style),
                Paragraph("<b>Full Name:</b>", header_cell_style), Paragraph(f"{emp.first_name} {emp.last_name}", val_cell_style)
            ],
            [
                Paragraph("<b>Department:</b>", header_cell_style), Paragraph(dept_name, val_cell_style),
                Paragraph("<b>Designation:</b>", header_cell_style), Paragraph(desig_title, val_cell_style)
            ],
            [
                Paragraph("<b>Payable Days:</b>", header_cell_style), Paragraph(str(item.payable_days), val_cell_style),
                Paragraph("<b>Payment Mode:</b>", header_cell_style), Paragraph(emp.payment_method or "Bank Transfer", val_cell_style)
            ],
            [
                Paragraph("<b>Regular Hours:</b>", header_cell_style), Paragraph(f"{item.regular_hours} hrs", val_cell_style),
                Paragraph("<b>Extra Shift Hours:</b>", header_cell_style), Paragraph(f"{item.extra_shift_hours} hrs", val_cell_style)
            ],
            [
                Paragraph("<b>Overtime Hours:</b>", header_cell_style), Paragraph(f"{item.overtime_hours} hrs", val_cell_style),
                Paragraph("<b>Bank A/c:</b>", header_cell_style), Paragraph(emp.bank_account_number or "N/A", val_cell_style)
            ]
        ]

        emp_table = Table(emp_table_data, colWidths=[100, 160, 110, 160])
        emp_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0')),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ]))
        story.append(emp_table)
        story.append(Spacer(1, 15))

        # Earnings & Deductions Table
        pay_table_data = [
            [
                Paragraph("<b>EARNINGS</b>", header_cell_style),
                Paragraph("<b>AMOUNT (INR)</b>", header_cell_style),
                Paragraph("<b>DEDUCTIONS</b>", header_cell_style),
                Paragraph("<b>AMOUNT (INR)</b>", header_cell_style)
            ],
            [
                Paragraph("Basic Wages", val_cell_style),
                Paragraph(f"{item.basic_wage:.2f}", val_cell_style),
                Paragraph("Advance / Loan Recovery", val_cell_style),
                Paragraph(f"{item.advance_deduction:.2f}", val_cell_style)
            ],
            [
                Paragraph("HRA & Allowances", val_cell_style),
                Paragraph(f"{item.allowances:.2f}", val_cell_style),
                Paragraph("Provident Fund (PF)", val_cell_style),
                Paragraph(f"{item.pf_deduction:.2f}", val_cell_style)
            ],
            [
                Paragraph("Extra Shift Wages", val_cell_style),
                Paragraph(f"{item.extra_shift_pay:.2f}", val_cell_style),
                Paragraph("ESI Contribution", val_cell_style),
                Paragraph(f"{item.esi_deduction:.2f}", val_cell_style)
            ],
            [
                Paragraph("Approved Overtime", val_cell_style),
                Paragraph(f"{item.overtime_pay:.2f}", val_cell_style),
                Paragraph("Other Deductions", val_cell_style),
                Paragraph(f"{item.other_deductions:.2f}", val_cell_style)
            ],
            [
                Paragraph("Bonus & Incentives", val_cell_style),
                Paragraph(f"{item.bonus_pay:.2f}", val_cell_style),
                Paragraph("-", val_cell_style),
                Paragraph("-", val_cell_style)
            ],
            [
                Paragraph("<b>GROSS EARNINGS</b>", header_cell_style),
                Paragraph(f"<b>INR {item.gross_earnings:.2f}</b>", header_cell_style),
                Paragraph("<b>TOTAL DEDUCTIONS</b>", header_cell_style),
                Paragraph(f"<b>INR {item.total_deductions:.2f}</b>", header_cell_style)
            ]
        ]

        pay_table = Table(pay_table_data, colWidths=[160, 105, 160, 105])
        pay_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#EEF2FF')),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
            ('BACKGROUND', (0,-1), (-1,-1), colors.HexColor('#F1F5F9')),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ]))
        story.append(pay_table)
        story.append(Spacer(1, 15))

        # Net Pay Box
        net_box_data = [[
            Paragraph("<b>NET PAYABLE AMOUNT:</b>", header_cell_style),
            Paragraph(f"<font size=12 color='#1E3A8A'><b>INR {item.net_salary:,.2f}</b></font>", header_cell_style)
        ]]
        net_table = Table(net_box_data, colWidths=[200, 330])
        net_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#ECFDF5')),
            ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#10B981')),
            ('TOPPADDING', (0,0), (-1,-1), 8),
            ('BOTTOMPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(net_table)
        story.append(Spacer(1, 30))

        # Signatures
        sig_data = [
            [
                Paragraph("__________________________<br/><b>Employee Signature</b>", sub_style),
                Paragraph("__________________________<br/><b>Authorised Signatory / HR</b>", sub_style)
            ]
        ]
        sig_table = Table(sig_data, colWidths=[265, 265])
        story.append(sig_table)

        doc.build(story)
        buf.seek(0)
        return buf

