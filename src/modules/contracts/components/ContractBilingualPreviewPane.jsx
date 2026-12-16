import React, { useMemo, useState, useEffect } from 'react';
import { Alert, Divider, Segmented, Tag, Typography } from 'antd';
import { FileWordOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import {
  buildBilingualContractMergeContext,
  BUILT_IN_CONTRACT_TEMPLATES,
  DEFAULT_OFFICIAL_CONTRACT_TEMPLATE,
  DEFAULT_PARTY_A_LEGAL_INFO,
  LEGACY_V1_CONTRACT_TEMPLATE,
} from '../models/contractTemplate.model';

const { Text } = Typography;

export const ContractBilingualPreviewPane = ({ contract = {}, selectedTemplate = null }) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [mobileLangCol, setMobileLangCol] = useState(isEnglish ? 'EN' : 'BOTH');

  useEffect(() => {
    setMobileLangCol(isEnglish ? 'EN' : 'BOTH');
  }, [isEnglish]);

  const ctx = useMemo(() => buildBilingualContractMergeContext(contract), [contract]);

  const activeTemplateId = contract?.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id;
  const isLegacyV1 = activeTemplateId === LEGACY_V1_CONTRACT_TEMPLATE.id;
  const builtInIds = useMemo(
    () => new Set(BUILT_IN_CONTRACT_TEMPLATES.map((item) => item.id)),
    []
  );
  const isCustomTemplate = Boolean(activeTemplateId && !builtInIds.has(activeTemplateId));
  const customEntries = Object.entries(contract?.customMergeValues || {}).filter(
    ([, v]) => String(v ?? '').trim() !== ''
  );

  const showVi = !isMobile || mobileLangCol === 'BOTH' || mobileLangCol === 'VI';
  const showEn = !isMobile || mobileLangCol === 'BOTH' || mobileLangCol === 'EN';

  const v22Rows = [
    {
      key: 'legal-basis',
      vi: (
        <div>
          <div style={{ fontWeight: 700, color: '#0f2b5b', marginBottom: 4 }}>
            CĂN CỨ PHÁP LÝ &amp; NGÀY KÝ
          </div>
          <div>
            Hôm nay, ngày <strong>{ctx.sign_day}</strong> tháng <strong>{ctx.sign_month}</strong> năm{' '}
            <strong>{ctx.sign_year}</strong>, tại TP. Hồ Chí Minh, Việt Nam, chúng tôi gồm:
          </div>
          <div>- Căn cứ Bộ luật Dân sự 91/2015/QH13, Luật Thương mại 36/2005/QH11 &amp; Luật Trọng tài thương mại 54/2010/QH12;</div>
          <div>- Căn cứ Luật Giao dịch điện tử 20/2023/QH15 &amp; Nghị định 23/2025/NĐ-CP;</div>
          <div>- Căn cứ Luật Thuế TNCN 109/2025/QH15 (sửa đổi bởi Luật 09/2026/QH16), NĐ 253/2026/NĐ-CP, Luật QL Thuế 108/2025/QH15, TT 89/2026/TT-BTC &amp; TT 95/2026/TT-BTC;</div>
          <div>- Căn cứ Luật Thuế GTGT 48/2024/QH15, NĐ 181/2025/NĐ-CP &amp; TT 103/2014/TT-BTC;</div>
          <div>- Căn cứ Pháp lệnh Ngoại hối 2005 (sửa đổi 2013) &amp; TT 32/2013/TT-NHNN;</div>
          <div>- Căn cứ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, NĐ 356/2025/NĐ-CP &amp; NĐ 219/2025/NĐ-CP;</div>
          <div>- Căn cứ Hiệp định DTA Việt Nam – Philippines và các văn bản sửa đổi, bổ sung, thay thế có hiệu lực tại thời điểm thực hiện.</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, color: '#0f2b5b', marginBottom: 4 }}>
            LEGAL BASIS &amp; EXECUTION DATE
          </div>
          <div>
            Today, on <strong>{ctx.sign_date_en}</strong>, in Ho Chi Minh City, Vietnam, we are:
          </div>
          <div>- Pursuant to Civil Code 91/2015/QH13, Commercial Law 36/2005/QH11 &amp; Commercial Arbitration Law 54/2010/QH12;</div>
          <div>- Pursuant to Law on Electronic Transactions 20/2023/QH15 &amp; Decree 23/2025/ND-CP;</div>
          <div>- Pursuant to PIT Law 109/2025/QH15 (amended by Law 09/2026/QH16), Decree 253/2026/ND-CP, Tax Administration Law 108/2025/QH15, Circulars 89 &amp; 95/2026/TT-BTC;</div>
          <div>- Pursuant to VAT Law 48/2024/QH15, Decree 181/2025/ND-CP &amp; Circular 103/2014/TT-BTC;</div>
          <div>- Pursuant to Ordinance on Foreign Exchange 2005 (amended 2013) &amp; Circular 32/2013/TT-NHNN;</div>
          <div>- Pursuant to Personal Data Protection Law 91/2025/QH15, Decree 356/2025/ND-CP &amp; Decree 219/2025/ND-CP;</div>
          <div>- Pursuant to the Vietnam–Philippines DTA and all amending or replacing legislation in force at performance.</div>
        </div>
      ),
    },
    {
      key: 'party-a',
      vi: (
        <div>
          <div style={{ fontWeight: 700, color: '#0958d9', marginBottom: 4 }}>
            BÊN A: BÊN SỬ DỤNG DỊCH VỤ (CÔNG TY)
          </div>
          <div><strong>Tên Công ty:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.companyNameVi}</div>
          <div><strong>Mã số thuế:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.taxCode}</div>
          <div><strong>Địa chỉ trụ sở:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.addressVi}</div>
          <div><strong>Đại diện bởi:</strong> {ctx.party_a_rep_vi} — <strong>Chức vụ:</strong> Giám đốc</div>
          <div><strong>Email chính thức:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.email} • <strong>Điện thoại:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.phone}</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, color: '#0958d9', marginBottom: 4 }}>
            PARTY A: THE CLIENT (COMPANY)
          </div>
          <div><strong>Company Name:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.companyNameEn}</div>
          <div><strong>Tax Code:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.taxCode}</div>
          <div><strong>Head Office:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.addressEn}</div>
          <div><strong>Represented by:</strong> {ctx.party_a_rep_en} — <strong>Title:</strong> Director</div>
          <div><strong>Official Email:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.email} • <strong>Phone:</strong> +84 961 557 696</div>
        </div>
      ),
    },
    {
      key: 'party-b',
      vi: (
        <div>
          <div style={{ fontWeight: 700, color: '#0958d9', marginBottom: 4 }}>
            BÊN B: BÊN CUNG CẤP DỊCH VỤ (GIÁO VIÊN)
          </div>
          <div>
            <strong>Họ và tên pháp lý:</strong> {ctx.teacher_full_name || '—'} (Tên giảng dạy: {ctx.teacher_teaching_name} — Mã: {ctx.teacher_code})
          </div>
          <div><strong>Quốc tịch:</strong> {ctx.nationality_vi || '—'}</div>
          <div>
            <strong>Số Hộ chiếu:</strong> {ctx.passport_no || '—'} • <strong>Ngày cấp:</strong> {ctx.passport_issue_date_vi} • <strong>Hết hạn:</strong> {ctx.passport_expiry_date_vi}
          </div>
          <div><strong>Mã số thuế (TIN) / BIR Form 2303:</strong> {ctx.bir_2303_no_vi}</div>
          <div><strong>Địa chỉ cư trú nước sở tại:</strong> {ctx.residential_address || '—'}</div>
          <div><strong>Chứng chỉ giảng dạy:</strong> {ctx.teaching_certificate || '—'}</div>
          <div><strong>Email chính thức:</strong> {ctx.teacher_email} • <strong>Điện thoại:</strong> {ctx.teacher_phone}</div>
          <div style={{ marginTop: 4, fontWeight: 600 }}>Tài khoản ngân hàng nhận thù lao (SWIFT):</div>
          <div>- Chủ TK: <strong>{ctx.bank_account_holder || '—'}</strong> • Số TK: <strong>{ctx.bank_account_no || '—'}</strong></div>
          <div>- Ngân hàng &amp; Chi nhánh: {ctx.bank_name || '—'} • SWIFT/BIC: <strong>{ctx.bank_swift_code || '—'}</strong></div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, color: '#0958d9', marginBottom: 4 }}>
            PARTY B: THE SERVICE PROVIDER (TEACHER)
          </div>
          <div>
            <strong>Legal Full Name:</strong> {ctx.teacher_full_name || '—'} (Teaching Name: {ctx.teacher_teaching_name} — ID: {ctx.teacher_code})
          </div>
          <div><strong>Nationality:</strong> {ctx.nationality_en || '—'}</div>
          <div>
            <strong>Passport No.:</strong> {ctx.passport_no || '—'} • <strong>Issue Date:</strong> {ctx.passport_issue_date_en} • <strong>Expiry:</strong> {ctx.passport_expiry_date_en}
          </div>
          <div><strong>Tax ID (TIN) / BIR Form 2303:</strong> {ctx.bir_2303_no_en}</div>
          <div><strong>Residential Address Abroad:</strong> {ctx.residential_address || '—'}</div>
          <div><strong>Teaching Certificate:</strong> {ctx.teaching_certificate || '—'}</div>
          <div><strong>Official Email:</strong> {ctx.teacher_email} • <strong>Phone:</strong> {ctx.teacher_phone}</div>
          <div style={{ marginTop: 4, fontWeight: 600 }}>Bank Account for Fee Payment (SWIFT):</div>
          <div>- Holder: <strong>{ctx.bank_account_holder || '—'}</strong> • Account No.: <strong>{ctx.bank_account_no || '—'}</strong></div>
          <div>- Bank &amp; Branch: {ctx.bank_name || '—'} • SWIFT/BIC: <strong>{ctx.bank_swift_code || '—'}</strong></div>
        </div>
      ),
    },
    {
      key: 'art-1',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ĐIỀU 1. PHẠM VI DỊCH VỤ &amp; BẢN CHẤT PHÁP LÝ</div>
          <div>1.1. Giảng dạy tiếng Anh trực tuyến tương tác theo chương trình giáo dục qua Zoom &amp; ERP (không bao gồm tư vấn kinh doanh, bản quyền phần mềm hay cung ứng nhân sự).</div>
          <div>1.2. Thực hiện 100% từ xa ở nước ngoài, không nhập cảnh VN — <strong>không thuộc phạm vi điều chỉnh của quy định cấp giấy phép lao động tại Việt Nam</strong> (BLLĐ 2019 &amp; NĐ 219/2025/NĐ-CP).</div>
          <div>1.3. Quan hệ dịch vụ độc lập (3 bảo chứng: tự do nhận/từ chối lớp mới; không độc quyền; tự trang bị máy tính/Internet &amp; tự lo an sinh xã hội nước cư trú).</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ARTICLE 1. SCOPE OF SERVICES &amp; LEGAL NATURE</div>
          <div>1.1. Interactive curriculum-based online English teaching via Zoom &amp; LMS (excludes business consultancy, software licensing, or manpower supply).</div>
          <div>1.2. Performed 100% remotely abroad without entering Vietnam — <strong>falls outside Vietnam&apos;s work permit scope</strong> (Labor Code 2019 &amp; Decree 219/2025/ND-CP).</div>
          <div>1.3. Independent service contractor relationship (3 safeguards: free to accept/decline new classes; non-exclusive; own equipment/Internet &amp; foreign social security).</div>
        </div>
      ),
    },
    {
      key: 'art-2',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ĐIỀU 2. THÙ LAO, CƠ CHẾ GROSS/NET &amp; THANH TOÁN SWIFT</div>
          <div>
            2.1. Đơn giá thù lao:{' '}
            <strong style={{ color: '#0958d9' }}>
              {ctx.hourly_rate_vnd} VNĐ / giờ dạy thực tế hoàn thành
            </strong>{' '}
            (tương đương <strong>{ctx.session_rate_vnd} VNĐ</strong> / buổi {ctx.session_hours} giờ).
          </div>
          <div style={{ margin: '4px 0', padding: '6px 8px', background: '#f8fafc', borderRadius: 6 }} data-testid="preview-fee-basis-checkboxes">
            <div><strong>{ctx.chk_fee_gross} Đơn giá GROSS:</strong> Đã bao gồm thuế TNCN tại VN (khấu trừ trực tiếp từ đơn giá).</div>
            <div><strong>{ctx.chk_fee_net} Đơn giá NET:</strong> Không bao gồm thuế TNCN tại VN (Bên A tự quy đổi Gross-up &amp; nộp thay).</div>
          </div>
          <div>2.2. Nghiệm thu cuối tháng từ Zoom Meeting Report + ERP kèm Invoice đối chiếu trong 03 ngày làm việc.</div>
          <div>2.3. Thanh toán ngày 05–10 tháng kế tiếp qua SWIFT bằng USD theo tỷ giá bán chuyển khoản thực tế của ngân hàng Bên A tại ngày giao dịch; phí SHA (Đ.6–7 Pháp lệnh Ngoại hối &amp; Đ.3 TT 32/2013/TT-NHNN).</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ARTICLE 2. SERVICE FEE, GROSS/NET BASIS &amp; SWIFT PAYMENT</div>
          <div>
            2.1. Service Fee Rate:{' '}
            <strong style={{ color: '#0958d9' }}>
              {ctx.hourly_rate_vnd} VND per completed teaching hour
            </strong>{' '}
            (equivalent to <strong>{ctx.session_rate_vnd} VND</strong> per {ctx.session_hours}-hour session).
          </div>
          <div style={{ margin: '4px 0', padding: '6px 8px', background: '#f8fafc', borderRadius: 6 }}>
            <div><strong>{ctx.chk_fee_gross} GROSS Rate:</strong> Inclusive of Vietnamese PIT (withheld from fee).</div>
            <div><strong>{ctx.chk_fee_net} NET Rate:</strong> Exclusive of Vietnamese PIT (Party A grosses up &amp; bears tax).</div>
          </div>
          <div>2.2. Month-end acceptance via Zoom Meeting Reports + ERP &amp; Invoice within 03 working days.</div>
          <div>2.3. Remitted on the 5th–10th of next month via SWIFT in USD at Party A&apos;s remitting bank TT selling rate on transaction date; SHA bank fees.</div>
        </div>
      ),
    },
    {
      key: 'art-3',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ĐIỀU 3. XÁC ĐỊNH NGHĨA VỤ THUẾ TNCN (DẤU TICK), DTA &amp; THUẾ GTGT</div>
          <div style={{ padding: '6px 8px', background: '#f0f9ff', borderRadius: 6, marginBottom: 4 }} data-testid="preview-tax-option-checkboxes">
            <div><strong>{ctx.chk_tax_opt_a} PHƯƠNG ÁN A — Không phát sinh khấu trừ TNCN (0% — Ngoài phạm vi nội địa hoặc Miễn theo Điều 14 DTA VN–Philippines):</strong> Đã xác minh nguồn thu nhập / Certificate of Residency nộp cùng hồ sơ khai thuế lần đầu (Luật QL Thuế 108/2025, TT 89 &amp; 95/2026/TT-BTC).</div>
            <div style={{ marginTop: 3 }}><strong>{ctx.chk_tax_opt_b} PHƯƠNG ÁN B — Thu nhập KD dịch vụ không cư trú (Thuế 5% — Đ.20 Luật 109/2025 &amp; Luật 09/2026):</strong> Đã xác định thuộc diện thu nhập kinh doanh dịch vụ độc lập (hồ sơ BIR Form 2303/TIN &amp; Invoice là chứng cứ hỗ trợ, không tự động áp thuế).</div>
            <div style={{ marginTop: 3 }}><strong>{ctx.chk_tax_opt_c} PHƯƠNG ÁN C — Thu nhập tiền công chịu thuế tại VN (Thuế 20% — Đ.21 Luật 109/2025 &amp; Đ.64 NĐ 253/2026):</strong> Đã xác định thuộc diện tiền công/thù lao chịu thuế tại Việt Nam.</div>
          </div>
          <div>3.2. BIR/TIN chỉ là chứng cứ hỗ trợ (không mặc định 5%/20%); cho phép cập nhật kỳ sau hoặc khai bổ sung/điều chỉnh/hoàn thuế kỳ trước theo Luật Quản lý thuế; dự phòng Điều 15 DTA.</div>
          <div>3.3. Định hướng không chịu thuế GTGT dạy học (K.13 Đ.5 Luật GTGT 48/2024 &amp; NĐ 181/2025); nếu phát sinh GTGT theo luật, Bên A chủ động kê khai, nộp đúng hạn và chịu ngoài đơn giá.</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ARTICLE 3. PIT DETERMINATION (CHECKBOX), DTA &amp; VAT OBLIGATIONS</div>
          <div style={{ padding: '6px 8px', background: '#f0f9ff', borderRadius: 6, marginBottom: 4 }}>
            <div><strong>{ctx.chk_tax_opt_a} OPTION A — 0% PIT Withholding (Out of Domestic Scope or Exempt under Art. 14 Vietnam–Philippines DTA):</strong> Verified source / Certificate of Residency submitted with initial tax filing (Law 108/2025, Circulars 89 &amp; 95/2026/TT-BTC).</div>
            <div style={{ marginTop: 3 }}><strong>{ctx.chk_tax_opt_b} OPTION B — Non-Resident Business Service Income (5% PIT — Art. 20 Law 109/2025 &amp; Law 09/2026):</strong> Determined independent business service income (BIR Form 2303/TIN &amp; Invoices serve as supporting evidence, not an automatic switch).</div>
            <div style={{ marginTop: 3 }}><strong>{ctx.chk_tax_opt_c} OPTION C — Vietnam-Taxable Remuneration (20% PIT — Art. 21 Law 109/2025 &amp; Art. 64 Decree 253/2026):</strong> Determined Vietnam-taxable employment/remuneration income.</div>
          </div>
          <div>3.2. BIR/TIN is supporting evidence only; supports prospective updates and prior-period supplemental filings/refunds under Tax Administration Law; Article 15 DTA fallback.</div>
          <div>3.3. Not subject to Vietnamese VAT under Clause 13 Art. 5 Law 48/2024 &amp; Decree 181/2025; if statutory VAT applies, Party A proactively files, remits, and bears it outside the fee.</div>
        </div>
      ),
    },
    {
      key: 'art-4-5-6',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ĐIỀU 4 – 6. DỮ LIỆU TRẺ EM, SHTT, PHẠT 8%, HIỆU LỰC &amp; TRỌNG TÀI VIAC</div>
          <div><strong>Điều 4:</strong> Tuân thủ Luật Bảo vệ DLCN 91/2025/QH15, NĐ 356/2025/NĐ-CP &amp; Phụ lục 01 DPA; cấm quay/đăng MXH/nạp vào AI; bảo lưu giáo trình có trước của Bên B (Đ.19, 20, 39 Luật SHTT); chống lôi kéo học viên trực tiếp dạy (06 tháng); phạt vi phạm <strong>8% giá trị phần nghĩa vụ bị vi phạm</strong> (Đ.301 Luật TM &amp; Đ.418 BLDS) + bồi thường thiệt hại thực tế có chứng cứ.</div>
          <div><strong>Điều 5:</strong> Hiệu lực <strong>{ctx.term_months}</strong> tháng ({ctx.start_date_vi} – {ctx.end_date_vi}); báo trước 15 ngày hoặc chấm dứt ngay nếu vi phạm an toàn trẻ em/dữ liệu/gian lận.</div>
          <div><strong>Điều 6:</strong> Ba phương thức giao kết hợp pháp (Bản giấy đóng dấu / Ký số CA Bên A / Giao kết điện tử qua Hệ thống ERP định danh kèm email <strong>{ctx.teacher_email}</strong>, Snapshot SHA-256 &amp; DOCX SHA-256 theo Luật GDĐT 20/2023 — tách biệt rõ với chữ ký số công cộng CA); Luật VN; Trọng tài <strong>VIAC</strong> (01 trọng tài viên, TP.HCM, Tiếng Anh); ưu tiên bản Tiếng Việt.</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ARTICLES 4 – 6. CHILD DATA, IP, 8% PENALTY, TERM &amp; VIAC ARBITRATION</div>
          <div><strong>Article 4:</strong> Strict compliance with Personal Data Protection Law 91/2025/QH15, Decree 356/2025/ND-CP &amp; Annex 01 DPA; no recording/social media/AI input; economic rights to commissioned materials belong to Party A while pre-existing IP remains Party B&apos;s; 6-month narrow non-solicitation; <strong>8% penalty on breached obligation value</strong> + proven actual damages.</div>
          <div><strong>Article 5:</strong> Valid for <strong>{ctx.term_months}</strong> months ({ctx.start_date_en} – {ctx.end_date_en}); 15 days&apos; notice or immediate termination for child safety/data breach/fraud.</div>
          <div><strong>Article 6:</strong> Three lawful execution modes (Wet-ink &amp; seal / Party A corporate CA / Electronic execution via authenticated LAK ERP linked to <strong>{ctx.teacher_email}</strong> with Snapshot SHA-256 &amp; DOCX SHA-256 under Law 20/2023 — distinct from public CA unless cryptographically signed); Vietnamese law; <strong>VIAC</strong> arbitration (01 arbitrator, HCMC, English); Vietnamese version prevails.</div>
        </div>
      ),
    },
    {
      key: 'annex-01-dpa',
      vi: (
        <div>
          <div style={{ fontWeight: 700, color: '#0f2b5b', marginBottom: 4 }}>
            PHỤ LỤC 01: THỎA THUẬN XỬ LÝ DỮ LIỆU CÁ NHÂN XUYÊN BIÊN GIỚI (DPA — LUẬT 91/2025/QH15)
          </div>
          <div>1. Bên A là <strong>Bên Kiểm soát và xử lý DLCN</strong>; Bên B là <strong>Bên Xử lý DLCN theo chỉ dẫn của Bên A</strong>.</div>
          <div>2. Đồng ý hợp lệ của phụ huynh (và đồng ý kép của trẻ từ đủ 7 tuổi khi tiết lộ đời sống riêng tư — K.2 Đ.24).</div>
          <div>3. Phối hợp lập &amp; cập nhật 02 Hồ sơ Đánh giá tác động độc lập trong hạn 60 ngày (Đ.20–22 Luật 91/2025 &amp; Đ.17–19 NĐ 356/2025) &amp; tuân thủ Data Privacy Act 2012 (Philippines).</div>
          <div>4. Bắt buộc MFA, phân quyền tối thiểu, cấm nạp dữ liệu học viên vào ChatGPT/AI, cấm dùng chung TK/nhờ dạy thay.</div>
          <div>5. Báo sự cố nội bộ tối đa <strong>12 giờ</strong> (để Bên A đáp ứng mốc 72 giờ luật định — K.1 Đ.23).</div>
          <div>6. Thu hồi quyền truy cập ngay khi chấm dứt &amp; xác nhận xóa dữ liệu trong 07 ngày trên thiết bị, email, cloud, bản sao lưu.</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, color: '#0f2b5b', marginBottom: 4 }}>
            ANNEX 01: CROSS-BORDER PERSONAL DATA PROCESSING AGREEMENT (DPA — LAW 91/2025/QH15)
          </div>
          <div>1. Party A is <strong>Personal Data Controller and Processor</strong>; Party B is <strong>Personal Data Processor acting on Party A&apos;s documented instructions</strong>.</div>
          <div>2. Valid parental consent (and dual consent of children aged 7+ where disclosing private life — Clause 2 Art. 24).</div>
          <div>3. Cooperation on two separate 60-day statutory Impact Assessments (Processing &amp; Cross-Border Transfer) &amp; Philippine Data Privacy Act 2012.</div>
          <div>4. Mandatory MFA, least-privilege access, strict ban on ChatGPT/AI input, account sharing, or unauthorized substitution.</div>
          <div>5. Internal breach report within <strong>12 hours</strong> (for statutory 72-hour notification under Clause 1 Art. 23).</div>
          <div>6. Immediate access revocation &amp; written deletion confirmation within 07 days across devices, email, cloud, and backups.</div>
        </div>
      ),
    },
  ];

  const legacyV1Rows = [
    {
      key: 'legal-basis',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>CĂN CỨ PHÁP LÝ &amp; NGÀY KÝ</div>
          <div>
            Hôm nay, ngày <strong>{ctx.sign_day}</strong> tháng <strong>{ctx.sign_month}</strong> năm{' '}
            <strong>{ctx.sign_year}</strong>, tại TP. Hồ Chí Minh, Việt Nam, chúng tôi gồm:
          </div>
          <div>- Căn cứ Bộ luật Dân sự 2015 &amp; Luật Thuế TNCN số 109/2025/QH15, Nghị định 253/2026/NĐ-CP.</div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>LEGAL BASIS &amp; EXECUTION DATE</div>
          <div>Today, on <strong>{ctx.sign_date_en}</strong>, in Ho Chi Minh City, Vietnam, we are:</div>
          <div>- Pursuant to Civil Code 2015 &amp; PIT Law No. 109/2025/QH15, Decree 253/2026/ND-CP.</div>
        </div>
      ),
    },
    v22Rows[1],
    v22Rows[2],
  ];

  const rows = isLegacyV1 ? legacyV1Rows : v22Rows;

  return (
    <div
      id="lak-printable-contract-document"
      data-testid="contract-bilingual-preview"
      style={{
        background: '#ffffff',
        border: '1px solid #cbd5e1',
        borderRadius: 10,
        padding: isMobile ? 12 : 20,
        fontSize: 13,
        lineHeight: 1.55,
        color: '#1e293b',
      }}
    >
      {isCustomTemplate && (
        <Alert
          type="info"
          showIcon
          icon={<FileWordOutlined />}
          data-testid="custom-template-preview-banner"
          style={{ marginBottom: 12, borderRadius: 8 }}
          message={
            isEnglish
              ? `Custom Word Template Attached: ${selectedTemplate?.nameEn || selectedTemplate?.name || contract.templateId}`
              : `Đang áp dụng Mẫu Word tùy chỉnh: ${selectedTemplate?.name || contract.templateId}`
          }
          description={
            <div>
              <div>
                {isEnglish
                  ? 'Click "Download Word (.docx)" to inspect exact custom clauses formatted in Microsoft Word.'
                  : 'Bấm "Tải Hợp Đồng Word (.docx)" để xem nguyên bản toàn bộ điều khoản tùy chỉnh trên Microsoft Word.'}
              </div>
              {customEntries.length > 0 && (
                <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {customEntries.map(([k, v]) => (
                    <Tag key={k} color="geekblue" style={{ margin: 0 }}>
                      {k}: <strong>{String(v)}</strong>
                    </Tag>
                  ))}
                </div>
              )}
            </div>
          }
        />
      )}

      {isMobile && (
        <div className="lak-no-print" style={{ marginBottom: 12 }}>
          <Segmented
            block
            size="large"
            value={mobileLangCol}
            onChange={setMobileLangCol}
            style={{ minHeight: 40 }}
            options={[
              { label: 'VI + EN', value: 'BOTH' },
              { label: 'English', value: 'EN' },
              { label: 'Tiếng Việt', value: 'VI' },
            ]}
          />
        </div>
      )}

      <div style={{ textAlign: 'center', marginBottom: 14 }}>
        {showVi && (
          <div style={{ fontWeight: 800, fontSize: isMobile ? 15 : 17, color: '#0f172a' }}>
            HỢP ĐỒNG CUNG CẤP DỊCH VỤ GIẢNG DẠY TRỰC TUYẾN
          </div>
        )}
        {showEn && (
          <div style={{ fontWeight: 700, fontSize: isMobile ? 14 : 15, color: '#1d4ed8' }}>
            ONLINE TEACHING SERVICE AGREEMENT
          </div>
        )}
        <div style={{ fontWeight: 700, marginTop: 4 }} data-testid="preview-contract-no">
          {showVi && showEn ? `Số / No.: ${ctx.contract_no}` : showEn ? `No.: ${ctx.contract_no}` : `Số: ${ctx.contract_no}`}
        </div>
        <div style={{ fontStyle: 'italic', fontSize: 12, color: '#64748b', marginTop: 2 }}>
          {isLegacyV1
            ? '(Phiên bản V1.0 — Lưu trữ lịch sử)'
            : showEn && !showVi
              ? '(Version V2.2.1 — 2026 Vietnam Legal Standard + PIT/Fee Checkboxes + Annex 01 DPA)'
              : '(Phiên bản V2.2.1 — Chuẩn Luật Việt Nam 2026: Tích hợp Dấu tick Thuế TNCN & Gross/Net + Phụ lục 01 DPA)'}
        </div>
      </div>

      <div style={{ border: '1px solid #94a3b8', borderRadius: 6, overflow: 'hidden' }}>
        {!isMobile && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
              background: '#0f2b5b',
              color: '#ffffff',
              borderBottom: '1px solid #94a3b8',
              fontWeight: 700,
              textAlign: 'center',
            }}
          >
            <div style={{ padding: '8px 12px', borderRight: '1px solid #94a3b8' }}>
              TIẾNG VIỆT (VIETNAMESE)
            </div>
            <div style={{ padding: '8px 12px' }}>TIẾNG ANH (ENGLISH)</div>
          </div>
        )}

        {rows.map((row) => (
          <div
            key={row.key}
            style={{
              display: 'grid',
              gridTemplateColumns:
                !isMobile && showVi && showEn ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
              borderBottom: '1px solid #cbd5e1',
            }}
          >
            {showVi && (
              <div
                style={{
                  padding: isMobile ? '10px' : '12px 14px',
                  borderRight: !isMobile && showEn ? '1px solid #cbd5e1' : 'none',
                  borderBottom: isMobile && showEn ? '1px dashed #e2e8f0' : 'none',
                  wordBreak: 'break-word',
                }}
              >
                {row.vi}
              </div>
            )}
            {showEn && (
              <div
                style={{
                  padding: isMobile ? '10px' : '12px 14px',
                  background: isMobile && showVi ? '#fafcff' : 'transparent',
                  wordBreak: 'break-word',
                }}
              >
                {row.en}
              </div>
            )}
          </div>
        ))}

        {/* Khối Chữ Ký Điện Tử Bên A & Bên B (Áp dụng đồng bộ cho Hợp đồng & Phụ lục 01 DPA) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)',
            background: '#f8fafc',
          }}
        >
          <div
            data-testid="preview-signature-box-party-a"
            style={{
              padding: 14,
              textAlign: 'center',
              borderRight: isMobile ? 'none' : '1px solid #cbd5e1',
              borderBottom: isMobile ? '1px solid #cbd5e1' : 'none',
            }}
          >
            <div style={{ fontWeight: 700 }}>
              {showEn && !showVi
                ? 'PARTY A (AGREEMENT & ANNEX 01 DPA)'
                : 'ĐẠI DIỆN BÊN A (HỢP ĐỒNG & PHỤ LỤC 01 DPA)'}
            </div>
            <div style={{ fontStyle: 'italic', fontSize: 12, color: '#64748b', marginBottom: 8 }}>
              {showEn && !showVi
                ? '(Corporate Digital Signature, E-Sign via LAK ERP, or Wet Sign & Seal)'
                : '(Ký số công ty, ký điện tử qua Hệ thống LAK ERP hoặc ký tươi & đóng dấu)'}
            </div>
            <div
              style={{
                minHeight: 74,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {contract.directorSignatureDataUrl ? (
                <>
                  <img
                    src={contract.directorSignatureDataUrl}
                    alt="Party A Signature"
                    data-testid="img-party-a-signature"
                    style={{ maxHeight: 62, maxWidth: '90%', objectFit: 'contain' }}
                  />
                  {ctx.party_a_signed_stamp && (
                    <Tag
                      color="blue"
                      icon={<SafetyCertificateOutlined />}
                      style={{ marginTop: 4, fontSize: 11 }}
                    >
                      {ctx.party_a_signed_stamp}
                    </Tag>
                  )}
                </>
              ) : (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {isEnglish ? '(Awaiting Director Signature)' : '(Chờ Giám đốc ký duyệt)'}
                </Text>
              )}
            </div>
            <Divider style={{ margin: '6px 0' }} />
            <div style={{ fontWeight: 700 }}>{ctx.party_a_rep_sign_name}</div>
          </div>

          <div
            data-testid="preview-signature-box-party-b"
            style={{ padding: 14, textAlign: 'center' }}
          >
            <div style={{ fontWeight: 700 }}>
              {showEn && !showVi
                ? 'PARTY B (AGREEMENT & ANNEX 01 DPA)'
                : 'ĐẠI DIỆN BÊN B (HỢP ĐỒNG & PHỤ LỤC 01 DPA)'}
            </div>
            <div style={{ fontStyle: 'italic', fontSize: 12, color: '#64748b', marginBottom: 8 }}>
              {showEn && !showVi
                ? '(E-Sign via LAK ERP or Wet Signature per Passport)'
                : '(Ký điện tử qua Hệ thống LAK ERP hoặc ký tươi khớp Hộ chiếu)'}
            </div>
            <div
              style={{
                minHeight: 74,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {contract.teacherSignatureDataUrl ? (
                <>
                  <img
                    src={contract.teacherSignatureDataUrl}
                    alt="Party B Signature"
                    data-testid="img-party-b-signature"
                    style={{ maxHeight: 62, maxWidth: '90%', objectFit: 'contain' }}
                  />
                  {ctx.party_b_signed_stamp && (
                    <Tag
                      color="green"
                      icon={<SafetyCertificateOutlined />}
                      style={{ marginTop: 4, fontSize: 11 }}
                    >
                      {ctx.party_b_signed_stamp}
                    </Tag>
                  )}
                </>
              ) : (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {isEnglish ? '(Awaiting Teacher Signature)' : '(Chờ Giáo viên ký xác nhận)'}
                </Text>
              )}
            </div>
            <Divider style={{ margin: '6px 0' }} />
            <div style={{ fontWeight: 700 }}>
              {ctx.teacher_signature_name || '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContractBilingualPreviewPane;
