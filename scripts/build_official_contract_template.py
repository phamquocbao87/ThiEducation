#!/usr/bin/env python3
"""
Convert docs/contract-templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.docx
into public/templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.template.docx
with clean single-run {{tag}} placeholders while preserving 100% of original Word styles,
OpenXML root namespaces (ISO/IEC 29500-3 mc:Ignorable clean for MS Word Desktop),
table widths, borders, fonts, and bilingual two-column layout.
"""
import copy
import os
import re
import zipfile
import xml.etree.ElementTree as ET

W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
MC_NS = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
XML_NS = 'http://www.w3.org/XML/1998/namespace'

ALL_WORD_NAMESPACES = {
    'wpc': 'http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas',
    'cx': 'http://schemas.microsoft.com/office/drawing/2014/chartex',
    'mc': MC_NS,
    'aink': 'http://schemas.microsoft.com/office/drawing/2016/ink',
    'am3d': 'http://schemas.microsoft.com/office/drawing/2017/model3d',
    'o': 'urn:schemas-microsoft-com:office:office',
    'oel': 'http://schemas.microsoft.com/office/2019/extlst',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'm': 'http://schemas.openxmlformats.org/officeDocument/2006/math',
    'v': 'urn:schemas-microsoft-com:vml',
    'wp14': 'http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing',
    'wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    'w10': 'urn:schemas-microsoft-com:office:word',
    'w': W_NS,
    'w14': 'http://schemas.microsoft.com/office/word/2010/wordml',
    'w15': 'http://schemas.microsoft.com/office/word/2012/wordml',
    'w16cex': 'http://schemas.microsoft.com/office/word/2018/wordml/cex',
    'w16cid': 'http://schemas.microsoft.com/office/word/2016/wordml/cid',
    'w16': 'http://schemas.microsoft.com/office/word/2018/wordml',
    'w16sdtdh': 'http://schemas.microsoft.com/office/word/2020/wordml/sdtdatahash',
    'w16se': 'http://schemas.microsoft.com/office/word/2015/wordml/symex',
    'wpg': 'http://schemas.microsoft.com/office/word/2010/wordprocessingGroup',
    'wpi': 'http://schemas.microsoft.com/office/word/2010/wordprocessingInk',
    'wne': 'http://schemas.microsoft.com/office/word/2006/wordml',
    'wps': 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'pic': 'http://schemas.openxmlformats.org/drawingml/2006/picture',
}

SRC_DOCX = '/Volumes/DATA/projects/ThiEducation/docs/contract-templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.docx'
OUT_DOCX = '/Volumes/DATA/projects/ThiEducation/public/templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.template.docx'


def set_paragraph_runs(p_el, segments, base_rpr=None):
    ppr = p_el.find(f'{{{W_NS}}}pPr')
    if base_rpr is None:
        first_r = p_el.find(f'{{{W_NS}}}r')
        if first_r is not None:
            base_rpr = first_r.find(f'{{{W_NS}}}rPr')

    for child in list(p_el):
        if child is not ppr:
            p_el.remove(child)

    for item in segments:
        text = item[0]
        bold = item[1] if len(item) > 1 else False
        italic = item[2] if len(item) > 2 else False
        sz = item[3] if len(item) > 3 else None
        color = item[4] if len(item) > 4 else None

        r_el = ET.SubElement(p_el, f'{{{W_NS}}}r')
        rpr = copy.deepcopy(base_rpr) if base_rpr is not None else ET.Element(f'{{{W_NS}}}rPr')

        for tag_name in ('b', 'bCs', 'i', 'iCs', 'color'):
            old = rpr.find(f'{{{W_NS}}}{tag_name}')
            if old is not None:
                rpr.remove(old)
        if sz is not None:
            for tag_name in ('sz', 'szCs'):
                old = rpr.find(f'{{{W_NS}}}{tag_name}')
                if old is not None:
                    rpr.remove(old)
                el = ET.SubElement(rpr, f'{{{W_NS}}}{tag_name}')
                el.set(f'{{{W_NS}}}val', str(sz))

        if bold:
            ET.SubElement(rpr, f'{{{W_NS}}}b')
            ET.SubElement(rpr, f'{{{W_NS}}}bCs')
        if italic:
            ET.SubElement(rpr, f'{{{W_NS}}}i')
            ET.SubElement(rpr, f'{{{W_NS}}}iCs')
        if color:
            c_el = ET.SubElement(rpr, f'{{{W_NS}}}color')
            c_el.set(f'{{{W_NS}}}val', color)

        r_el.append(rpr)
        t_el = ET.SubElement(r_el, f'{{{W_NS}}}t')
        if text.startswith(' ') or text.endswith(' '):
            t_el.set(f'{{{XML_NS}}}space', 'preserve')
        t_el.text = text


def sanitize_ignorable_namespaces(xml_str: str) -> str:
    """Ensure every prefix listed in mc:Ignorable is explicitly declared on <w:document>."""
    m_root = re.search(r'<w:document\b([^>]*)>', xml_str)
    if not m_root:
        return xml_str
    attrs = m_root.group(1)
    declared = set(re.findall(r'xmlns:([a-zA-Z0-9_]+)=', attrs))
    m_ign = re.search(r'([a-zA-Z0-9_]+:Ignorable)="([^"]*)"', attrs)
    if not m_ign:
        return xml_str
    ign_attr_name, ign_val = m_ign.group(1), m_ign.group(2)
    extra_xmlns = []
    kept_prefixes = []
    for pfx in ign_val.split():
        if pfx in declared:
            kept_prefixes.append(pfx)
        elif pfx in ALL_WORD_NAMESPACES:
            extra_xmlns.append(f'xmlns:{pfx}="{ALL_WORD_NAMESPACES[pfx]}"')
            kept_prefixes.append(pfx)
    new_attrs = attrs.replace(f'{ign_attr_name}="{ign_val}"', f'{ign_attr_name}="{" ".join(kept_prefixes)}"')
    if extra_xmlns:
        new_attrs = new_attrs + ' ' + ' '.join(extra_xmlns)
    return xml_str[:m_root.start()] + f'<w:document{new_attrs}>' + xml_str[m_root.end():]


def build_template():
    os.makedirs(os.path.dirname(OUT_DOCX), exist_ok=True)
    for pfx, uri in ALL_WORD_NAMESPACES.items():
        ET.register_namespace(pfx, uri)

    with zipfile.ZipFile(SRC_DOCX, 'r') as zin:
        doc_xml_bytes = zin.read('word/document.xml')
        root = ET.fromstring(doc_xml_bytes)
        body = root.find(f'{{{W_NS}}}body')
        body_children = list(body)

        set_paragraph_runs(body_children[2], [('Số / No.: {{contract_no}}', True, False, None, None)])

        tbl = next(ch for ch in body_children if ch.tag == f'{{{W_NS}}}tbl')
        rows = tbl.findall(f'{{{W_NS}}}tr')

        def cell_paragraphs(row_idx_1based, col_idx_1based):
            tr = rows[row_idx_1based - 1]
            tc = tr.findall(f'{{{W_NS}}}tc')[col_idx_1based - 1]
            return tc.findall(f'{{{W_NS}}}p')

        r2_c1 = cell_paragraphs(2, 1)
        set_paragraph_runs(r2_c1[1], [
            ('Hôm nay, ngày {{sign_day}} tháng {{sign_month}} năm {{sign_year}}, tại TP. Hồ Chí Minh, Việt Nam, chúng tôi gồm:', False, False, 21, None)
        ])
        r2_c2 = cell_paragraphs(2, 2)
        set_paragraph_runs(r2_c2[1], [
            ('Today, on {{sign_date_en}}, in Ho Chi Minh City, Vietnam, we are:', False, False, 21, None)
        ])

        r3_c1 = cell_paragraphs(3, 1)
        set_paragraph_runs(r3_c1[4], [('Đại diện bởi: {{party_a_rep_vi}}', True, False, 21, None)])
        r3_c2 = cell_paragraphs(3, 2)
        set_paragraph_runs(r3_c2[4], [('Represented by: {{party_a_rep_en}}', True, False, 21, None)])

        r4_c1 = cell_paragraphs(4, 1)
        set_paragraph_runs(r4_c1[1], [('Họ và tên: ', True, False, 21, None), ('{{teacher_full_name}}', False, False, 21, None)])
        set_paragraph_runs(r4_c1[2], [('Quốc tịch: ', True, False, 21, None), ('{{nationality_vi}}', False, False, 21, None)])
        set_paragraph_runs(r4_c1[3], [
            ('Số Hộ chiếu: ', True, False, 21, None),
            ('{{passport_no}}   ', False, False, 21, None),
            ('Ngày cấp: ', True, False, 21, None),
            ('{{passport_issue_date_vi}}', False, False, 21, None),
        ])
        set_paragraph_runs(r4_c1[4], [
            ('Mã số thuế / Đăng ký hành nghề (BIR Form 2303 - nếu có): ', True, False, 21, None),
            ('{{bir_2303_no_vi}}', False, False, 21, None),
        ])
        set_paragraph_runs(r4_c1[5], [('Địa chỉ cư trú tại: ', True, False, 21, None), ('{{residential_address}}', False, False, 21, None)])
        set_paragraph_runs(r4_c1[6], [('Chứng chỉ giảng dạy (TESOL/TEFL): ', True, False, 21, None), ('{{teaching_certificate}}', False, False, 21, None)])
        set_paragraph_runs(r4_c1[8], [('- Chủ tài khoản: ', False, False, 21, None), ('{{bank_account_holder}}', True, False, 21, None)])
        set_paragraph_runs(r4_c1[9], [('- Số tài khoản: ', False, False, 21, None), ('{{bank_account_no}}', True, False, 21, None)])
        set_paragraph_runs(r4_c1[10], [('- Tên Ngân hàng: ', False, False, 21, None), ('{{bank_name}}', False, False, 21, None)])
        set_paragraph_runs(r4_c1[11], [('- Mã SWIFT/BIC: ', False, False, 21, None), ('{{bank_swift_code}}', True, False, 21, None)])

        r4_c2 = cell_paragraphs(4, 2)
        set_paragraph_runs(r4_c2[1], [('Full Name: ', True, False, 21, None), ('{{teacher_full_name}}', False, False, 21, None)])
        set_paragraph_runs(r4_c2[2], [('Nationality: ', True, False, 21, None), ('{{nationality_en}}', False, False, 21, None)])
        set_paragraph_runs(r4_c2[3], [
            ('Passport No.: ', True, False, 21, None),
            ('{{passport_no}}   ', False, False, 21, None),
            ('Issue Date: ', True, False, 21, None),
            ('{{passport_issue_date_en}}', False, False, 21, None),
        ])
        set_paragraph_runs(r4_c2[4], [
            ('Tax ID / Registration No. (BIR Form 2303 - if any): ', True, False, 21, None),
            ('{{bir_2303_no_en}}', False, False, 21, None),
        ])
        set_paragraph_runs(r4_c2[5], [('Residential Address: ', True, False, 21, None), ('{{residential_address}}', False, False, 21, None)])
        set_paragraph_runs(r4_c2[6], [('Teaching Certificate (TESOL/TEFL): ', True, False, 21, None), ('{{teaching_certificate}}', False, False, 21, None)])
        set_paragraph_runs(r4_c2[8], [('- Account Holder: ', False, False, 21, None), ('{{bank_account_holder}}', True, False, 21, None)])
        set_paragraph_runs(r4_c2[9], [('- Account Number: ', False, False, 21, None), ('{{bank_account_no}}', True, False, 21, None)])
        set_paragraph_runs(r4_c2[10], [('- Bank Name: ', False, False, 21, None), ('{{bank_name}}', False, False, 21, None)])
        set_paragraph_runs(r4_c2[11], [('- SWIFT/BIC Code: ', False, False, 21, None), ('{{bank_swift_code}}', True, False, 21, None)])

        r6_c1 = cell_paragraphs(6, 1)
        set_paragraph_runs(r6_c1[1], [
            ('2.1. Đơn giá thù lao (Mức Gross trước thuế): ', False, False, 21, None),
            ('{{hourly_rate_vnd}} VNĐ (tương đương {{hourly_rate_usd}} USD)', True, False, 21, None),
            (' / giờ dạy thực tế hoàn thành.', False, False, 21, None),
        ])
        r6_c2 = cell_paragraphs(6, 2)
        set_paragraph_runs(r6_c2[1], [
            ('2.1. Service Fee Rate (Gross before tax): ', False, False, 21, None),
            ('{{hourly_rate_vnd}} VND (equivalent to {{hourly_rate_usd}} USD)', True, False, 21, None),
            (' per completed teaching hour.', False, False, 21, None),
        ])

        r9_c1 = cell_paragraphs(9, 1)
        set_paragraph_runs(r9_c1[1], [
            ('5.1. Hợp đồng có hiệu lực {{term_months}} tháng kể từ ngày ký. Mỗi bên có quyền chấm dứt hợp đồng trước hạn bằng cách thông báo bằng văn bản/email trước ít nhất 15 ngày.', False, False, 21, None)
        ])
        r9_c2 = cell_paragraphs(9, 2)
        set_paragraph_runs(r9_c2[1], [
            ("5.1. This Agreement is valid for {{term_months}} months from the signing date. Either Party may terminate this Agreement early by giving at least 15 days' prior written/email notice.", False, False, 21, None)
        ])

        r10_c1 = cell_paragraphs(10, 1)
        set_paragraph_runs(r10_c1[2], [('{{party_a_signature_slot}}', False, False, 21, None)])
        set_paragraph_runs(r10_c1[3], [('{{party_a_signed_stamp}}', False, True, 17, '475569')])
        set_paragraph_runs(r10_c1[5], [('{{party_a_rep_sign_name}}', True, False, 21, None)])

        r10_c2 = cell_paragraphs(10, 2)
        set_paragraph_runs(r10_c2[2], [('{{party_b_signature_slot}}', False, False, 21, None)])
        set_paragraph_runs(r10_c2[3], [('{{party_b_signed_stamp}}', False, True, 17, '475569')])
        set_paragraph_runs(r10_c2[5], [('{{teacher_signature_name}}', True, False, 21, None)])

        raw_xml_str = ET.tostring(root, encoding='unicode')
        fixed_xml_str = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + sanitize_ignorable_namespaces(raw_xml_str)

        with zipfile.ZipFile(OUT_DOCX, 'w', zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                if item.filename == 'word/document.xml':
                    zout.writestr(item, fixed_xml_str.encode('utf-8'))
                else:
                    zout.writestr(item, zin.read(item.filename))

    print(f'Successfully built ISO-29500-clean template: {OUT_DOCX} ({os.path.getsize(OUT_DOCX)} bytes)')


if __name__ == '__main__':
    build_template()
