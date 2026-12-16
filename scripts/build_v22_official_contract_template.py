#!/usr/bin/env python3
"""
Build the Official LAK Education V2.2 Bilingual Legal Word Template (.template.docx)
for `ContractDocxEngineService` (`docxtemplater` + `injectSignaturesIntoDocxZip`):
- 100% single-run `{{tag}}` placeholders (zero Word XML run splitting)
- 100% verbatim V2.2 Dual-AI Legal Consensus clauses (6 Articles + Gross/Net & Tax A/B/C checkboxes + Annex 01 Cross-Border DPA)
- Dual Signature Anchors in BOTH Main Agreement AND Annex 01 DPA
- Anti-page-split `w:cantSplit` + `w:keepNext` locks & ISO/IEC 29500-3 clean OpenXML namespaces
"""
import os
import re
import zipfile
import xml.etree.ElementTree as ET
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

OUT_TEMPLATE_PATH = (
    "/Volumes/DATA/projects/ThiEducation/public/templates/"
    "Hop_Dong_Dich_Vu_Giang_Day_Online_Chuan_Luat_VN_2026_V2.2.template.docx"
)

NAVY = RGBColor(0x0F, 0x2B, 0x5B)
DARK_SLATE = RGBColor(0x1E, 0x29, 0x3B)
MUTED = RGBColor(0x47, 0x55, 0x69)
ACCENT = RGBColor(0x03, 0x69, 0xA1)


def set_cell_shading(cell, fill_hex: str):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=80, bottom=80, left=125, right=125):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for m, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{m}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def set_row_cant_split(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:cantSplit"))


def set_row_tbl_header(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:tblHeader"))


def set_table_borders(table, color="CBD5E1", sz="4"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f"</w:tblBorders>"
    )
    tblPr.append(borders)


def add_runs(p, segments, font_size=9.5, color=DARK_SLATE):
    for seg in segments:
        txt = seg[0]
        bold = seg[1] if len(seg) > 1 else False
        italic = seg[2] if len(seg) > 2 else False
        col = seg[3] if len(seg) > 3 else color
        r = p.add_run(txt)
        r.font.name = "Times New Roman"
        r.font.size = Pt(font_size)
        r.bold = bold
        r.italic = italic
        if col:
            r.font.color.rgb = col


def fill_cell(cell, paragraphs_spec, font_size=9.5, bg_hex=None, keep_with_next=False, align_center=False):
    if bg_hex:
        set_cell_shading(cell, bg_hex)
    set_cell_margins(cell, top=80, bottom=80, left=125, right=125)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
    for idx, p_spec in enumerate(paragraphs_spec):
        p = cell.paragraphs[0] if idx == 0 else cell.add_paragraph()
        p.paragraph_format.space_before = Pt(1.5)
        p.paragraph_format.space_after = Pt(2.5)
        p.paragraph_format.line_spacing = 1.13
        if align_center:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if keep_with_next:
            p.paragraph_format.keep_with_next = True
        if isinstance(p_spec, str):
            add_runs(p, [(p_spec, False, False)], font_size=font_size)
        else:
            add_runs(p, p_spec, font_size=font_size)


def add_section_banner(table, vi_title: str, en_title: str):
    row = table.add_row()
    set_row_cant_split(row)
    fill_cell(row.cells[0], [[(vi_title, True, False, NAVY)]], font_size=9.5, bg_hex="E2E8F0", keep_with_next=True)
    fill_cell(row.cells[1], [[(en_title, True, False, NAVY)]], font_size=9.5, bg_hex="E2E8F0", keep_with_next=True)


def add_bilingual_row(table, vi_paras, en_paras, font_size=9.2, bg_hex=None, cant_split=True, align_center=False):
    row = table.add_row()
    if cant_split:
        set_row_cant_split(row)
    fill_cell(row.cells[0], vi_paras, font_size=font_size, bg_hex=bg_hex, align_center=align_center)
    fill_cell(row.cells[1], en_paras, font_size=font_size, bg_hex=bg_hex, align_center=align_center)


def build_template():
    doc = Document()

    for section in doc.sections:
        section.top_margin = Inches(0.55)
        section.bottom_margin = Inches(0.55)
        section.left_margin = Inches(0.5)
        section.right_margin = Inches(0.5)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(9.5)

    # Header Title
    p0 = doc.add_paragraph()
    p0.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p0.paragraph_format.space_after = Pt(2)
    add_runs(p0, [
        ("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM\n", True, False, NAVY),
        ("Độc lập – Tự do – Hạnh phúc", True, False, DARK_SLATE),
    ], font_size=10)

    p1 = doc.add_paragraph()
    p1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p1.paragraph_format.space_before = Pt(6)
    p1.paragraph_format.space_after = Pt(2)
    add_runs(p1, [
        ("HỢP ĐỒNG CUNG CẤP DỊCH VỤ GIẢNG DẠY TRỰC TUYẾN\n", True, False, NAVY),
        ("ONLINE TEACHING SERVICE AGREEMENT", True, False, NAVY),
    ], font_size=12.5)

    p2 = doc.add_paragraph()
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p2.paragraph_format.space_after = Pt(2)
    add_runs(p2, [("Số / No.: ", True, False, DARK_SLATE), ("{{contract_no}}", True, False, DARK_SLATE)], font_size=10)

    p3 = doc.add_paragraph()
    p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p3.paragraph_format.space_after = Pt(6)
    add_runs(p3, [(
        "(Phiên bản V2.2.1 — Chuẩn Luật Việt Nam 2026: Tích hợp Bảng chọn dấu tick Thuế TNCN & Gross/Net + Phụ lục 01 DPA)",
        False, True, MUTED
    )], font_size=8.5)

    # Main 2-column bilingual table
    tbl = doc.add_table(rows=1, cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl)

    hdr = tbl.rows[0]
    set_row_tbl_header(hdr)
    set_row_cant_split(hdr)
    fill_cell(hdr.cells[0], [[("TIẾNG VIỆT (VIETNAMESE)", True, False, RGBColor(0xFF, 0xFF, 0xFF))]], font_size=9.5, bg_hex="0F2B5B")
    fill_cell(hdr.cells[1], [[("TIẾNG ANH (ENGLISH)", True, False, RGBColor(0xFF, 0xFF, 0xFF))]], font_size=9.5, bg_hex="0F2B5B")

    # Legal Basis
    add_section_banner(tbl, "CĂN CỨ PHÁP LÝ & NGÀY KÝ", "LEGAL BASIS & EXECUTION DATE")
    add_bilingual_row(
        tbl,
        [
            [
                ("Hôm nay, ngày ", False),
                ("{{sign_day}}", True),
                (" tháng ", False),
                ("{{sign_month}}", True),
                (" năm ", False),
                ("{{sign_year}}", True),
                (", tại TP. Hồ Chí Minh, Việt Nam, chúng tôi gồm:", False),
            ],
            [("- Căn cứ Bộ luật Dân sự số 91/2015/QH13 và Luật Thương mại số 36/2005/QH11;", False)],
            [("- Căn cứ Luật Trọng tài thương mại số 54/2010/QH12;", False)],
            [("- Căn cứ Luật Giao dịch điện tử số 20/2023/QH15 và Nghị định 23/2025/NĐ-CP;", False)],
            [("- Căn cứ Luật Thuế TNCN số 109/2025/QH15 (sửa đổi bởi Luật 09/2026/QH16) và Nghị định 253/2026/NĐ-CP;", False)],
            [("- Căn cứ Luật Quản lý thuế số 108/2025/QH15, Thông tư 89/2026/TT-BTC và Thông tư 95/2026/TT-BTC;", False)],
            [("- Căn cứ Luật Thuế GTGT số 48/2024/QH15, Nghị định 181/2025/NĐ-CP và Thông tư 103/2014/TT-BTC;", False)],
            [("- Căn cứ Pháp lệnh Ngoại hối 2005 (sửa đổi 2013) và Thông tư 32/2013/TT-NHNN;", False)],
            [("- Căn cứ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP;", False)],
            [("- Căn cứ Nghị định 219/2025/NĐ-CP về người lao động nước ngoài làm việc tại Việt Nam;", False)],
            [
                ("- Căn cứ Hiệp định tránh đánh thuế hai lần giữa Chính phủ Việt Nam và Chính phủ Philippines, ", False),
                ("và các văn bản sửa đổi, bổ sung, thay thế có hiệu lực tại thời điểm thực hiện.", True),
            ],
        ],
        [
            [
                ("Today, on ", False),
                ("{{sign_date_en}}", True),
                (", in Ho Chi Minh City, Vietnam, we are:", False),
            ],
            [("- Pursuant to the Civil Code No. 91/2015/QH13 and Commercial Law No. 36/2005/QH11;", False)],
            [("- Pursuant to the Law on Commercial Arbitration No. 54/2010/QH12;", False)],
            [("- Pursuant to the Law on Electronic Transactions No. 20/2023/QH15 and Decree No. 23/2025/ND-CP;", False)],
            [("- Pursuant to the Law on Personal Income Tax No. 109/2025/QH15 (amended by Law 09/2026/QH16) and Decree 253/2026/ND-CP;", False)],
            [("- Pursuant to the Law on Tax Administration No. 108/2025/QH15, Circular 89/2026/TT-BTC, and Circular 95/2026/TT-BTC;", False)],
            [("- Pursuant to the Law on Value Added Tax No. 48/2024/QH15, Decree 181/2025/ND-CP, and Circular 103/2014/TT-BTC;", False)],
            [("- Pursuant to the Ordinance on Foreign Exchange 2005 (amended 2013) and Circular 32/2013/TT-NHNN;", False)],
            [("- Pursuant to the Law on Personal Data Protection No. 91/2025/QH15 and Decree 356/2025/ND-CP;", False)],
            [("- Pursuant to Decree No. 219/2025/ND-CP on foreign workers working in Vietnam;", False)],
            [
                ("- Pursuant to the Vietnam–Philippines Double Taxation Agreement, ", False),
                ("and all amending, supplementing, or replacing legislation in force at the time of performance.", True),
            ],
        ],
    )

    # Party A
    add_section_banner(tbl, "BÊN A: BÊN SỬ DỤNG DỊCH VỤ (CÔNG TY)", "PARTY A: THE CLIENT (COMPANY)")
    add_bilingual_row(
        tbl,
        [
            [("Tên Công ty: ", True), ("CÔNG TY CỔ PHẦN LAK EDUCATION", True)],
            [("Mã số thuế: ", True), ("0319234683", False)],
            [("Địa chỉ trụ sở: ", True), ("40 đường 6, Phường Phước Long, TP. Hồ Chí Minh, Việt Nam", False)],
            [("Đại diện bởi: ", True), ("{{party_a_rep_vi}}", True), (" — Chức vụ: Giám đốc (Người đại diện theo pháp luật)", False)],
            [("Email chính thức: ", True), ("lakvietnam@lakeducation.com   |   ", False), ("Điện thoại: ", True), ("0961557696", False)],
        ],
        [
            [("Company Name: ", True), ("LAK EDUCATION JOINT STOCK COMPANY", True)],
            [("Tax Code: ", True), ("0319234683", False)],
            [("Head Office: ", True), ("40 Street No. 6, Phuoc Long Ward, Ho Chi Minh City, Vietnam", False)],
            [("Represented by: ", True), ("{{party_a_rep_en}}", True), (" — Title: Director (Legal Representative)", False)],
            [("Official Email: ", True), ("lakvietnam@lakeducation.com   |   ", False), ("Phone: ", True), ("+84 961 557 696", False)],
        ],
    )

    # Party B
    add_section_banner(tbl, "BÊN B: BÊN CUNG CẤP DỊCH VỤ (GIÁO VIÊN)", "PARTY B: THE SERVICE PROVIDER (TEACHER)")
    add_bilingual_row(
        tbl,
        [
            [
                ("Họ và tên pháp lý: ", True),
                ("{{teacher_full_name}}", True),
                (" (Tên giảng dạy: ", False),
                ("{{teacher_teaching_name}}", False),
                (" — Mã: ", False),
                ("{{teacher_code}}", False),
                (")", False),
            ],
            [("Quốc tịch: ", True), ("{{nationality_vi}}", False)],
            [
                ("Số Hộ chiếu: ", True),
                ("{{passport_no}}", True),
                ("   Ngày cấp: ", True),
                ("{{passport_issue_date_vi}}", False),
                ("   Hết hạn: ", True),
                ("{{passport_expiry_date_vi}}", False),
            ],
            [("Mã số thuế (TIN) / BIR Form 2303 (nếu có): ", True), ("{{bir_2303_no_vi}}", False)],
            [("Địa chỉ cư trú tại nước sở tại: ", True), ("{{residential_address}}", False)],
            [("Chứng chỉ giảng dạy: ", True), ("{{teaching_certificate}}", False)],
            [
                ("Email chính thức: ", True),
                ("{{teacher_email}}", False),
                ("   |   Điện thoại: ", True),
                ("{{teacher_phone}}", False),
            ],
            [("Tài khoản ngân hàng nhận thù lao (SWIFT):", True)],
            [
                ("- Chủ tài khoản: ", False),
                ("{{bank_account_holder}}", True),
                ("   |   - Số tài khoản: ", False),
                ("{{bank_account_no}}", True),
            ],
            [
                ("- Ngân hàng & Chi nhánh: ", False),
                ("{{bank_name}}", False),
                ("   |   - Mã SWIFT/BIC: ", False),
                ("{{bank_swift_code}}", True),
            ],
        ],
        [
            [
                ("Legal Full Name: ", True),
                ("{{teacher_full_name}}", True),
                (" (Teaching Name: ", False),
                ("{{teacher_teaching_name}}", False),
                (" — ID: ", False),
                ("{{teacher_code}}", False),
                (")", False),
            ],
            [("Nationality: ", True), ("{{nationality_en}}", False)],
            [
                ("Passport No.: ", True),
                ("{{passport_no}}", True),
                ("   Issue Date: ", True),
                ("{{passport_issue_date_en}}", False),
                ("   Expiry: ", True),
                ("{{passport_expiry_date_en}}", False),
            ],
            [("Tax ID (TIN) / BIR Form 2303 (if any): ", True), ("{{bir_2303_no_en}}", False)],
            [("Residential Address Abroad: ", True), ("{{residential_address}}", False)],
            [("Teaching Certificate: ", True), ("{{teaching_certificate}}", False)],
            [
                ("Official Email: ", True),
                ("{{teacher_email}}", False),
                ("   |   Phone: ", True),
                ("{{teacher_phone}}", False),
            ],
            [("Bank Account for Fee Payment (SWIFT):", True)],
            [
                ("- Account Holder: ", False),
                ("{{bank_account_holder}}", True),
                ("   |   - Account No.: ", False),
                ("{{bank_account_no}}", True),
            ],
            [
                ("- Bank & Branch: ", False),
                ("{{bank_name}}", False),
                ("   |   - SWIFT/BIC: ", False),
                ("{{bank_swift_code}}", True),
            ],
        ],
    )

    # Article 1
    add_section_banner(tbl, "ĐIỀU 1. PHẠM VI DỊCH VỤ & BẢN CHẤT PHÁP LÝ", "ARTICLE 1. SCOPE OF SERVICES & LEGAL NATURE")
    add_bilingual_row(
        tbl,
        [
            [("1.1. Phạm vi dịch vụ giáo dục: ", True), ("Bên B cung cấp dịch vụ giảng dạy tiếng Anh trực tuyến tương tác theo chương trình giáo dục (qua Zoom và hệ thống học tập của Bên A) cho học viên của Bên A, bao gồm chuẩn bị bài giảng theo khung chương trình, trực tiếp giảng dạy theo lịch lớp đã thống nhất và đánh giá tiến độ học tập. Hợp đồng này không bao gồm dịch vụ tư vấn kinh doanh, chuyển giao bản quyền phần mềm hay cung ứng nhân sự.", False)],
            [("1.2. Địa điểm thực hiện & Không thuộc phạm vi cấp Giấy phép lao động: ", True), ("Bên B thực hiện toàn bộ dịch vụ từ xa ở nước ngoài, không nhập cảnh và không hiện diện làm việc trên lãnh thổ Việt Nam. Do đó, Bên B ", False), ("không thuộc phạm vi điều chỉnh của quy định cấp giấy phép lao động đối với người nước ngoài làm việc tại Việt Nam", True), (" theo Bộ luật Lao động 2019 và Nghị định 219/2025/NĐ-CP. Tình trạng cư trú thuế của Bên B được xác định theo quy định pháp luật thuế hiện hành trên cơ sở không hiện diện, không có nơi ở thường xuyên tại Việt Nam và Giấy chứng nhận cư trú thuế (nếu có).", False)],
            [("1.3. Quan hệ dịch vụ độc lập (3 bảo chứng độc lập): ", True), ("Hai bên xác lập quan hệ hợp đồng dịch vụ độc lập, không phải quan hệ lao động theo Khoản 1 Điều 13 Bộ luật Lao động 2019: (a) Bên B có quyền tự do nhận hoặc từ chối lời mời nhận lớp mới; (b) Hợp đồng không độc quyền — Bên B được tự do giảng dạy cho tổ chức/học viên khác ngoài phạm vi học viên của Bên A; (c) Bên B tự trang bị máy tính, Internet, tự chủ phương pháp truyền đạt trong khung mục tiêu học thuật và tự chịu trách nhiệm an sinh xã hội tại nước cư trú. Hệ thống Zoom/ERP chỉ dùng nghiệm thu khối lượng dịch vụ và bảo đảm chất lượng giáo dục, không phải công cụ chấm công hay kỷ luật lao động.", False)],
        ],
        [
            [("1.1. Scope of Educational Services: ", True), ("Party B provides interactive online English teaching services in accordance with the educational curriculum (via Zoom and Party A's LMS) for Party A's learners, including curriculum-aligned lesson preparation, live instruction per agreed schedules, and progress evaluations. This Agreement excludes business consultancy, software licensing, or manpower supply.", False)],
            [("1.2. Place of Performance & Work Permit Non-Applicability: ", True), ("Party B performs all services remotely from abroad, without entering or physically working in Vietnam. Accordingly, Party B ", False), ("falls outside the scope of Vietnam's work permit regulations for foreign workers working in Vietnam", True), (" under the Labor Code 2019 and Decree No. 219/2025/ND-CP. Party B's tax residency status shall be determined under applicable tax laws based on non-presence, absence of permanent residence in Vietnam, and tax residency certificates (if any).", False)],
            [("1.3. Independent Contractor Relationship (3 Safeguards): ", True), ("This Agreement establishes an independent service relationship, not an employment relationship under Clause 1, Article 13 of the Labor Code 2019: (a) Party B is free to accept or decline new class offers; (b) Non-exclusive — Party B may teach for other institutions/learners outside Party A's learners; (c) Party B provides their own computer and Internet, exercises teaching autonomy within academic goals, and handles their own social security abroad. Zoom/ERP tools serve solely for service acceptance and quality assurance, not employee timekeeping or labor discipline.", False)],
        ],
    )

    # Article 2 (Gross/Net Checkboxes)
    add_section_banner(tbl, "ĐIỀU 2. THÙ LAO, CƠ CHẾ GROSS/NET & THANH TOÁN SWIFT", "ARTICLE 2. SERVICE FEE, GROSS/NET BASIS & SWIFT PAYMENT")
    add_bilingual_row(
        tbl,
        [
            [
                ("2.1. Đơn giá thù lao: ", True),
                ("{{hourly_rate_vnd}}", True),
                (" VNĐ / giờ dạy thực tế hoàn thành", True),
                (" (tương đương ", False),
                ("{{session_rate_vnd}}", True),
                (" VNĐ / buổi ", False),
                ("{{session_hours}}", True),
                (" giờ). Đơn giá bằng VNĐ là căn cứ tính toán duy nhất của Hợp đồng.", False),
            ],
            [("Cơ chế đơn giá áp dụng (Đã đánh dấu ☑ vào 01 phương án thỏa thuận):", True, False, ACCENT)],
            [
                ("{{chk_fee_gross}}", True),
                ("  Đơn giá GROSS (đã bao gồm thuế TNCN tại Việt Nam): ", True),
                ("Nếu phát sinh nghĩa vụ thuế TNCN tại Việt Nam theo Điều 3, Bên A khấu trừ trực tiếp từ đơn giá này để nộp Ngân sách.", False),
            ],
            [
                ("{{chk_fee_net}}", True),
                ("  Đơn giá NET (không bao gồm thuế TNCN tại Việt Nam): ", True),
                ("Bên B nhận đủ 100% đơn giá trước phí ngân hàng nước ngoài; nếu phát sinh thuế TNCN tại Việt Nam theo Điều 3, Bên A tự quy đổi sang thu nhập có thuế (Gross-up) và chịu phần thuế nộp thay.", False),
            ],
        ],
        [
            [
                ("2.1. Service Fee Rate: ", True),
                ("{{hourly_rate_vnd}}", True),
                (" VND per completed teaching hour", True),
                (" (equivalent to ", False),
                ("{{session_rate_vnd}}", True),
                (" VND per ", False),
                ("{{session_hours}}", True),
                ("-hour session). The VND rate is the sole calculation currency of this Agreement.", False),
            ],
            [("Applicable Fee Basis (Marked ☑ on the single agreed option):", True, False, ACCENT)],
            [
                ("{{chk_fee_gross}}", True),
                ("  GROSS Rate (inclusive of Vietnamese PIT): ", True),
                ("If Vietnamese PIT applies under Article 3, Party A shall withhold it directly from this rate for remittance to the State Budget.", False),
            ],
            [
                ("{{chk_fee_net}}", True),
                ("  NET Rate (exclusive of Vietnamese PIT): ", True),
                ("Party B receives 100% of this rate prior to foreign bank fees; if Vietnamese PIT applies under Article 3, Party A shall gross up taxable income and bear the remitted tax.", False),
            ],
        ],
    )
    add_bilingual_row(
        tbl,
        [
            [("2.2. Nghiệm thu & Đề nghị thanh toán: ", True), ("Cuối mỗi tháng, Bên A lập Bảng tổng hợp giờ dạy từ Zoom Meeting Report và ERP gửi Bên B đối chiếu qua email chính thức trong 03 ngày làm việc. Bên B gửi xác nhận nghiệm thu kèm Đề nghị thanh toán (Invoice) làm căn cứ thanh toán, chuyển SWIFT và hạch toán thuế.", False)],
            [("2.3. Chuyển khoản quốc tế (SWIFT), Tỷ giá & Phí SHA: ", True), ("Bên A thanh toán từ ngày 05 đến ngày 10 tháng kế tiếp bằng chuyển khoản SWIFT bằng USD (Điều 6, Điều 7 Pháp lệnh Ngoại hối 2005 sửa đổi 2013 và Điều 3 TT 32/2013/TT-NHNN). Số tiền USD được quy đổi từ số tiền VNĐ thực trả sau thuế theo ", False), ("tỷ giá bán chuyển khoản USD thực tế của ngân hàng thương mại nơi Bên A lập lệnh chuyển tiền tại ngày giao dịch", True), (". Phí ngân hàng theo cơ chế SHA (phí tại VN do Bên A chịu; phí ngân hàng trung gian và ngân hàng nhận tại nước ngoài nếu có do Bên B chịu — số tiền sau thuế tại VN không đồng nghĩa số tiền thực nhận cuối cùng sau phí ngân hàng nước ngoài).", False)],
        ],
        [
            [("2.2. Monthly Acceptance & Invoice: ", True), ("At month-end, Party A compiles completed teaching hours from Zoom Meeting Reports and ERP records and emails Party B for verification within 03 working days. Party B returns confirmation with a Payment Request / Invoice for payment, SWIFT transfer, and tax accounting.", False)],
            [("2.3. SWIFT Remittance, Exchange Rate & SHA Fees: ", True), ("Party A remits payment between the 5th and 10th of the following month via SWIFT in USD (Articles 6–7, Ordinance on Foreign Exchange 2005 amended 2013; Article 3, Circular 32/2013/TT-NHNN). The USD amount is converted from the payable VND amount after tax at the ", False), ("actual USD TT selling rate of Party A's remitting commercial bank on the transaction date", True), (". Bank charges follow SHA terms (Vietnamese bank fees borne by Party A; intermediary/beneficiary bank fees abroad, if any, borne by Party B — after-tax amount in Vietnam does not guarantee the final credited amount after foreign bank charges).", False)],
        ],
    )

    # Article 3 (Tax Option Checkboxes A / B / C — split into clean rows for optimal Word pagination + PATCH 01 wording)
    add_section_banner(tbl, "ĐIỀU 3. XÁC ĐỊNH NGHĨA VỤ THUẾ TNCN (DẤU TICK), DTA & THUẾ GTGT", "ARTICLE 3. PIT DETERMINATION (CHECKBOX), DTA & VAT OBLIGATIONS")
    add_bilingual_row(
        tbl,
        [[("3.1. Phương án nghĩa vụ thuế TNCN tại thời điểm ký (Đã được bộ phận thuế/kế toán đối chiếu bản chất, nguồn thu nhập và chứng cứ hỗ trợ — đánh dấu ☑ vào DUY NHẤT 01 ô):", True, False, ACCENT)]],
        [[("3.1. Determined Vietnamese PIT Option at Signing (Verified by tax/accounting based on income nature, source, and supporting records — marked ☑ on ONLY ONE box):", True, False, ACCENT)]],
        bg_hex="F8FAFC",
    )
    add_bilingual_row(
        tbl,
        [[
            ("{{chk_tax_opt_a}}", True),
            ("  PHƯƠNG ÁN A — Không phát sinh khấu trừ TNCN (0% — Ngoài phạm vi chịu thuế nội địa hoặc Miễn thuế theo Điều 14 Hiệp định DTA Việt Nam – Philippines): ", True),
            ("Áp dụng khi khoản thu nhập được xác định không thuộc diện chịu thuế TNCN tại Việt Nam theo pháp luật nội địa, hoặc Bên B là đối tượng cư trú thuế tại Philippines thực hiện giảng dạy độc lập hoàn toàn ngoài Việt Nam (không có cơ sở cố định và không hiện diện tại VN từ 183 ngày trở lên trong bất kỳ giai đoạn 12 tháng nào bắt đầu hoặc kết thúc trong năm tài chính liên quan), cung cấp Giấy chứng nhận cư trú thuế (Certificate of Residency) hợp lệ đúng năm tính thuế & chứng cứ thực hiện dịch vụ từ xa để nộp cùng hồ sơ khai thuế lần đầu theo Luật QL Thuế 108/2025/QH15, TT 89/2026/TT-BTC (Điều 76, 78, khoản 2 Điều 99) và TT 95/2026/TT-BTC. Việc cơ quan thuế tiếp nhận hồ sơ không mặc nhiên là văn bản miễn thuế.", False),
        ]],
        [[
            ("{{chk_tax_opt_a}}", True),
            ("  OPTION A — 0% PIT Withholding (Out of Domestic PIT Scope or Exempt under Article 14, Vietnam–Philippines DTA): ", True),
            ("Applies where the income is determined not subject to Vietnamese PIT under domestic law, or where Party B is a Philippine tax resident performing independent teaching entirely outside Vietnam (no fixed base in Vietnam and not present in Vietnam for 183+ days in any 12-month period commencing or ending in the fiscal year concerned), providing a valid Certificate of Residency for the relevant tax year and remote performance proof for submission with the initial tax filing under Law 108/2025/QH15, Circular 89/2026/TT-BTC (Articles 76, 78, Clause 2 Article 99), and Circular 95/2026/TT-BTC. Tax authority receipt does not automatically constitute an exemption ruling.", False),
        ]],
        bg_hex="F8FAFC",
    )
    add_bilingual_row(
        tbl,
        [[
            ("{{chk_tax_opt_b}}", True),
            ("  PHƯƠNG ÁN B — Thu nhập kinh doanh dịch vụ của cá nhân không cư trú (Thuế suất 5% TNCN — Điều 20 Luật 109/2025/QH15, sửa đổi bởi Luật 09/2026/QH16): ", True),
            ("Áp dụng khi chưa áp dụng miễn thuế theo Hiệp định DTA và giao dịch đã được xác định thuộc diện thu nhập từ kinh doanh dịch vụ giảng dạy độc lập của cá nhân không cư trú tại Việt Nam (hồ sơ đăng ký hành nghề/thuế nước ngoài như BIR Form 2303/TIN và Invoice hàng tháng là chứng cứ hỗ trợ xác định tư cách kinh doanh, không phải công tắc tự động). Bên A thực hiện nghĩa vụ thuế 5% TNCN theo cơ chế Gross/Net tại Điều 2.1 và kê khai theo mẫu biểu hiện hành.", False),
        ]],
        [[
            ("{{chk_tax_opt_b}}", True),
            ("  OPTION B — Non-Resident Business Service Income (5% PIT Rate — Article 20, Law 109/2025/QH15 as amended by Law 09/2026/QH16): ", True),
            ("Applies where DTA exemption is not applied and the transaction is determined to constitute Vietnam-taxable non-resident independent business service income (foreign business/tax registration records such as BIR Form 2303/TIN and monthly Invoices serve as supporting evidence, not an automatic switch). Party A applies 5% PIT per the Gross/Net basis in Article 2.1 and files under applicable forms.", False),
        ]],
        bg_hex="F8FAFC",
    )
    add_bilingual_row(
        tbl,
        [[
            ("{{chk_tax_opt_c}}", True),
            ("  PHƯƠNG ÁN C — Thu nhập tiền công/thù lao chịu thuế tại Việt Nam (Thuế suất 20% TNCN — Điều 21 Luật 109/2025/QH15 & Điều 64 NĐ 253/2026/NĐ-CP): ", True),
            ("Áp dụng khi không áp dụng DTA và khoản thù lao đã được xác định thuộc diện thu nhập có tính chất tiền lương, tiền công của cá nhân không cư trú chịu thuế tại Việt Nam. Bên A thực hiện nghĩa vụ thuế 20% TNCN theo cơ chế Gross/Net tại Điều 2.1 và kê khai theo mẫu biểu hiện hành.", False),
        ]],
        [[
            ("{{chk_tax_opt_c}}", True),
            ("  OPTION C — Vietnam-Taxable Non-Resident Remuneration (20% PIT Rate — Article 21, Law 109/2025/QH15 & Article 64, Decree 253/2026/ND-CP): ", True),
            ("Applies where DTA relief is not applied and the fee is determined to constitute Vietnam-taxable employment/remuneration income of a non-resident individual. Party A applies 20% PIT per the Gross/Net basis in Article 2.1 and files under applicable forms.", False),
        ]],
        bg_hex="F8FAFC",
    )
    add_bilingual_row(
        tbl,
        [
            [("3.2. Nguyên tắc không khấu trừ trái luật, Điều chỉnh kỳ trước & Dự phòng Điều 15 DTA: ", True), ("Hồ sơ BIR Form 2303/TIN chỉ là chứng cứ hỗ trợ; việc thiếu BIR Form 2303 hoặc chưa đủ hồ sơ DTA không mặc nhiên làm phát sinh nghĩa vụ khấu trừ 20%, và việc có BIR Form 2303 không mặc nhiên áp dụng 5%. Trường hợp khoản thu nhập không thuộc phạm vi chịu thuế TNCN tại Việt Nam hoặc được miễn thuế theo Hiệp định DTA, Bên A thực hiện kê khai, thông báo và lưu trữ hồ sơ theo luật mà không khấu trừ thuế trái quy định. Khi có hồ sơ bổ sung hợp lệ hoặc xác định lại theo pháp luật, các bên phối hợp cập nhật phương án thuế cho kỳ tiếp theo hoặc thực hiện khai bổ sung, điều chỉnh, hoàn thuế cho các kỳ trước theo quy định của Luật Quản lý thuế. Trường hợp cơ quan có thẩm quyền xác định lại quan hệ là quan hệ lao động, nghĩa vụ thuế được xác định lại theo pháp luật hiện hành và Điều 15 Hiệp định DTA nếu đủ điều kiện. Với phụ lục thưởng/thù lao Net, Bên A quy đổi Gross-up theo luật định.", False)],
            [("3.3. Thuế GTGT & Trách nhiệm pháp định: ", True), ("Hai bên định hướng dịch vụ giảng dạy theo chương trình giáo dục thuộc đối tượng không chịu thuế GTGT theo Khoản 13 Điều 5 Luật Thuế GTGT 48/2024/QH15 và Nghị định 181/2025/NĐ-CP. Trường hợp theo quy định pháp luật áp dụng, dịch vụ thuộc đối tượng chịu thuế GTGT tại Việt Nam (Thông tư 103/2014/TT-BTC), ", False), ("Bên A có trách nhiệm chủ động xác định, kê khai và nộp đúng thời hạn; khoản thuế GTGT phát sinh do Bên A chịu ngoài đơn giá dịch vụ", True), (". Hai bên phối hợp khai bổ sung, nộp thuế hoặc hoàn thuế khi có căn cứ. Tiền phạt, tiền chậm nộp do lỗi của bên nào thì bên đó chịu trách nhiệm tương ứng; thỏa thuận phân bổ này không làm thay đổi trách nhiệm pháp định của người nộp thuế đối với cơ quan nhà nước.", False)],
            [("3.4. Chứng từ thuế: ", True), ("Khi Bên B yêu cầu, Bên A cung cấp bản sao Chứng từ khấu trừ thuế TNCN / Giấy nộp tiền Ngân sách để Bên B đối trừ thuế tại nước cư trú.", False)],
        ],
        [
            [("3.2. Lawful Withholding, Prior-Period Adjustment & Article 15 DTA Fallback: ", True), ("BIR Form 2303/TIN records serve solely as supporting evidence; absence of BIR Form 2303 or incomplete DTA dossiers does not automatically trigger 20% withholding, nor does holding BIR Form 2303 automatically mandate 5%. Where income is outside Vietnamese PIT scope or exempt under the DTA, Party A shall handle statutory filings, notifications, and record-keeping without unlawful withholding. Upon valid supplemental documentation or statutory redetermination, both Parties shall cooperate to update the tax option prospectively or perform supplemental filings, prior-period adjustments, or tax refund claims under the Law on Tax Administration. Should competent authorities reclassify the relationship as employment, tax obligations shall be reassessed under applicable law and Article 15 of the DTA if eligible. For any addendum providing for net-of-tax bonuses or service fees, Party A shall gross up taxable income per law.", False)],
            [("3.3. VAT & Statutory Liability: ", True), ("Both Parties intend curriculum-based teaching services to be not subject to Vietnamese VAT under Clause 13, Article 5 of VAT Law 48/2024/QH15 and Decree 181/2025/ND-CP. Where applicable law requires Vietnamese VAT (Circular 103/2014/TT-BTC), ", False), ("Party A shall proactively assess, declare, and remit such VAT on time, bearing the VAT cost in addition to the service fee", True), (". Both Parties shall cooperate on supplemental filings or refunds. Any penalties or late payment interest caused by a Party's fault shall be borne by that Party; such internal allocation does not alter statutory taxpayer liabilities toward state authorities.", False)],
            [("3.4. Tax Receipts: ", True), ("Upon Party B's request, Party A shall provide copies of Vietnamese PIT withholding certificates / payment receipts for tax credit claims in Party B's country of residence.", False)],
        ],
    )

    # Article 4
    add_section_banner(tbl, "ĐIỀU 4. DỮ LIỆU TRẺ EM, SỞ HỮU TRÍ TUỆ, CHỐNG LÔI KÉO & PHẠT VI PHẠM", "ARTICLE 4. CHILD DATA, IP, NON-SOLICITATION & PENALTIES")
    add_bilingual_row(
        tbl,
        [
            [("4.1. Bảo vệ dữ liệu cá nhân trẻ em: ", True), ("Hai bên tuân thủ nghiêm ngặt Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, Nghị định 356/2025/NĐ-CP và ", False), ("Phụ lục 01 (DPA)", True), (" đính kèm không tách rời Hợp đồng này. Nghiêm cấm Bên B quay phim, chụp ảnh màn hình, đăng tải hình ảnh/giọng nói học viên lên mạng xã hội hoặc nạp dữ liệu học viên vào công cụ AI hay dịch vụ bên thứ ba chưa được Bên A phê duyệt bằng văn bản.", False)],
            [("4.2. Sở hữu trí tuệ (Điều 19, 20, 39 Luật SHTT): ", True), ("Toàn bộ giáo trình, học liệu và video ghi hình lớp học do Bên A cung cấp hoặc đặt hàng tạo ra thuộc quyền tài sản của Bên A (quyền nhân thân của tác giả được tôn trọng theo Điều 19 Luật SHTT). Giáo trình, phương pháp và tài liệu thuộc sở hữu có trước của Bên B vẫn thuộc quyền sở hữu của Bên B.", False)],
            [("4.3. Chống lôi kéo có giới hạn: ", True), ("Trong thời hạn Hợp đồng và 06 tháng sau khi chấm dứt, Bên B không được trao đổi thông tin liên lạc cá nhân, lôi kéo hoặc nhận dạy riêng đối với ", False), ("các học viên do Bên A giới thiệu và Bên B trực tiếp giảng dạy", True), (". Điều khoản này không hạn chế quyền giảng dạy tự do của Bên B với các tổ chức hoặc học viên khác.", False)],
            [("4.4. Phạt vi phạm & Bồi thường thiệt hại: ", True), ("Bên vi phạm nghĩa vụ Hợp đồng phải chịu khoản phạt bằng ", False), ("8% giá trị phần nghĩa vụ hợp đồng bị vi phạm", True), (" (Điều 301 Luật Thương mại 36/2005/QH11 & Điều 418 BLDS 2015), trừ trường hợp pháp luật áp dụng quy định mức thấp hơn hoặc không cho phép áp dụng phạt vi phạm. Ngoài khoản phạt vi phạm, bên vi phạm có trách nhiệm bồi thường toàn bộ thiệt hại thực tế có chứng cứ theo quy định pháp luật (Điều 302–305 Luật Thương mại / Điều 419 BLDS 2015).", False)],
        ],
        [
            [("4.1. Child Personal Data Protection: ", True), ("Both Parties strictly comply with the Law on Personal Data Protection No. 91/2025/QH15, Decree No. 356/2025/ND-CP, and ", False), ("Annex 01 (DPA)", True), (" attached as an integral part hereof. Party B is strictly prohibited from recording, screenshotting, posting learners' images/voices on social media, or inputting learner data into AI tools or third-party services not approved in writing by Party A.", False)],
            [("4.2. Intellectual Property (Articles 19, 20, 39, IP Law): ", True), ("For all curricula, teaching materials, and official class recordings supplied or commissioned by Party A, the economic rights thereto belong to Party A (author's moral rights respected under Article 19 of the IP Law). Pre-existing teaching materials and methodologies owned by Party B remain Party B's property.", False)],
            [("4.3. Narrow Non-Solicitation: ", True), ("During the term and for 06 months thereafter, Party B shall not exchange personal contact details, solicit, or privately teach ", False), ("learners introduced by Party A and directly taught by Party B", True), (". This clause does not restrict Party B's freedom to teach for other organizations or unrelated learners.", False)],
            [("4.4. Contractual Penalty & Damages: ", True), ("The breaching Party shall pay a contractual penalty of ", False), ("8% of the value of the breached contractual obligation", True), (" (Article 301 Commercial Law 36/2005/QH11 & Article 418 Civil Code 2015), unless applicable law prescribes a lower cap or prohibits penalties. In addition, the breaching Party shall compensate for all proven actual damages under applicable law (Articles 302–305 Commercial Law / Article 419 Civil Code 2015).", False)],
        ],
    )

    # Article 5
    add_section_banner(tbl, "ĐIỀU 5. HIỆU LỰC & CHẤM DỨT HỢP ĐỒNG", "ARTICLE 5. TERM & TERMINATION")
    add_bilingual_row(
        tbl,
        [
            [
                ("5.1. Thời hạn: ", True),
                ("Hợp đồng có hiệu lực ", False),
                ("{{term_months}}", True),
                (" tháng (từ ngày ", False),
                ("{{start_date_vi}}", True),
                (" đến hết ngày ", False),
                ("{{end_date_vi}}", True),
                (") và có thể gia hạn bằng phụ lục hoặc email xác nhận của hai bên.", False),
            ],
            [("5.2. Chấm dứt trước hạn & Chấm dứt ngay lập tức: ", True), ("Mỗi bên có quyền chấm dứt Hợp đồng trước hạn bằng thông báo qua email chính thức trước ít nhất 15 ngày. Bên A có quyền ", False), ("chấm dứt Hợp đồng ngay lập tức", True), (" (không cần báo trước 15 ngày) nếu Bên B xâm hại trẻ em, vi phạm nghiêm trọng bảo mật dữ liệu cá nhân, gian lận hồ sơ định danh/bằng cấp hoặc tự ý nhờ người khác dạy thay. Bên A vẫn thanh toán đủ thù lao cho các giờ dạy hợp lệ đã hoàn thành và nghiệm thu.", False)],
        ],
        [
            [
                ("5.1. Term: ", True),
                ("This Agreement is valid for ", False),
                ("{{term_months}}", True),
                (" months (from ", False),
                ("{{start_date_en}}", True),
                (" through ", False),
                ("{{end_date_en}}", True),
                (") and may be renewed by written addendum or mutual email confirmation.", False),
            ],
            [("5.2. Early & Immediate Termination: ", True), ("Either Party may terminate early with at least 15 days' prior notice via official email. Party A may ", False), ("terminate immediately", True), (" (without 15 days' notice) upon child endangerment, material data privacy breach, identity/credential fraud, or unauthorized teacher substitution. Party A shall settle fees for valid completed and accepted teaching hours.", False)],
        ],
    )

    # Article 6
    add_section_banner(tbl, "ĐIỀU 6. GIAO KẾT ĐIỆN TỬ, TRỌNG TÀI VIAC & NGÔN NGỮ ƯU TIÊN", "ARTICLE 6. E-EXECUTION, VIAC ARBITRATION & PREVAILING LANGUAGE")
    add_bilingual_row(
        tbl,
        [
            [
                ("6.1. Phương thức giao kết & Xác thực chữ ký điện tử (Luật GDĐT 20/2023/QH15 & NĐ 23/2025/NĐ-CP): ", True),
                ("Hai bên tự nguyện thỏa thuận Hợp đồng và Phụ lục đính kèm có thể được giao kết theo một trong ba phương thức hợp pháp sau: (i) Bản giấy ký tươi và đóng dấu; hoặc (ii) Bản điện tử có gắn Chữ ký số công ty (CA) hợp lệ của Bên A; hoặc (iii) ", False),
                ("Giao kết điện tử qua Hệ thống ERP định danh của Bên A", True),
                (" theo Điều 8–11 và Điều 22 Luật Giao dịch điện tử 20/2023/QH15 (sử dụng tài khoản đăng nhập xác thực của người có thẩm quyền hai bên, chữ ký điện tử hiển thị của Bên A và Bên B, đối chiếu bản sao Hộ chiếu, liên kết email chính thức ", False),
                ("{{teacher_email}}", True),
                (", đồng thời lưu giữ bất biến audit trail gồm Actor ID, thời điểm ký có múi giờ, phiên bản mẫu, mã băm Snapshot SHA-256 và mã băm Tệp .docx SHA-256). Hai bên ghi nhận rõ chữ ký điện tử nội bộ trên ERP là phương thức xác nhận giao dịch điện tử theo thỏa thuận, không đánh đồng với chữ ký số chứng thực công cộng CA trừ khi tệp phát hành được ký số mật mã bằng chứng thư số CA hợp lệ. Mọi thay đổi email chính thức phải thông báo trước bằng văn bản.", False),
            ],
            [("6.2. Luật điều chỉnh & Trọng tài VIAC (Luật Trọng tài thương mại 54/2010/QH12): ", True), ("Hợp đồng được điều chỉnh bởi ", False), ("pháp luật Việt Nam", True), (". Mọi tranh chấp thuộc thẩm quyền trọng tài thương mại sẽ được giải quyết tại ", False), ("Trung tâm Trọng tài Quốc tế Việt Nam (VIAC)", True), (" theo Quy tắc tố tụng trọng tài VIAC. Số lượng trọng tài viên: 01; Địa điểm: TP. Hồ Chí Minh, Việt Nam; Ngôn ngữ trọng tài: Tiếng Anh. Tranh chấp không thuộc thẩm quyền trọng tài theo luật định được giải quyết tại Tòa án có thẩm quyền.", False)],
            [("6.3. Ngôn ngữ ưu tiên: ", True), ("Hợp đồng lập thành 02 bản song ngữ Việt – Anh. Bên B xác nhận đã đọc, hiểu và chấp thuận cả hai bản trước khi ký. Trường hợp có khác biệt về cách hiểu, ", False), ("bản Tiếng Việt sẽ được ưu tiên áp dụng", True), (".", False)],
        ],
        [
            [
                ("6.1. Execution Modes & Electronic Signature Verification (Law 20/2023/QH15 & Decree 23/2025/ND-CP): ", True),
                ("Both Parties voluntarily agree that this Agreement and its Annexes may be validly executed via any of three lawful methods: (i) Wet-ink paper originals with corporate seal; or (ii) Electronic document signed with Party A's valid corporate Digital Signature (CA); or (iii) ", False),
                ("Electronic execution via Party A's authenticated ERP platform", True),
                (" pursuant to Articles 8–11 and Article 22 of the Law on Electronic Transactions 2023 (using authenticated accounts of authorized signatories, visual electronic signatures of Party A and Party B, Passport copy verification, official email linkage ", False),
                ("{{teacher_email}}", True),
                (", and immutable audit trails capturing Actor ID, timezone-qualified timestamp, template version, Snapshot SHA-256 hash, and issued .docx file SHA-256 hash). Both Parties explicitly acknowledge that internal ERP electronic execution constitutes an agreed electronic confirmation method and is distinct from a public CA cryptographic digital signature unless the issued file is additionally signed with a valid CA digital certificate. Any change of official email requires prior written notice.", False),
            ],
            [("6.2. Governing Law & VIAC Arbitration (Law 54/2010/QH12): ", True), ("This Agreement is governed by ", False), ("Vietnamese law", True), (". Any dispute within commercial arbitration jurisdiction shall be resolved at the ", False), ("Vietnam International Arbitration Centre (VIAC)", True), (" under VIAC Rules. Number of arbitrators: 01; Seat: Ho Chi Minh City, Vietnam; Language: English. Disputes outside statutory arbitration jurisdiction shall be resolved by a competent Court.", False)],
            [("6.3. Prevailing Language: ", True), ("Made in 02 bilingual Vietnamese–English originals. Party B confirms having read, understood, and accepted both versions prior to signing. In case of discrepancy, ", False), ("the Vietnamese version shall prevail", True), (".", False)],
        ],
    )

    # Main Contract Signature Block (with real PNG anchors!)
    add_section_banner(tbl, "ĐẠI DIỆN BÊN A / PARTY A", "ĐẠI DIỆN BÊN B / PARTY B")
    add_bilingual_row(
        tbl,
        [
            [("(Ký số công ty, ký điện tử qua Hệ thống LAK ERP hoặc ký tươi & đóng dấu)", False, True, MUTED)],
            [("{{party_a_signature_slot}}", False)],
            [("{{party_a_signed_stamp}}", False, True, MUTED)],
            [("{{party_a_rep_sign_name}}", True)],
            [("Giám đốc / Director — CÔNG TY CỔ PHẦN LAK EDUCATION", False)],
        ],
        [
            [("(Ký điện tử qua Hệ thống LAK ERP hoặc ký tươi khớp Hộ chiếu / E-Sign via LAK ERP or Wet Signature)", False, True, MUTED)],
            [("{{party_b_signature_slot}}", False)],
            [("{{party_b_signed_stamp}}", False, True, MUTED)],
            [("{{teacher_signature_name}}", True)],
            [("Giáo viên / Service Provider (", False), ("{{teacher_teaching_name}}", False), (" — ", False), ("{{teacher_code}}", False), (")", False)],
        ],
        align_center=True,
    )

    # Page break for Annex 01 (DPA)
    doc.add_page_break()
    pa = doc.add_paragraph()
    pa.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pa.paragraph_format.space_after = Pt(4)
    add_runs(pa, [
        ("PHỤ LỤC 01: THỎA THUẬN XỬ LÝ & BẢO VỆ DỮ LIỆU CÁ NHÂN XUYÊN BIÊN GIỚI (DPA)\n", True, False, NAVY),
        ("ANNEX 01: CROSS-BORDER PERSONAL DATA PROCESSING AGREEMENT (DPA)\n", True, False, NAVY),
        ("(Đính kèm không tách rời Hợp đồng số ", False, True, MUTED),
        ("{{contract_no}}", True, True, MUTED),
        (" — Tuân thủ Luật 91/2025/QH15 & Nghị định 356/2025/NĐ-CP)", False, True, MUTED),
    ], font_size=9.5)

    dpa_tbl = doc.add_table(rows=1, cols=2)
    dpa_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    dpa_tbl.autofit = False
    set_table_borders(dpa_tbl)
    set_row_tbl_header(dpa_tbl.rows[0])
    set_row_cant_split(dpa_tbl.rows[0])
    fill_cell(dpa_tbl.rows[0].cells[0], [[("TIẾNG VIỆT (VIETNAMESE)", True, False, RGBColor(0xFF, 0xFF, 0xFF))]], font_size=9.5, bg_hex="0F2B5B")
    fill_cell(dpa_tbl.rows[0].cells[1], [[("TIẾNG ANH (ENGLISH)", True, False, RGBColor(0xFF, 0xFF, 0xFF))]], font_size=9.5, bg_hex="0F2B5B")

    dpa_rows = [
        (
            [("1. Vai trò pháp lý các bên (Luật 91/2025/QH15): ", True), ("Bên A là ", False), ("Bên Kiểm soát và xử lý dữ liệu cá nhân", True), (". Bên B là ", False), ("Bên Xử lý dữ liệu cá nhân thực hiện theo chỉ dẫn được ghi nhận bằng văn bản/hệ thống của Bên A", True), (", chỉ được xử lý dữ liệu học viên duy nhất cho mục đích giảng dạy theo Hợp đồng.", False)],
            [("1. Statutory Data Roles (Law 91/2025/QH15): ", True), ("Party A acts as the ", False), ("Personal Data Controller and Processor", True), (". Party B acts as a ", False), ("Personal Data Processor acting on Party A's documented instructions", True), (", processing learner data solely for teaching under this Agreement.", False)],
        ),
        (
            [("2. Phạm vi dữ liệu trẻ em & Sự đồng ý (Điều 9, Điều 24 Luật 91/2025): ", True), ("Dữ liệu được phép truy cập: họ tên hiển thị, hình ảnh/giọng nói trực tiếp trên Zoom và kết quả đánh giá học tập trên ERP. Bên A bảo đảm đã thông báo và có sự đồng ý hợp lệ của người đại diện theo pháp luật của học viên (và sự đồng ý kép của trẻ từ đủ 7 tuổi trở lên đối với trường hợp công bố, tiết lộ thông tin đời sống riêng tư, bí mật cá nhân theo khoản 2 Điều 24).", False)],
            [("2. Child Data Scope & Consent (Articles 9, 24 Law 91/2025): ", True), ("Authorized data: display name, live Zoom audio/video, and ERP learning evaluations. Party A warrants valid parental/legal guardian consent (and dual consent of children aged 7+ where disclosing private life or personal secrets under Clause 2, Article 24).", False)],
        ),
        (
            [("3. Chuyển dữ liệu xuyên biên giới & 02 Hồ sơ Đánh giá tác động độc lập (Điều 20–22 Luật 91/2025; Điều 17–19 NĐ 356/2025): ", True), ("Việc Bên B truy cập Zoom/ERP từ nước ngoài là hoạt động chuyển dữ liệu cá nhân xuyên biên giới. Bên B phối hợp cung cấp thông tin để Bên A lập, nộp và cập nhật khi có thay đổi đối với 02 hồ sơ độc lập: (a) Hồ sơ Đánh giá tác động xử lý DLCN (nộp trong 60 ngày kể từ ngày đầu tiên xử lý dữ liệu); (b) Hồ sơ Đánh giá tác động chuyển DLCN xuyên biên giới (nộp trong 60 ngày kể từ ngày đầu tiên chuyển dữ liệu — không tính lại từ ngày ký Hợp đồng nếu đã xử lý/chuyển trước đó). Hai bên phối hợp tuân thủ Đạo luật Bảo vệ dữ liệu Philippines (Data Privacy Act 2012 — Republic Act No. 10173).", False)],
            [("3. Cross-Border Transfer & Dual Impact Assessments (Articles 20–22 Law 91/2025; Articles 17–19 Decree 356/2025): ", True), ("Party B's remote access to Zoom/ERP from abroad constitutes cross-border personal data transfer. Party B shall cooperate for Party A's submission and statutory updates of two separate assessments: (a) Data Processing Impact Assessment (within 60 days from first processing); (b) Cross-Border Transfer Impact Assessment (within 60 days from first transfer — not reset by signing date if already commenced). Both Parties cooperate to comply with the Philippine Data Privacy Act of 2012 (Republic Act No. 10173).", False)],
        ),
        (
            [("4. Kiểm soát kỹ thuật, An toàn thông tin & Cấm AI: ", True), ("Bên B bắt buộc bật xác thực đa yếu tố (MFA), đặt mật khẩu mạnh, tuân thủ phân quyền tối thiểu, chỉ sử dụng nền tảng được Bên A phê duyệt (Zoom & ERP chính thức). Nghiêm cấm: (a) nạp dữ liệu/hình ảnh/giọng nói học viên vào ChatGPT, công cụ AI hoặc dịch vụ bên thứ ba chưa được Bên A phê duyệt bằng văn bản; (b) dùng chung tài khoản, chuyển tiếp dữ liệu hoặc tự ý nhờ người dạy thay.", False)],
            [("4. Technical Security & AI Prohibition: ", True), ("Party B must enable Multi-Factor Authentication (MFA), enforce strong device security, follow least-privilege access, and use only Party A-approved platforms (official Zoom & ERP). Strictly prohibited: (a) inputting learner data/audio/video into ChatGPT, AI tools, or third-party services not approved in writing by Party A; (b) sharing accounts, forwarding data, or unauthorized substitution.", False)],
        ),
        (
            [("5. Thông báo sự cố (12 giờ nội bộ / 72 giờ luật định — Khoản 1 Điều 23 Luật 91/2025): ", True), ("Khi phát hiện truy cập trái phép hoặc sự cố dữ liệu học viên, Bên B phải thông báo ngay cho Bên A trong tối đa ", False), ("12 giờ", True), (" để Bên A kịp thực hiện nghĩa vụ thông báo cơ quan chuyên trách trong hạn 72 giờ đối với các trường hợp thuộc diện phải thông báo theo Khoản 1 Điều 23 Luật 91/2025/QH15.", False)],
            [("5. Incident Notification (12h Internal / 72h Statutory — Clause 1, Article 23 Law 91/2025): ", True), ("Upon discovering unauthorized access or a learner data incident, Party B shall notify Party A within ", False), ("12 hours", True), (" so Party A can meet the 72-hour regulatory notification deadline where statutorily required under Clause 1, Article 23 of Law 91/2025/QH15.", False)],
        ),
        (
            [("6. Kiểm tra tuân thủ, Hỗ trợ chủ thể dữ liệu & Xóa dữ liệu toàn diện: ", True), ("Bên A có quyền kiểm tra việc tuân thủ DPA của Bên B. Bên B hỗ trợ Bên A thực hiện yêu cầu của phụ huynh/chủ thể dữ liệu. Khi chấm dứt Hợp đồng, Bên A thu hồi ngay quyền truy cập hệ thống; Bên B có nghĩa vụ xác nhận bằng văn bản trong vòng 07 ngày đã xóa vĩnh viễn mọi dữ liệu học viên trên ", False), ("thiết bị cá nhân, hộp thư email, bộ nhớ đám mây (cloud), bản sao lưu và tài khoản cá nhân", True), (" (trừ nghĩa vụ lưu giữ bắt buộc theo luật). Nghĩa vụ bảo mật tiếp tục có hiệu lực vô thời hạn sau khi chấm dứt Hợp đồng.", False)],
            [("6. Audit Right, Data Subject Requests & Full Data Deletion: ", True), ("Party A may audit Party B's DPA compliance. Party B shall assist with parental/data subject requests. Upon termination, Party A immediately revokes system access; Party B shall confirm in writing within 07 days the permanent deletion of all learner data across ", False), ("personal devices, email accounts, cloud storage, backups, and personal accounts", True), (" (except as required by law). Confidentiality obligations survive termination indefinitely.", False)],
        ),
    ]
    for vi, en in dpa_rows:
        add_bilingual_row(dpa_tbl, [vi], [en], font_size=8.9)

    # Dedicated Signature Block for Annex 01 (DPA) — ALSO gets real PNG signature anchors!
    add_section_banner(dpa_tbl, "XÁC NHẬN PHỤ LỤC 01 (DPA) — BÊN A / PARTY A", "ANNEX 01 (DPA) ACKNOWLEDGEMENT — BÊN B / PARTY B")
    add_bilingual_row(
        dpa_tbl,
        [
            [("(Ký số công ty, ký điện tử qua Hệ thống LAK ERP hoặc ký tươi & đóng dấu)", False, True, MUTED)],
            [("{{party_a_signature_slot}}", False)],
            [("{{party_a_signed_stamp}}", False, True, MUTED)],
            [("{{party_a_rep_sign_name}}", True), (" — Giám đốc LAK Education", False)],
        ],
        [
            [("(Ký điện tử qua Hệ thống LAK ERP hoặc ký tươi khớp Hộ chiếu / E-Sign via LAK ERP or Wet Signature)", False, True, MUTED)],
            [("{{party_b_signature_slot}}", False)],
            [("{{party_b_signed_stamp}}", False, True, MUTED)],
            [("{{teacher_signature_name}}", True), (" — ", False), ("{{teacher_teaching_name}}", False), (" (", False), ("{{teacher_code}}", False), (")", False)],
        ],
        font_size=9.0,
        align_center=True,
    )

    for t in (tbl, dpa_tbl):
        for row in t.rows:
            row.cells[0].width = Inches(3.75)
            row.cells[1].width = Inches(3.75)

    os.makedirs(os.path.dirname(OUT_TEMPLATE_PATH), exist_ok=True)
    doc.save(OUT_TEMPLATE_PATH)

    # Strict Verification:
    # 1) Every XML / rels parses cleanly
    # 2) Every mc:Ignorable prefix (if present) is declared on <w:document>
    # 3) Zero `[___]`, zero `……`, zero split `{{` across runs!
    with zipfile.ZipFile(OUT_TEMPLATE_PATH, "r") as z:
        for xf in z.namelist():
            if xf.endswith(".xml") or xf.endswith(".rels"):
                ET.fromstring(z.read(xf))
        doc_xml = z.read("word/document.xml").decode("utf-8")

    root = ET.fromstring(doc_xml)
    mc_attr = [v for k, v in root.attrib.items() if k.endswith("Ignorable")]
    if mc_attr:
        for pfx in mc_attr[0].split():
            assert f"xmlns:{pfx}=" in doc_xml[:3500], f"Missing xmlns:{pfx} declaration!"

    assert "[___]" not in doc_xml, "Leftover [___] bracket found!"
    assert "……" not in doc_xml, "Leftover dotted blank found!"

    # Verify every {{tag}} is inside a SINGLE <w:t> run (zero split tags)
    t_contents = re.findall(r"<w:t(?:\s[^>]*)?>([\s\S]*?)</w:t>", doc_xml)
    tags = set()
    for tc in t_contents:
        found = re.findall(r"\{\{([a-zA-Z0-9_]+)\}\}", tc)
        for tg in found:
            tags.add(tg)
        stripped = re.sub(r"\{\{[a-zA-Z0-9_]+\}\}", "", tc)
        assert "{{" not in stripped and "}}" not in stripped, f"Split brace in <w:t>: {tc}"

    print(f"SUCCESS: Built & verified {OUT_TEMPLATE_PATH} ({os.path.getsize(OUT_TEMPLATE_PATH)} bytes)")
    print(f"Verified {len(tags)} single-run tags:", sorted(tags))


if __name__ == "__main__":
    build_template()
