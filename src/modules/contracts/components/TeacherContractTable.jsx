import React, { useMemo } from 'react';
import {
  Table,
  Tag,
  Typography,
  Empty,
  Card,
  Button,
  Space,
  Grid,
  Select,
  Popconfirm,
} from 'antd';
import {
  AuditOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  FilterOutlined,
  HighlightOutlined,
  LockOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import {
  CONTRACT_LIFECYCLE_LABELS,
  CONTRACT_LIFECYCLE_STATUS,
  CONTRACT_SOURCE,
  isAcademicEditableContractStatus,
  isImmutableSignedContract,
} from '../models/contracts.model';
import { formatNumberWithCommas } from '../models/contractTemplate.model';

const { Text } = Typography;

export const TeacherContractTable = ({
  contracts,
  allContracts = [],
  statusFilter = 'ALL',
  onStatusFilterChange = null,
  currentUser = null,
  canManage = false,
  canApproveSign = false,
  onCreateForTeacher = null,
  onEditDraft = null,
  onDeleteDraft = null,
  onOpenReviewSign = null,
  onDownloadDocx = null,
}) => {
  const { isEnglish, language, t } = useLanguage();
  const isMobile = useIsMobile();
  const screens = Grid.useBreakpoint();
  // Switch to stacked responsive cards on Mobile & Tablet (< 992px, including 768px iPad Portrait)
  const useCards = isMobile || screens.lg === false;
  const role = String(currentUser?.role || '').toLowerCase();
  const myId = String(currentUser?.id || currentUser?.code || '').trim();
  const currencyUnit = isEnglish ? 'VND' : 'VNĐ';

  const statusOptions = useMemo(() => {
    const baseList = Array.isArray(allContracts) && allContracts.length > 0 ? allContracts : contracts || [];
    const countBy = (st) => baseList.filter((c) => c.status === st).length;
    const items = [
      {
        value: 'ALL',
        label: isEnglish
          ? `All Agreements (${baseList.length})`
          : `Tất cả Hợp đồng (${baseList.length})`,
      },
      {
        value: CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED,
        label: isEnglish
          ? `Fully Signed (${countBy(CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED)})`
          : `Đã ký 2 bên (${countBy(CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED)})`,
      },
      {
        value: CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED,
        label: isEnglish
          ? `Awaiting Teacher (${countBy(CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED)})`
          : `Chờ GV ký (${countBy(CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED)})`,
      },
    ];
    if (role !== 'teacher' && role !== 'accountant') {
      items.push(
        {
          value: CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR,
          label: isEnglish
            ? `Pending Director (${countBy(CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR)})`
            : `Chờ Giám đốc duyệt (${countBy(CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR)})`,
        },
        {
          value: CONTRACT_LIFECYCLE_STATUS.DRAFT,
          label: isEnglish
            ? `Drafts (${countBy(CONTRACT_LIFECYCLE_STATUS.DRAFT)})`
            : `Bản nháp (${countBy(CONTRACT_LIFECYCLE_STATUS.DRAFT)})`,
        },
        {
          value: CONTRACT_LIFECYCLE_STATUS.RETURNED,
          label: isEnglish
            ? `Returned (${countBy(CONTRACT_LIFECYCLE_STATUS.RETURNED)})`
            : `Trả về sửa (${countBy(CONTRACT_LIFECYCLE_STATUS.RETURNED)})`,
        }
      );
    }
    return items;
  }, [allContracts, contracts, isEnglish, role]);

  const renderStatus = (record) => {
    if (record.source === CONTRACT_SOURCE.PROFILE_SYNCED) {
      return (
        <Tag color="purple" className="lak-nowrap-btn" style={{ margin: 0 }}>
          {isEnglish ? 'Profile Rate Synced' : 'Định mức từ Hồ sơ'}
        </Tag>
      );
    }
    const meta =
      CONTRACT_LIFECYCLE_LABELS[record.status] || CONTRACT_LIFECYCLE_LABELS.Active;
    return (
      <Tag
        color={meta.color}
        className="lak-nowrap-btn"
        icon={isImmutableSignedContract(record) ? <LockOutlined /> : null}
        data-testid={`contract-status-tag-${record.id}`}
        style={{ margin: 0 }}
      >
        {isEnglish ? meta.textEn : meta.textVi}
      </Tag>
    );
  };

  const renderRateCell = (record) => {
    if (record.hourlyRateVnd && record.hourlyRateUsd) {
      return (
        <div>
          <Text style={{ color: '#16a34a', fontWeight: 700, whiteSpace: 'nowrap', display: 'block' }}>
            {formatNumberWithCommas(record.hourlyRateVnd, 0)} {currencyUnit} / {isEnglish ? 'hr' : 'giờ'}
          </Text>
          <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
            ≈ {formatNumberWithCommas(record.hourlyRateUsd, 2)} USD / {isEnglish ? 'hr' : 'giờ'}
          </Text>
        </div>
      );
    }
    const isProfileRate = record.source === CONTRACT_SOURCE.PROFILE_SYNCED;
    const perHourApprox = isProfileRate && record.ratePerSession
      ? Math.round(Number(record.ratePerSession) / (Number(record.sessionHours) || 2))
      : null;
    return (
      <div>
        <Text style={{ color: '#16a34a', fontWeight: 700, whiteSpace: 'nowrap', display: 'block' }}>
          {formatCurrency(record.ratePerSession)}{' '}
          <span style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>
            / {isEnglish ? 'session (2h)' : 'buổi (2h)'}
          </span>
        </Text>
        {perHourApprox ? (
          <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
            ({formatNumberWithCommas(perHourApprox, 0)} {currencyUnit} / {isEnglish ? 'hr' : 'giờ'})
          </Text>
        ) : null}
      </div>
    );
  };

  const renderActions = (record, fullWidthMobile = false) => {
    if (record.source === CONTRACT_SOURCE.PROFILE_SYNCED) {
      return canManage && onCreateForTeacher ? (
        <Button
          size="middle"
          type="primary"
          block={fullWidthMobile}
          icon={<PlusOutlined />}
          className="lak-nowrap-btn"
          data-testid={`btn-issue-contract-${record.teacherId}`}
          onClick={() => onCreateForTeacher(record.teacherId, null)}
          style={{ minHeight: 40, borderRadius: 8 }}
        >
          {isEnglish ? 'Draft Contract' : 'Soạn Hợp Đồng'}
        </Button>
      ) : null;
    }

    const isImmutable = isImmutableSignedContract(record);
    const canEditThisDraft =
      canManage && !isImmutable && isAcademicEditableContractStatus(record.status);
    const isDirectorReviewStep =
      canApproveSign &&
      !isImmutable &&
      record.status === CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR;
    const isTeacherSignStep =
      role === 'teacher' &&
      !isImmutable &&
      myId === String(record.teacherId || '').trim() &&
      record.status === CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED;

    return (
      <Space wrap size={4} style={{ width: fullWidthMobile ? '100%' : 'auto' }}>
        {canEditThisDraft && onEditDraft && (
          <Button
            size="middle"
            icon={<EditOutlined />}
            className="lak-nowrap-btn"
            data-testid={`btn-edit-contract-${record.id}`}
            onClick={() => onEditDraft(record.teacherId, record)}
            style={{ minHeight: 40, paddingInline: fullWidthMobile ? 14 : 10, borderRadius: 8 }}
          >
            {isEnglish ? 'Edit' : 'Sửa'}
          </Button>
        )}

        {isDirectorReviewStep && onOpenReviewSign ? (
          <Button
            size="middle"
            type="primary"
            icon={<AuditOutlined />}
            className="lak-nowrap-btn"
            data-testid={`btn-director-review-${record.id}`}
            onClick={() => onOpenReviewSign(record)}
            style={{
              minHeight: 40,
              paddingInline: fullWidthMobile ? 14 : 10,
              borderRadius: 8,
              background: '#2563eb',
            }}
          >
            {isEnglish ? 'Review & Sign' : 'Review & Ký'}
          </Button>
        ) : isTeacherSignStep && onOpenReviewSign ? (
          <Button
            size="middle"
            type="primary"
            icon={<HighlightOutlined />}
            className="lak-nowrap-btn"
            data-testid={`btn-teacher-open-sign-${record.id}`}
            onClick={() => onOpenReviewSign(record)}
            style={{
              minHeight: 40,
              paddingInline: fullWidthMobile ? 14 : 10,
              borderRadius: 8,
              background: '#16a34a',
            }}
          >
            {isEnglish ? 'Review & Sign' : 'Xem & Ký'}
          </Button>
        ) : (
          onOpenReviewSign && (
            <Button
              size="middle"
              icon={<EyeOutlined />}
              className="lak-nowrap-btn"
              data-testid={`btn-view-contract-${record.id}`}
              onClick={() => onOpenReviewSign(record)}
              style={{ minHeight: 40, paddingInline: fullWidthMobile ? 14 : 10, borderRadius: 8 }}
            >
              {isEnglish ? 'View' : 'Xem'}
            </Button>
          )
        )}

        {onDownloadDocx && (
          <Button
            size="middle"
            icon={<DownloadOutlined />}
            className="lak-nowrap-btn"
            data-testid={`btn-table-download-docx-${record.id}`}
            onClick={() => onDownloadDocx(record)}
            style={{ minHeight: 40, paddingInline: fullWidthMobile ? 14 : 10, borderRadius: 8 }}
          >
            .docx
          </Button>
        )}

        {canEditThisDraft && onDeleteDraft && (
          <Popconfirm
            title={
              isEnglish
                ? `Delete draft ${record.contractNo || record.id}?`
                : `Xóa bản nháp ${record.contractNo || record.id}?`
            }
            okText={isEnglish ? 'Delete' : 'Xóa'}
            cancelText={isEnglish ? 'Cancel' : 'Hủy'}
            okButtonProps={{ danger: true }}
            onConfirm={() => onDeleteDraft(record)}
          >
            <Button
              size="middle"
              danger
              icon={<DeleteOutlined />}
              className="lak-nowrap-btn"
              data-testid={`btn-delete-contract-${record.id}`}
              style={{ minHeight: 40, minWidth: 40, borderRadius: 8 }}
            />
          </Popconfirm>
        )}
      </Space>
    );
  };

  const filterHeader = onStatusFilterChange ? (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
      }}
    >
      <Select
        value={statusFilter}
        onChange={onStatusFilterChange}
        options={statusOptions}
        suffixIcon={<FilterOutlined />}
        data-testid="select-contract-status-filter"
        style={{ width: isMobile ? '100%' : 280, height: 40, borderRadius: 8 }}
      />
    </div>
  ) : null;

  const columns = useMemo(
    () => [
      {
        title: t('contracts.table.colContractCode'),
        key: 'contractNo',
        render: (_, record) => (
          <div>
            <Text strong style={{ whiteSpace: 'nowrap', display: 'block' }}>
              {record.contractNo || record.id}
            </Text>
            {record.withholdingTaxRate !== undefined && record.withholdingTaxRate !== null && (
              <Tag
                color={Number(record.withholdingTaxRate) <= 5 ? 'green' : 'orange'}
                className="lak-nowrap-btn"
                style={{ margin: '2px 0 0 0', fontSize: 11 }}
              >
                {isEnglish
                  ? `PIT ${record.withholdingTaxRate}%`
                  : `Thuế ${record.withholdingTaxRate}%`}
              </Tag>
            )}
          </div>
        ),
      },
      {
        title: t('contracts.table.colTeacherName'),
        dataIndex: 'teacherName',
        key: 'teacherName',
        render: (text, record) => (
          <div style={{ maxWidth: 230 }}>
            <Text strong style={{ color: '#1890ff', display: 'block' }}>
              {record.teacherFullName || text}
            </Text>
            {(record.bankSwiftCode || record.bankAccountNo) && (
              <div style={{ fontSize: 11, color: '#64748b', lineHeight: 1.35 }}>
                {record.bankSwiftCode ? `SWIFT: ${record.bankSwiftCode}` : record.bankName || ''}
                {record.bankAccountNo ? ` • ${record.bankAccountNo}` : ''}
              </div>
            )}
            {record.birForm2303No && (
              <div style={{ fontSize: 11, color: '#16a34a', lineHeight: 1.35 }}>
                BIR 2303: {record.birForm2303No}
              </div>
            )}
            {Array.isArray(record.assignedClassCodes) && record.assignedClassCodes.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                {record.assignedClassCodes.map((cid) => (
                  <Tag key={cid} color="cyan" className="lak-nowrap-btn" style={{ margin: 0, fontSize: 11 }}>
                    {cid}
                  </Tag>
                ))}
                {record.activeStudentCount > 0 && (
                  <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                    ({record.activeStudentCount} {isEnglish ? 'students' : 'HV'})
                  </Text>
                )}
              </div>
            )}
          </div>
        ),
      },
      {
        title: t('contracts.table.colContractType'),
        dataIndex: 'type',
        key: 'type',
        render: (type) => (
          <Tag
            className="lak-nowrap-btn"
            color={
              (type || '').includes('Full-time')
                ? 'blue'
                : (type || '').includes('Part-time')
                  ? 'cyan'
                  : 'orange'
            }
          >
            {type}
          </Tag>
        ),
      },
      {
        title: isEnglish ? 'Gross Rate (VND / USD)' : 'Đơn Giá Giờ (VNĐ / USD)',
        key: 'rateDisplay',
        render: (_, record) => renderRateCell(record),
      },
      {
        title: t('contracts.table.colStartDate'),
        key: 'startDate',
        render: (_, record) => (
          <div style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
            <div>{record.startDate || record.signDate}</div>
            {record.endDate && (
              <div style={{ color: '#64748b', fontSize: 11 }}>→ {record.endDate}</div>
            )}
          </div>
        ),
      },
      {
        title: t('contracts.table.colStatus'),
        key: 'status',
        render: (_, record) => renderStatus(record),
      },
      {
        title: t('contracts.table.colActions'),
        key: 'actions',
        render: (_, record) => renderActions(record, false),
      },
    ],
    [
      isEnglish,
      language,
      t,
      currencyUnit,
      canManage,
      canApproveSign,
      role,
      myId,
      onCreateForTeacher,
      onEditDraft,
      onDeleteDraft,
      onOpenReviewSign,
      onDownloadDocx,
    ]
  );

  if (useCards) {
    return (
      <div>
        {filterHeader}
        {!contracts || contracts.length === 0 ? (
          <Empty
            description={t('contracts.table.emptyContracts')}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            data-testid="teacher-contract-mobile-list"
          >
            {contracts.map((record) => (
              <Card
                key={record.id}
                size="small"
                data-testid={`mobile-contract-card-${record.id}`}
                style={{ borderRadius: 10, border: '1px solid #e2e8f0' }}
                styles={{ body: { padding: 14 } }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <Text strong style={{ fontSize: 15, color: '#1890ff', display: 'block' }}>
                      {record.teacherFullName || record.teacherName}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {record.contractNo || record.id} • {record.type}
                    </Text>
                  </div>
                  {renderStatus(record)}
                </div>

                {(record.bankSwiftCode || record.bankAccountNo || record.birForm2303No) && (
                  <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
                    {record.bankName ? `${record.bankName} • ` : ''}
                    {record.bankSwiftCode ? `SWIFT: ${record.bankSwiftCode}` : ''}
                    {record.bankAccountNo ? ` • ${record.bankAccountNo}` : ''}
                    {record.birForm2303No ? ` • BIR 2303: ${record.birForm2303No}` : ''}
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginBottom: 10,
                  }}
                >
                  <Space size={4} wrap>
                    {record.withholdingTaxRate !== undefined && record.withholdingTaxRate !== null && (
                      <Tag
                        color={Number(record.withholdingTaxRate) <= 5 ? 'green' : 'orange'}
                        className="lak-nowrap-btn"
                        style={{ margin: 0 }}
                      >
                        {isEnglish
                          ? `PIT ${record.withholdingTaxRate}%`
                          : `Thuế TNCN ${record.withholdingTaxRate}%`}
                      </Tag>
                    )}
                    {(record.startDate || record.signDate) && (
                      <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                        {record.startDate || record.signDate}
                        {record.endDate ? ` → ${record.endDate}` : ''}
                      </Text>
                    )}
                  </Space>
                  {renderRateCell(record)}
                </div>

                {renderActions(record, true)}
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {filterHeader}
      <Table
        size="small"
        columns={columns}
        dataSource={contracts}
        rowKey="id"
        scroll={{ x: 'max-content' }}
        data-testid="teacher-contract-desktop-table"
        pagination={{ pageSize: 8, hideOnSinglePage: true }}
        locale={{
          emptyText: (
            <Empty
              description={t('contracts.table.emptyContracts')}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ),
        }}
      />
    </div>
  );
};

export default TeacherContractTable;
