import React, { useMemo, useState, useEffect } from 'react';
import { Alert, Segmented, Tag, Typography } from 'antd';
import { FileWordOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import {
  buildBilingualContractMergeContext,
  DEFAULT_OFFICIAL_CONTRACT_TEMPLATE,
  DEFAULT_PARTY_A_LEGAL_INFO,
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

  const isCustomTemplate = Boolean(
    contract?.templateId && contract.templateId !== DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id
  );
  const customEntries = Object.entries(contract?.customMergeValues || {}).filter(
    ([, v]) => String(v ?? '').trim() !== ''
  );

  const showVi = !isMobile || mobileLangCol === 'BOTH' || mobileLangCol === 'VI';
  const showEn = !isMobile || mobileLangCol === 'BOTH' || mobileLangCol === 'EN';

  const rows = [
    {
      key: 'legal-basis',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>CĂN CỨ PHÁP LÝ &amp; NGÀY KÝ</div>
          <div>
            Hôm nay, ngày <strong>{ctx.sign_day}</strong> tháng <strong>{ctx.sign_month}</strong> năm{' '}
            <strong>{ctx.sign_year}</strong>, tại TP. Hồ Chí Minh, Việt Nam, chúng tôi gồm:
          </div>
          <div>- Căn cứ Bộ luật Dân sự 2015;</div>
          <div>
            - Căn cứ Luật Thuế Thu nhập cá nhân số 109/2025/QH15 và Nghị định 253/2026/NĐ-CP.
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>LEGAL BASIS &amp; EXECUTION DATE</div>
          <div>
            Today, on <strong>{ctx.sign_date_en}</strong>, in Ho Chi Minh City, Vietnam, we are:
          </div>
          <div>- Pursuant to the Civil Code 2015 of Vietnam;</div>
          <div>
            - Pursuant to the Law on Personal Income Tax No. 109/2025/QH15 and Decree
            253/2026/ND-CP.
          </div>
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
          <div>
            <strong>Tên Công ty:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.companyNameVi}
          </div>
          <div>
            <strong>Mã số thuế:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.taxCode}
          </div>
          <div>
            <strong>Địa chỉ trụ sở:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.addressVi}
          </div>
          <div>
            <strong>Đại diện bởi:</strong> {ctx.party_a_rep_vi} • <strong>Chức vụ:</strong> Giám đốc
          </div>
          <div>
            <strong>Email:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.email} • <strong>Điện thoại:</strong>{' '}
            {DEFAULT_PARTY_A_LEGAL_INFO.phone}
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, color: '#0958d9', marginBottom: 4 }}>
            PARTY A: THE CLIENT (COMPANY)
          </div>
          <div>
            <strong>Company Name:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.companyNameEn}
          </div>
          <div>
            <strong>Tax Code:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.taxCode}
          </div>
          <div>
            <strong>Head Office:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.addressEn}
          </div>
          <div>
            <strong>Represented by:</strong> {ctx.party_a_rep_en} • <strong>Title:</strong> Director
          </div>
          <div>
            <strong>Email:</strong> {DEFAULT_PARTY_A_LEGAL_INFO.email} • <strong>Phone:</strong>{' '}
            {DEFAULT_PARTY_A_LEGAL_INFO.phone}
          </div>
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
            <strong>Họ và tên:</strong> {ctx.teacher_full_name || '—'}
          </div>
          <div>
            <strong>Quốc tịch:</strong> {ctx.nationality_vi || '—'}
          </div>
          <div>
            <strong>Số Hộ chiếu:</strong> {ctx.passport_no || '—'} • <strong>Ngày cấp:</strong>{' '}
            {ctx.passport_issue_date_vi}
          </div>
          <div>
            <strong>Mã số thuế / Đăng ký hành nghề (BIR Form 2303 - nếu có):</strong>{' '}
            {ctx.bir_2303_no_vi}
          </div>
          <div>
            <strong>Địa chỉ cư trú tại:</strong> {ctx.residential_address || '—'}
          </div>
          <div>
            <strong>Chứng chỉ giảng dạy (TESOL/TEFL):</strong> {ctx.teaching_certificate || '—'}
          </div>
          <div style={{ marginTop: 4, fontWeight: 600 }}>Tài khoản ngân hàng nhận thù lao:</div>
          <div>
            - Chủ tài khoản: <strong>{ctx.bank_account_holder || '—'}</strong>
          </div>
          <div>
            - Số tài khoản: <strong>{ctx.bank_account_no || '—'}</strong>
          </div>
          <div>- Tên Ngân hàng: {ctx.bank_name || '—'}</div>
          <div>
            - Mã SWIFT/BIC: <strong>{ctx.bank_swift_code || '—'}</strong>
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, color: '#0958d9', marginBottom: 4 }}>
            PARTY B: THE SERVICE PROVIDER (TEACHER)
          </div>
          <div>
            <strong>Full Name:</strong> {ctx.teacher_full_name || '—'}
          </div>
          <div>
            <strong>Nationality:</strong> {ctx.nationality_en || '—'}
          </div>
          <div>
            <strong>Passport No.:</strong> {ctx.passport_no || '—'} • <strong>Issue Date:</strong>{' '}
            {ctx.passport_issue_date_en}
          </div>
          <div>
            <strong>Tax ID / Registration No. (BIR Form 2303 - if any):</strong>{' '}
            {ctx.bir_2303_no_en}
          </div>
          <div>
            <strong>Residential Address:</strong> {ctx.residential_address || '—'}
          </div>
          <div>
            <strong>Teaching Certificate (TESOL/TEFL):</strong> {ctx.teaching_certificate || '—'}
          </div>
          <div style={{ marginTop: 4, fontWeight: 600 }}>Bank Account for Fee Payment:</div>
          <div>
            - Account Holder: <strong>{ctx.bank_account_holder || '—'}</strong>
          </div>
          <div>
            - Account Number: <strong>{ctx.bank_account_no || '—'}</strong>
          </div>
          <div>- Bank Name: {ctx.bank_name || '—'}</div>
          <div>
            - SWIFT/BIC Code: <strong>{ctx.bank_swift_code || '—'}</strong>
          </div>
        </div>
      ),
    },
    {
      key: 'art-1',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>ĐIỀU 1. PHẠM VI DỊCH VỤ GIẢNG DẠY</div>
          <div>
            1.1. Bên B đồng ý cung cấp dịch vụ giảng dạy kỹ năng giao tiếp tiếng Anh trực tuyến (qua
            nền tảng Zoom) cho học viên trẻ em của Bên A.
          </div>
          <div>
            1.2. Địa điểm thực hiện: Bên B làm việc hoàn toàn từ xa, không nhập cảnh và không làm
            việc trực tiếp tại Việt Nam.
          </div>
          <div>
            1.3. Quan hệ giữa hai bên là quan hệ hợp tác cung cấp dịch vụ độc lập, không phải quan hệ
            lao động.
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ARTICLE 1. SCOPE OF TEACHING SERVICES
          </div>
          <div>
            1.1. Party B agrees to provide online English communication skill teaching services (via
            Zoom platform) for Party A&apos;s young learners.
          </div>
          <div>
            1.2. Place of performance: Party B works entirely remotely, without entering or
            physically working in Vietnam.
          </div>
          <div>
            1.3. The relationship between the Parties is an independent service contractor
            relationship, not an employment relationship.
          </div>
        </div>
      ),
    },
    {
      key: 'art-2',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ĐIỀU 2. THÙ LAO VÀ PHƯƠNG THỨC THANH TOÁN
          </div>
          <div>
            2.1. Đơn giá thù lao (Mức Gross trước thuế):{' '}
            <strong style={{ color: '#0958d9' }}>
              {ctx.hourly_rate_vnd} VNĐ (tương đương {ctx.hourly_rate_usd} USD)
            </strong>{' '}
            / giờ dạy thực tế hoàn thành.
          </div>
          <div>
            2.2. Căn cứ tính tiền: Dựa trên dữ liệu lịch sử lớp học trên hệ thống Zoom (Zoom Meeting
            Report) được Bên A xác nhận vào cuối mỗi tháng.
          </div>
          <div>
            2.3. Thời hạn thanh toán: Từ ngày 05 đến ngày 10 của tháng kế tiếp, bằng hình thức chuyển
            khoản quốc tế (SWIFT) từ tài khoản ngân hàng của Bên A sang tài khoản của Bên B. Phí
            chuyển tiền ngân hàng tại Việt Nam do Bên A chịu; phí ngân hàng trung gian và ngân hàng
            nhận tại nước ngoài (nếu có) do Bên B chịu.
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ARTICLE 2. SERVICE FEE AND PAYMENT METHOD
          </div>
          <div>
            2.1. Service Fee Rate (Gross before tax):{' '}
            <strong style={{ color: '#0958d9' }}>
              {ctx.hourly_rate_vnd} VND (equivalent to {ctx.hourly_rate_usd} USD)
            </strong>{' '}
            per completed teaching hour.
          </div>
          <div>
            2.2. Calculation basis: Based on actual teaching hours recorded in the Zoom Meeting
            Report confirmed by Party A at the end of each month.
          </div>
          <div>
            2.3. Payment schedule: Between the 5th and 10th day of the following month via
            international wire transfer (SWIFT) from Party A&apos;s corporate bank account to Party
            B&apos;s bank account. Remitting bank fees in Vietnam shall be borne by Party A;
            intermediary and beneficiary bank fees abroad (if any) shall be borne by Party B.
          </div>
        </div>
      ),
    },
    {
      key: 'art-3',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ĐIỀU 3. NGHĨA VỤ KHẤU TRỪ THUẾ TẠI NGUỒN
          </div>
          <div>
            3.1. Trước khi thanh toán hàng tháng, Bên A khấu trừ thuế phát sinh tại Việt Nam trên
            tổng thù lao Gross của Bên B để kê khai và nộp thay vào Ngân sách Nhà nước Việt Nam:
          </div>
          <div>
            - <strong>Trường hợp 1 (Thuế suất 5%):</strong> Nếu Bên B cung cấp bản sao hợp lệ BIR
            Form 2303 tại Philippines, Bên A khấu trừ <strong>5%</strong> thuế TNCN (Mẫu 01/NTNN),
            Bên B nhận <strong>95%</strong> Net.
          </div>
          <div>
            - <strong>Trường hợp 2 (Thuế suất 20%):</strong> Nếu không cung cấp BIR Form 2303, Bên A
            khấu trừ <strong>20%</strong> thuế TNCN (Mẫu 05/KK-TNCN), Bên B nhận{' '}
            <strong>80%</strong> Net.
          </div>
          <div>
            3.2. Khi Bên B có yêu cầu, Bên A cung cấp Chứng từ khấu trừ thuế TNCN theo Hiệp định
            tránh đánh thuế hai lần Việt Nam - Philippines.
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ARTICLE 3. WITHHOLDING TAX OBLIGATIONS
          </div>
          <div>
            3.1. Prior to each monthly payment, Party A shall withhold applicable Vietnamese taxes
            from Party B&apos;s Gross service fee to declare and remit to the Vietnam State Budget:
          </div>
          <div>
            - <strong>Case 1 (5% Tax Rate):</strong> Valid Philippines BIR Form 2303 provided —{' '}
            <strong>5%</strong> PIT withheld (Form 01/NTNN); Party B receives <strong>95%</strong>{' '}
            Net fee.
          </div>
          <div>
            - <strong>Case 2 (20% Tax Rate):</strong> No BIR Form 2303 provided —{' '}
            <strong>20%</strong> PIT withheld (Form 05/KK-TNCN); Party B receives{' '}
            <strong>80%</strong> Net fee.
          </div>
          <div>
            3.2. Upon Party B&apos;s request, Party A shall provide the Vietnamese PIT Withholding
            Certificate under the Vietnam-Philippines Double Taxation Agreement.
          </div>
        </div>
      ),
    },
    {
      key: 'art-4',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ĐIỀU 4. BẢO MẬT DỮ LIỆU TRẺ EM &amp; QUY CHUẨN LỚP HỌC
          </div>
          <div>
            4.1. Bên B cam kết bảo mật tuyệt đối thông tin cá nhân, hình ảnh, video và giọng nói của
            học viên trẻ em trên Zoom.
          </div>
          <div>
            4.2. Nghiêm cấm tự ý quay phim, chụp ảnh màn hình lớp học hoặc đăng tải hình ảnh học viên
            lên mạng xã hội.
          </div>
          <div>
            4.3. Không trao đổi liên lạc cá nhân, lôi kéo hoặc dạy riêng cho học viên của Bên A ngoài
            hệ thống (phạt vi phạm 8% hoặc tối thiểu tương đương 10 giờ dạy + bồi thường thiệt hại).
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ARTICLE 4. CHILD DATA PRIVACY &amp; CLASS STANDARDS
          </div>
          <div>
            4.1. Party B undertakes to strictly protect the personal data, images, videos, and voices
            of young learners on Zoom.
          </div>
          <div>
            4.2. Strictly prohibited from recording, taking screenshots of classes, or posting
            learners&apos; images on social media.
          </div>
          <div>
            4.3. Shall not exchange personal contact details, solicit, or privately teach Party
            A&apos;s learners outside Party A&apos;s system (8% penalty or min 10 teaching hours +
            actual damages).
          </div>
        </div>
      ),
    },
    {
      key: 'art-5',
      vi: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ĐIỀU 5. HIỆU LỰC VÀ CHẤM DỨT HỢP ĐỒNG
          </div>
          <div>
            5.1. Hợp đồng có hiệu lực <strong>{ctx.term_months}</strong> tháng kể từ ngày ký. Mỗi bên
            có quyền chấm dứt trước hạn bằng thông báo văn bản/email trước ít nhất 15 ngày.
          </div>
          <div>
            5.2. Hợp đồng lập thành 02 bản song ngữ Anh – Việt có giá trị pháp lý như nhau, mỗi bên
            giữ 01 bản.
          </div>
        </div>
      ),
      en: (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ARTICLE 5. TERM AND TERMINATION
          </div>
          <div>
            5.1. This Agreement is valid for <strong>{ctx.term_months}</strong> months from the
            signing date. Either Party may terminate early with at least 15 days&apos; prior
            written/email notice.
          </div>
          <div>
            5.2. Executed in 02 bilingual English-Vietnamese originals of equal legal validity, with
            each Party retaining 01 copy.
          </div>
        </div>
      ),
    },
  ];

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

      {/* Tiêu đề Hợp đồng (thích ứng theo cột ngôn ngữ trên Mobile) */}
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
          {showEn && !showVi
            ? '(Pursuant to Personal Income Tax Law No. 109/2025/QH15 & Decree 253/2026/ND-CP)'
            : '(Áp dụng chuẩn Luật Thuế TNCN 2025 - Luật số 109/2025/QH15 & Nghị định 253/2026/NĐ-CP)'}
        </div>
      </div>

      {/* Bảng Song Ngữ 2 Cột */}
      <div style={{ border: '1px solid #94a3b8', borderRadius: 6, overflow: 'hidden' }}>
        {!isMobile && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
              background: '#eff6ff',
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

        {/* Hàng 10: Khối Chữ Ký Điện Tử Bên A & Bên B */}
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
              {showEn && !showVi ? 'PARTY A REPRESENTATIVE' : 'ĐẠI DIỆN BÊN A / PARTY A'}
            </div>
            <div style={{ fontStyle: 'italic', fontSize: 12, color: '#64748b', marginBottom: 8 }}>
              {showEn && !showVi ? '(Sign & Corporate Seal)' : '(Ký, ghi rõ họ tên và đóng dấu / Sign & Seal)'}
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
            <div style={{ fontWeight: 700, marginTop: 8 }}>{ctx.party_a_rep_sign_name}</div>
          </div>

          <div
            data-testid="preview-signature-box-party-b"
            style={{ padding: 14, textAlign: 'center' }}
          >
            <div style={{ fontWeight: 700 }}>
              {showEn && !showVi ? 'PARTY B REPRESENTATIVE' : 'ĐẠI DIỆN BÊN B / PARTY B'}
            </div>
            <div style={{ fontStyle: 'italic', fontSize: 12, color: '#64748b', marginBottom: 8 }}>
              {showEn && !showVi ? '(Signature & Full Name)' : '(Ký, ghi rõ họ tên / Signature & Full Name)'}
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
            <div style={{ fontWeight: 700, marginTop: 8 }}>
              {ctx.teacher_signature_name || '……………………………………'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContractBilingualPreviewPane;
