import React, { useMemo, useState, useEffect } from 'react';
import {
  Table,
  Tag,
  Button,
  Space,
  Typography,
  Empty,
  Card,
  Popconfirm,
  Segmented,
  Badge,
  Tooltip,
} from 'antd';
import {
  CheckOutlined,
  DollarOutlined,
  SendOutlined,
  PrinterOutlined,
  EditOutlined,
  HistoryOutlined,
  RollbackOutlined,
  DownOutlined,
  RightOutlined,
  BookOutlined,
  MenuUnfoldOutlined,
  MenuFoldOutlined,
} from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { PAYROLL_STATUS, PAYROLL_STATUS_LABELS } from '../models/contracts.model';
import { PayrollAggregationService } from '../services/PayrollAggregationService';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const TeacherPayrollTable = ({
  payrolls = [],
  groupedPayrolls = null,
  selectedMonth = 'ALL',
  statusFilter = 'ALL',
  statusCounts = {},
  onStatusFilterChange,
  canReviewAcademic,
  canApprove,
  canDisburse,
  onOpenAdjust,
  onOpenAuditLog,
  onLockPayroll,
  onApprove,
  onReturnToAcademic,
  onDisburse,
  onShowPaySlip,
}) => {
  const { isEnglish, t } = useLanguage();
  const isMobile = useIsMobile();

  const teacherGroups = useMemo(() => {
    if (Array.isArray(groupedPayrolls)) return groupedPayrolls;
    return PayrollAggregationService.groupTeacherPayrollsByTeacher({ payrolls });
  }, [groupedPayrolls, payrolls]);

  const [expandedTeacherIds, setExpandedTeacherIds] = useState([]);

  useEffect(() => {
    if (
      (statusFilter && statusFilter !== 'ALL') ||
      (selectedMonth && selectedMonth !== 'ALL')
    ) {
      setExpandedTeacherIds(teacherGroups.map((g) => g.teacherId));
    }
  }, [statusFilter, selectedMonth, teacherGroups]);

  const isAllExpanded =
    teacherGroups.length > 0 &&
    teacherGroups.every((g) => expandedTeacherIds.includes(g.teacherId));

  const toggleTeacher = (teacherId) => {
    setExpandedTeacherIds((prev) =>
      prev.includes(teacherId)
        ? prev.filter((id) => id !== teacherId)
        : [...prev, teacherId]
    );
  };

  const handleToggleExpandAll = () => {
    if (isAllExpanded) {
      setExpandedTeacherIds([]);
    } else {
      setExpandedTeacherIds(teacherGroups.map((g) => g.teacherId));
    }
  };

  const renderStatusTag = (status) => {
    const meta = PAYROLL_STATUS_LABELS[status] || { text: status, textEn: status, color: 'default' };
    return (
      <Tag color={meta.color} style={{ margin: 0, whiteSpace: 'nowrap' }}>
        {isEnglish ? meta.textEn : meta.text}
      </Tag>
    );
  };

  const renderGroupStatusSummary = (grp) => {
    const sc = grp.statusCounts || {};
    const ordered = [
      PAYROLL_STATUS.PENDING,
      PAYROLL_STATUS.APPROVED,
      PAYROLL_STATUS.REVIEWING,
      PAYROLL_STATUS.DRAFT_AUTO,
      PAYROLL_STATUS.PAID,
    ];
    const badges = ordered
      .filter((st) => (sc[st] || 0) > 0)
      .map((st) => {
        const meta = PAYROLL_STATUS_LABELS[st] || { text: st, textEn: st, color: 'default' };
        return (
          <Tag key={st} color={meta.color} style={{ margin: 0, fontSize: 11, whiteSpace: 'nowrap' }}>
            {sc[st]} {isEnglish ? meta.textEn : meta.text}
          </Tag>
        );
      });
    return <Space wrap size={[4, 4]}>{badges}</Space>;
  };

  const renderActiveClassesBadges = (activeClasses = []) => {
    if (!Array.isArray(activeClasses) || activeClasses.length === 0) {
      return (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {isEnglish ? 'No active classes assigned' : 'Chưa phân công lớp dạy'}
        </Text>
      );
    }
    return (
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
        <Text type="secondary" style={{ fontSize: 12, marginRight: 2, whiteSpace: 'nowrap' }}>
          <BookOutlined style={{ marginRight: 4, color: '#08979c' }} />
          {isEnglish
            ? `Teaching (${activeClasses.length}):`
            : `Đang dạy (${activeClasses.length} lớp):`}
        </Text>
        {activeClasses.map((cls) => (
          <Tooltip
            key={cls.classId}
            title={
              cls.className && cls.className !== cls.classId
                ? `${cls.classId} — ${cls.className}`
                : cls.classId
            }
          >
            <Tag
              color="cyan"
              style={{ margin: 0, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}
              data-testid={`teacher-active-class-${cls.classId}`}
            >
              {cls.classId}
              {cls.studentCount > 0 ? ` (${cls.studentCount} HV)` : ''}
            </Tag>
          </Tooltip>
        ))}
      </div>
    );
  };

  const renderWorkflowSubtext = (record) => {
    if (record.status === PAYROLL_STATUS.DRAFT_AUTO) {
      return (
        <Text type="warning" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
          {isEnglish ? 'Not yet reviewed by Academic' : 'Chưa được Giáo vụ rà soát'}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.REVIEWING) {
      return (
        <Text style={{ fontSize: 11, color: '#08979c', whiteSpace: 'nowrap' }}>
          {isEnglish
            ? 'Academic adjusting • Not sent to Director'
            : 'GV đang cập nhật • Chưa gửi GĐ'}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.PENDING && record.academicReviewedByName) {
      return (
        <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
          {isEnglish
            ? `Reviewed by ${record.academicReviewedByName}`
            : `GV rà soát: ${record.academicReviewedByName}`}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.APPROVED && record.directorApprovedByName) {
      return (
        <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
          {isEnglish
            ? `Approved by ${record.directorApprovedByName}`
            : `GĐ duyệt: ${record.directorApprovedByName}`}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.PAID && record.disbursedByName) {
      return (
        <Text type="success" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
          {isEnglish
            ? `Paid by ${record.disbursedByName}`
            : `KT chi: ${record.disbursedByName}`}
        </Text>
      );
    }
    return null;
  };

  const canEditRecordAdjustment = (record) =>
    canReviewAcademic &&
    [PAYROLL_STATUS.DRAFT_AUTO, PAYROLL_STATUS.REVIEWING, PAYROLL_STATUS.PENDING].includes(
      record.status
    );

  // Các nút luồng duyệt cấp Kỳ lương (Chốt gửi GĐ / GĐ Duyệt / Trả lại / KT Chi / Lịch sử / Phiếu Lương)
  const renderPeriodWorkflowActions = (record, fullWidth = false, includeFallbackAdjust = false) => {
    const canSubmitToDirector =
      canReviewAcademic &&
      [PAYROLL_STATUS.DRAFT_AUTO, PAYROLL_STATUS.REVIEWING].includes(record.status);
    const logCount = Array.isArray(record.auditLogs) ? record.auditLogs.length : 0;

    return (
      <Space wrap size={[6, 6]} style={fullWidth ? { width: '100%' } : undefined}>
        {includeFallbackAdjust && canEditRecordAdjustment(record) && (
          <Button
            size={fullWidth ? 'middle' : 'small'}
            icon={<EditOutlined />}
            onClick={() => onOpenAdjust?.(record, '')}
            style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
            data-testid={`btn-adjust-${record.id}`}
          >
            {isEnglish ? 'Bonus / Deduct' : 'Thưởng / Trừ'}
          </Button>
        )}

        {canSubmitToDirector && (
          <Button
            size={fullWidth ? 'middle' : 'small'}
            type="primary"
            icon={<SendOutlined />}
            onClick={() => onLockPayroll?.(record)}
            style={{
              background: '#722ed1',
              borderColor: '#722ed1',
              minHeight: fullWidth ? 40 : undefined,
              borderRadius: 6,
            }}
            data-testid={`btn-submit-review-${record.id}`}
          >
            {isEnglish ? 'Submit to Director' : 'Chốt gửi GĐ'}
          </Button>
        )}

        {canApprove && record.status === PAYROLL_STATUS.PENDING && (
          <>
            <Button
              size={fullWidth ? 'middle' : 'small'}
              type="primary"
              icon={<CheckOutlined />}
              onClick={() => onApprove?.(record)}
              style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
              data-testid={`btn-director-approve-${record.id}`}
            >
              {isEnglish ? 'Director Approve' : 'GĐ Duyệt'}
            </Button>
            <Popconfirm
              title={
                isEnglish
                  ? 'Return this payroll to Academic for re-review?'
                  : 'Trả phiếu lương về Giáo vụ rà soát lại?'
              }
              onConfirm={() => onReturnToAcademic?.(record)}
              okText={isEnglish ? 'Return' : 'Trả lại'}
              cancelText={isEnglish ? 'Cancel' : 'Hủy'}
            >
              <Button
                size={fullWidth ? 'middle' : 'small'}
                danger
                icon={<RollbackOutlined />}
                style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
                data-testid={`btn-director-return-${record.id}`}
              >
                {isEnglish ? 'Return' : 'Trả lại GV'}
              </Button>
            </Popconfirm>
          </>
        )}

        {canDisburse && record.status === PAYROLL_STATUS.APPROVED && (
          <Popconfirm
            title={
              isEnglish
                ? `Confirm final salary disbursement for ${record.teacherName}?`
                : `Xác nhận Kế toán đã chi lương cho ${record.teacherName}?`
            }
            onConfirm={() => onDisburse?.(record)}
            okText={isEnglish ? 'Confirm Paid' : 'Xác nhận đã chi'}
            cancelText={isEnglish ? 'Cancel' : 'Hủy'}
          >
            <Button
              size={fullWidth ? 'middle' : 'small'}
              type="primary"
              style={{
                background: '#52c41a',
                borderColor: '#52c41a',
                minHeight: fullWidth ? 40 : undefined,
                borderRadius: 6,
              }}
              icon={<DollarOutlined />}
              data-testid={`btn-accountant-disburse-${record.id}`}
            >
              {isEnglish ? 'Mark Paid' : 'Tick Chi lương'}
            </Button>
          </Popconfirm>
        )}

        <Badge count={logCount} size="small" offset={[-4, 2]}>
          <Button
            size={fullWidth ? 'middle' : 'small'}
            icon={<HistoryOutlined />}
            onClick={() => onOpenAuditLog?.(record)}
            style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
            data-testid={`btn-audit-log-${record.id}`}
          >
            {isEnglish ? 'Log' : 'Lịch sử'}
          </Button>
        </Badge>

        <Button
          size={fullWidth ? 'middle' : 'small'}
          icon={<PrinterOutlined />}
          onClick={() => onShowPaySlip(record)}
          style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
        >
          {t('contracts.table.btnPaySlip')}
        </Button>
      </Space>
    );
  };

  const getResolvedClassBreakdown = (record, grp) => {
    if (Array.isArray(record.classRows)) {
      return {
        classRows: record.classRows,
        generalAdjustments: record.generalAdjustments || null,
      };
    }
    return PayrollAggregationService.buildClassRowsForPayroll(record, grp.activeClasses || []);
  };

  const filterBar = (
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
      {onStatusFilterChange && (
        <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
          <Segmented
            value={statusFilter}
            onChange={onStatusFilterChange}
            options={[
              {
                value: 'ALL',
                label: `${isEnglish ? 'All' : 'Tất cả'} (${statusCounts.ALL ?? payrolls.length})`,
              },
              {
                value: PAYROLL_STATUS.DRAFT_AUTO,
                label: `${isEnglish ? 'Unreviewed' : 'Chưa GV rà soát'} (${statusCounts[PAYROLL_STATUS.DRAFT_AUTO] ?? 0})`,
              },
              {
                value: PAYROLL_STATUS.REVIEWING,
                label: `${isEnglish ? 'Reviewing' : 'GV đang rà soát'} (${statusCounts[PAYROLL_STATUS.REVIEWING] ?? 0})`,
              },
              {
                value: PAYROLL_STATUS.PENDING,
                label: `${isEnglish ? 'Pending Director' : 'Chờ GĐ duyệt'} (${statusCounts[PAYROLL_STATUS.PENDING] ?? 0})`,
              },
              {
                value: PAYROLL_STATUS.APPROVED,
                label: `${isEnglish ? 'Pending Payment' : 'Chờ KT chi'} (${statusCounts[PAYROLL_STATUS.APPROVED] ?? 0})`,
              },
              {
                value: PAYROLL_STATUS.PAID,
                label: `${isEnglish ? 'Paid' : 'Đã chi'} (${statusCounts[PAYROLL_STATUS.PAID] ?? 0})`,
              },
            ]}
          />
        </div>
      )}

      {teacherGroups.length > 0 && (
        <Button
          size={isMobile ? 'middle' : 'small'}
          icon={isAllExpanded ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
          onClick={handleToggleExpandAll}
          block={isMobile}
          style={{ minHeight: isMobile ? 40 : 32, borderRadius: 6 }}
          data-testid="btn-toggle-all-teachers"
        >
          {isAllExpanded
            ? isEnglish
              ? 'Collapse All Teachers'
              : 'Thu gọn tất cả'
            : isEnglish
              ? `Expand All (${teacherGroups.length})`
              : `Sổ xuống tất cả (${teacherGroups.length} GV)`}
        </Button>
      )}
    </div>
  );

  // Phần sổ xuống trên Desktop: Mỗi Kỳ lương gồm BẢNG TỪNG HÀNG THEO TỪNG LỚP HỌC (Thưởng chuyên cần / Trừ theo lớp)
  const renderExpandedMonthlyRows = (grp) => (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      data-testid={`teacher-expanded-months-${grp.teacherId}`}
    >
      {grp.monthlyRecords.map((record) => {
        const { classRows, generalAdjustments } = getResolvedClassBreakdown(record, grp);
        const allowAdjust = canEditRecordAdjustment(record);

        return (
          <div
            key={record.id}
            style={{
              background: '#ffffff',
              border: '1px solid #dbeafe',
              borderLeft: '4px solid #2563eb',
              borderRadius: 8,
              overflow: 'hidden',
            }}
            data-testid={`payroll-month-row-${record.id}`}
          >
            {/* Thanh tiêu đề Kỳ lương & Luồng duyệt kỳ */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                padding: '8px 12px',
                background: '#f0f7ff',
                borderBottom: '1px solid #dbeafe',
              }}
            >
              <Space wrap size={8}>
                <Tag color="blue" style={{ margin: 0, fontWeight: 700, fontSize: 12 }}>
                  {isEnglish ? `Period ${record.month}` : `Kỳ lương ${record.month}`}
                </Tag>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {record.id}
                </Text>
                {renderStatusTag(record.status)}
                {renderWorkflowSubtext(record)}
              </Space>

              <Space wrap size={10}>
                <Text style={{ fontSize: 13 }}>
                  {isEnglish ? 'Period Total:' : 'Tổng kỳ:'}{' '}
                  <Text strong style={{ fontSize: 15, color: '#722ed1', whiteSpace: 'nowrap' }}>
                    {formatCurrency(record.totalSalary)}
                  </Text>{' '}
                  <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                    ({record.totalSessions} {isEnglish ? 'sess.' : 'buổi'})
                  </Text>
                </Text>
                {renderPeriodWorkflowActions(record, false, classRows.length === 0)}
              </Space>
            </div>

            {/* Bảng chi tiết từng lớp học trên từng hàng riêng biệt */}
            {classRows.length > 0 && (
              <div style={{ padding: '4px 12px 8px' }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: allowAdjust
                      ? 'minmax(180px, 1.5fr) minmax(135px, 1.1fr) minmax(130px, 1fr) minmax(130px, 1fr) minmax(115px, 0.9fr) auto'
                      : 'minmax(200px, 1.6fr) minmax(150px, 1.2fr) minmax(140px, 1.1fr) minmax(140px, 1.1fr) minmax(120px, 1fr)',
                    gap: 8,
                    padding: '6px 4px',
                    borderBottom: '1px solid #e2e8f0',
                    fontSize: 11,
                    fontWeight: 600,
                    color: '#64748b',
                  }}
                >
                  <div>{isEnglish ? 'Class (1 Row / Class)' : 'Lớp giảng dạy (Từng lớp)'}</div>
                  <div>{isEnglish ? 'Sessions × Rate' : 'Buổi dạy × Đơn giá'}</div>
                  <div>{isEnglish ? 'Attendance Bonus (+)' : 'Thưởng chuyên cần (+)'}</div>
                  <div>{isEnglish ? 'Class Deduction (-)' : 'Khấu trừ theo lớp (-)'}</div>
                  <div style={{ textAlign: 'right' }}>
                    {isEnglish ? 'Class Subtotal' : 'Thành tiền lớp'}
                  </div>
                  {allowAdjust && (
                    <div style={{ textAlign: 'right' }}>
                      {isEnglish ? 'Class Action' : 'Thưởng / Trừ lớp'}
                    </div>
                  )}
                </div>

                {classRows.map((clsRow, cIdx) => {
                  const cleanClassName = String(clsRow.className || '')
                    .replace(/\s*\((Zoom|Live Zoom)\)/gi, '')
                    .trim();
                  return (
                    <div
                      key={clsRow.key}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: allowAdjust
                          ? 'minmax(180px, 1.5fr) minmax(135px, 1.1fr) minmax(130px, 1fr) minmax(130px, 1fr) minmax(115px, 0.9fr) auto'
                          : 'minmax(200px, 1.6fr) minmax(150px, 1.2fr) minmax(140px, 1.1fr) minmax(140px, 1.1fr) minmax(120px, 1fr)',
                        gap: 8,
                        alignItems: 'center',
                        padding: '8px 4px',
                        borderBottom:
                          cIdx < classRows.length - 1 || generalAdjustments
                            ? '1px dashed #e2e8f0'
                            : 'none',
                      }}
                      data-testid={`payroll-class-row-${record.id}-${clsRow.classId}`}
                    >
                      {/* Cột 1: Mã lớp & Tên lớp */}
                      <div style={{ minWidth: 0 }}>
                        <Space size={6} wrap>
                          <Tag color="cyan" style={{ margin: 0, fontWeight: 700 }}>
                            {clsRow.classId}
                          </Tag>
                          {clsRow.studentCount > 0 && (
                            <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                              ({clsRow.studentCount} HV)
                            </Text>
                          )}
                        </Space>
                        {cleanClassName && cleanClassName !== clsRow.classId && (
                          <Text
                            type="secondary"
                            style={{ fontSize: 11, display: 'block', marginTop: 2 }}
                            ellipsis={{ tooltip: cleanClassName }}
                          >
                            {cleanClassName}
                          </Text>
                        )}
                      </div>

                      {/* Cột 2: Số buổi × Đơn giá = Lương ca dạy */}
                      <div>
                        <Text strong style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                          {clsRow.sessionsCount} {isEnglish ? 'sess.' : 'buổi'} ×{' '}
                          {formatCurrency(clsRow.ratePerSession)}
                        </Text>
                        <Text
                          type="secondary"
                          style={{ fontSize: 11, display: 'block', whiteSpace: 'nowrap' }}
                        >
                          = {formatCurrency(clsRow.teachingSalary)}
                        </Text>
                      </div>

                      {/* Cột 3: Thưởng chuyên cần / Cộng theo lớp */}
                      <div style={{ minWidth: 0 }}>
                        {clsRow.classBonus > 0 ? (
                          <>
                            <Text type="success" strong style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
                              +{formatCurrency(clsRow.classBonus)}
                            </Text>
                            {clsRow.classSlips
                              .filter((s) => s.type === 'INCREASE')
                              .map((s) => (
                                <Text
                                  key={s.id}
                                  type="secondary"
                                  style={{ fontSize: 11, display: 'block' }}
                                  ellipsis={{ tooltip: s.reason }}
                                >
                                  {s.reason}
                                </Text>
                              ))}
                          </>
                        ) : (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            —
                          </Text>
                        )}
                      </div>

                      {/* Cột 4: Khấu trừ theo lớp */}
                      <div style={{ minWidth: 0 }}>
                        {clsRow.classDeduction > 0 ? (
                          <>
                            <Text type="danger" strong style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
                              -{formatCurrency(clsRow.classDeduction)}
                            </Text>
                            {clsRow.classSlips
                              .filter((s) => s.type === 'DECREASE')
                              .map((s) => (
                                <Text
                                  key={s.id}
                                  type="secondary"
                                  style={{ fontSize: 11, display: 'block' }}
                                  ellipsis={{ tooltip: s.reason }}
                                >
                                  {s.reason}
                                </Text>
                              ))}
                          </>
                        ) : (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            —
                          </Text>
                        )}
                      </div>

                      {/* Cột 5: Thành tiền lớp */}
                      <div style={{ textAlign: 'right' }}>
                        <Text
                          strong
                          style={{ fontSize: 14, color: '#722ed1', whiteSpace: 'nowrap' }}
                        >
                          {formatCurrency(clsRow.classNetSalary)}
                        </Text>
                      </div>

                      {/* Cột 6: Nút Thưởng / Trừ trực tiếp cho lớp này */}
                      {allowAdjust && (
                        <div style={{ textAlign: 'right' }}>
                          <Button
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => onOpenAdjust?.(record, clsRow.classId)}
                            style={{ borderRadius: 6, whiteSpace: 'nowrap' }}
                            data-testid={
                              cIdx === 0
                                ? `btn-adjust-${record.id}`
                                : `btn-adjust-${record.id}-${clsRow.classId}`
                            }
                            data-class-adjust={`${record.id}-${clsRow.classId}`}
                          >
                            {isEnglish ? 'Bonus / Deduct' : 'Thưởng / Trừ'}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Dòng điều chỉnh chung kỳ (tương thích dữ liệu cũ chưa gắn mã lớp) */}
                {generalAdjustments && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      padding: '6px 8px',
                      marginTop: 4,
                      background: '#f8fafc',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  >
                    <Space wrap size={6}>
                      <Tag style={{ margin: 0 }}>
                        {isEnglish ? 'General / Unassigned' : 'Khoản chung kỳ'}
                      </Tag>
                      {generalAdjustments.unassignedSessions > 0 && (
                        <Text style={{ fontSize: 12 }}>
                          {generalAdjustments.unassignedSessions} {isEnglish ? 'sess.' : 'buổi'} (
                          {formatCurrency(generalAdjustments.unassignedTeachingSalary)})
                        </Text>
                      )}
                      {generalAdjustments.bonus > 0 && (
                        <Text type="success" strong style={{ fontSize: 12 }}>
                          +{formatCurrency(generalAdjustments.bonus)}
                        </Text>
                      )}
                      {generalAdjustments.deduction > 0 && (
                        <Text type="danger" strong style={{ fontSize: 12 }}>
                          -{formatCurrency(generalAdjustments.deduction)}
                        </Text>
                      )}
                      {generalAdjustments.reasonText && (
                        <Text
                          type="secondary"
                          style={{ fontSize: 11, maxWidth: 320 }}
                          ellipsis={{ tooltip: generalAdjustments.reasonText }}
                        >
                          ({generalAdjustments.reasonText})
                        </Text>
                      )}
                    </Space>
                    {allowAdjust && (
                      <Button
                        size="small"
                        type="dashed"
                        icon={<EditOutlined />}
                        onClick={() => onOpenAdjust?.(record, '')}
                      >
                        {isEnglish ? 'Edit General Slips' : 'Phiếu chung'}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const groupColumns = [
    {
      title: isEnglish ? 'Native Teacher & Active Classes' : 'Giáo viên & Lớp đang dạy',
      dataIndex: 'teacherName',
      key: 'teacherName',
      width: '35%',
      render: (name, grp) => {
        const expanded = expandedTeacherIds.includes(grp.teacherId);
        return (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  background: expanded ? '#dbeafe' : '#f1f5f9',
                  color: expanded ? '#1d4ed8' : '#475569',
                  fontSize: 11,
                }}
              >
                {expanded ? <DownOutlined /> : <RightOutlined />}
              </span>
              <Text strong style={{ fontSize: 15, color: '#0f172a' }}>
                {name}
              </Text>
              <Tag style={{ margin: 0, fontSize: 11 }}>{grp.teacherId}</Tag>
            </div>
            {renderActiveClassesBadges(grp.activeClasses)}
          </div>
        );
      },
    },
    {
      title: isEnglish ? 'Periods & Total Sessions' : 'Số kỳ & Tổng buổi dạy',
      key: 'periodsAndSessions',
      width: '20%',
      render: (_, grp) => (
        <div>
          <Tag color="blue" style={{ margin: 0, whiteSpace: 'nowrap' }}>
            {grp.monthsCount} {isEnglish ? (grp.monthsCount > 1 ? 'months' : 'month') : 'kỳ'}:{' '}
            {grp.monthsList.slice(0, 2).join(', ')}
            {grp.monthsList.length > 2 ? ` +${grp.monthsList.length - 2}` : ''}
          </Tag>
          <div style={{ fontSize: 12, color: '#475569', marginTop: 5, whiteSpace: 'nowrap' }}>
            <Text strong>{grp.totalSessions}</Text> {t('contracts.table.unitSessions')} ×{' '}
            {formatCurrency(grp.ratePerSession)}
          </div>
        </div>
      ),
    },
    {
      title: isEnglish ? 'Total Net Payout' : 'Tổng thực lĩnh',
      dataIndex: 'totalSalary',
      key: 'totalSalary',
      width: '18%',
      render: (val, grp) => (
        <div>
          <Text style={{ fontSize: 16, fontWeight: 700, color: '#722ed1', whiteSpace: 'nowrap' }}>
            {formatCurrency(val)}
          </Text>
          {(grp.totalBonus > 0 || grp.totalDeduction > 0) && (
            <div style={{ fontSize: 11, marginTop: 2 }}>
              {grp.totalBonus > 0 && (
                <Text type="success" style={{ marginRight: 6, whiteSpace: 'nowrap' }}>
                  +{formatCurrency(grp.totalBonus)}
                </Text>
              )}
              {grp.totalDeduction > 0 && (
                <Text type="danger" style={{ whiteSpace: 'nowrap' }}>
                  -{formatCurrency(grp.totalDeduction)}
                </Text>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      title: isEnglish ? 'Workflow Status & Class Rows' : 'Trạng thái & Sổ từng lớp',
      key: 'statusAndToggle',
      width: '27%',
      render: (_, grp) => {
        const expanded = expandedTeacherIds.includes(grp.teacherId);
        const clsCount = Array.isArray(grp.activeClasses) ? grp.activeClasses.length : 0;
        return (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div>{renderGroupStatusSummary(grp)}</div>
            <Button
              size="small"
              type={expanded ? 'default' : 'primary'}
              ghost={!expanded}
              icon={expanded ? <DownOutlined /> : <RightOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                toggleTeacher(grp.teacherId);
              }}
              style={{ borderRadius: 6, whiteSpace: 'nowrap' }}
              data-testid={`btn-toggle-teacher-${grp.teacherId}`}
            >
              {expanded
                ? isEnglish
                  ? 'Collapse'
                  : 'Thu gọn'
                : isEnglish
                  ? `Expand (${clsCount} classes)`
                  : `Sổ xuống (${clsCount} lớp)`}
            </Button>
          </div>
        );
      },
    },
  ];

  if (isMobile) {
    return (
      <div>
        {filterBar}
        {teacherGroups.length === 0 ? (
          <Empty
            description={t('contracts.table.emptyPayrolls')}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            data-testid="teacher-payroll-mobile-list"
          >
            {teacherGroups.map((grp) => {
              const expanded = expandedTeacherIds.includes(grp.teacherId);
              const clsCount = Array.isArray(grp.activeClasses) ? grp.activeClasses.length : 0;
              return (
                <Card
                  key={grp.teacherId}
                  size="small"
                  style={{ borderRadius: 10, border: '1px solid #cbd5e1' }}
                  styles={{ body: { padding: 14 } }}
                  data-testid={`teacher-group-card-${grp.teacherId}`}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <Space size={6} wrap>
                        <Text strong style={{ fontSize: 15 }}>
                          {grp.teacherName}
                        </Text>
                        <Tag style={{ margin: 0, fontSize: 11 }}>{grp.teacherId}</Tag>
                      </Space>
                      {renderActiveClassesBadges(grp.activeClasses)}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <Text
                        strong
                        style={{
                          fontSize: 16,
                          color: '#722ed1',
                          whiteSpace: 'nowrap',
                          display: 'block',
                        }}
                      >
                        {formatCurrency(grp.totalSalary)}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                        {clsCount} {isEnglish ? 'classes' : 'lớp'} • {grp.totalSessions}{' '}
                        {isEnglish ? 'sess.' : 'buổi'}
                      </Text>
                    </div>
                  </div>

                  <div style={{ marginBottom: 10 }}>{renderGroupStatusSummary(grp)}</div>

                  <Button
                    block
                    type={expanded ? 'default' : 'primary'}
                    ghost={!expanded}
                    icon={expanded ? <DownOutlined /> : <RightOutlined />}
                    onClick={() => toggleTeacher(grp.teacherId)}
                    style={{ minHeight: 40, borderRadius: 8 }}
                    data-testid={`btn-toggle-teacher-${grp.teacherId}`}
                  >
                    {expanded
                      ? isEnglish
                        ? `Collapse (${clsCount} classes)`
                        : `Thu gọn (${clsCount} lớp)`
                      : isEnglish
                        ? `Expand ${clsCount} Classes`
                        : `Sổ xuống chi tiết ${clsCount} lớp`}
                  </Button>

                  {expanded && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: '1px dashed #cbd5e1',
                      }}
                      data-testid={`teacher-expanded-months-${grp.teacherId}`}
                    >
                      {grp.monthlyRecords.map((record) => {
                        const { classRows, generalAdjustments } = getResolvedClassBreakdown(
                          record,
                          grp
                        );
                        const allowAdjust = canEditRecordAdjustment(record);
                        return (
                          <div
                            key={record.id}
                            style={{
                              background: '#f8fafc',
                              border: '1px solid #dbeafe',
                              borderRadius: 8,
                              padding: 10,
                            }}
                            data-testid={`payroll-month-row-${record.id}`}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                gap: 8,
                                marginBottom: 8,
                              }}
                            >
                              <div>
                                <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
                                  {isEnglish ? `Period ${record.month}` : `Kỳ ${record.month}`}
                                </Tag>
                                <Text
                                  type="secondary"
                                  style={{ fontSize: 11, display: 'block', marginTop: 2 }}
                                >
                                  {record.id}
                                </Text>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                {renderStatusTag(record.status)}
                                <Text
                                  strong
                                  style={{
                                    fontSize: 15,
                                    color: '#722ed1',
                                    display: 'block',
                                    marginTop: 2,
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {formatCurrency(record.totalSalary)}
                                </Text>
                              </div>
                            </div>

                            {/* Danh sách từng thẻ Lớp học riêng biệt trên Mobile */}
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                                marginBottom: 10,
                              }}
                            >
                              {classRows.map((clsRow, cIdx) => (
                                <div
                                  key={clsRow.key}
                                  style={{
                                    background: '#ffffff',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 8,
                                    padding: 10,
                                  }}
                                  data-testid={`payroll-class-row-${record.id}-${clsRow.classId}`}
                                >
                                  <div
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      gap: 6,
                                      marginBottom: 4,
                                    }}
                                  >
                                    <Space size={6}>
                                      <Tag color="cyan" style={{ margin: 0, fontWeight: 700 }}>
                                        {clsRow.classId}
                                      </Tag>
                                      <Text style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                        {clsRow.sessionsCount} {isEnglish ? 'sess.' : 'buổi'} ×{' '}
                                        {formatCurrency(clsRow.ratePerSession)}
                                      </Text>
                                    </Space>
                                    <Text
                                      strong
                                      style={{
                                        fontSize: 14,
                                        color: '#722ed1',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {formatCurrency(clsRow.classNetSalary)}
                                    </Text>
                                  </div>

                                  {(clsRow.classBonus > 0 || clsRow.classDeduction > 0) && (
                                    <div style={{ fontSize: 11, marginBottom: 6 }}>
                                      {clsRow.classBonus > 0 && (
                                        <Text
                                          type="success"
                                          strong
                                          style={{ marginRight: 8, whiteSpace: 'nowrap' }}
                                        >
                                          +{formatCurrency(clsRow.classBonus)}
                                        </Text>
                                      )}
                                      {clsRow.classDeduction > 0 && (
                                        <Text
                                          type="danger"
                                          strong
                                          style={{ whiteSpace: 'nowrap' }}
                                        >
                                          -{formatCurrency(clsRow.classDeduction)}
                                        </Text>
                                      )}
                                      {clsRow.classReasonText && (
                                        <Text
                                          type="secondary"
                                          style={{ display: 'block', fontSize: 11 }}
                                        >
                                          {clsRow.classReasonText}
                                        </Text>
                                      )}
                                    </div>
                                  )}

                                  {allowAdjust && (
                                    <Button
                                      block
                                      size="middle"
                                      icon={<EditOutlined />}
                                      onClick={() => onOpenAdjust?.(record, clsRow.classId)}
                                      style={{ minHeight: 40, borderRadius: 6, marginTop: 4 }}
                                      data-testid={
                                        cIdx === 0
                                          ? `btn-adjust-${record.id}`
                                          : `btn-adjust-${record.id}-${clsRow.classId}`
                                      }
                                      data-class-adjust={`${record.id}-${clsRow.classId}`}
                                    >
                                      {isEnglish
                                        ? `Bonus / Deduct (${clsRow.classId})`
                                        : `Thưởng chuyên cần / Trừ (${clsRow.classId})`}
                                    </Button>
                                  )}
                                </div>
                              ))}

                              {generalAdjustments &&
                                (generalAdjustments.bonus > 0 ||
                                  generalAdjustments.deduction > 0 ||
                                  generalAdjustments.unassignedSessions > 0) && (
                                  <div
                                    style={{
                                      background: '#fff',
                                      border: '1px dashed #cbd5e1',
                                      borderRadius: 6,
                                      padding: '6px 10px',
                                      fontSize: 11,
                                    }}
                                  >
                                    <Text strong>
                                      {isEnglish ? 'General:' : 'Khoản chung kỳ:'}{' '}
                                    </Text>
                                    {generalAdjustments.bonus > 0 && (
                                      <Text type="success" style={{ marginRight: 6 }}>
                                        +{formatCurrency(generalAdjustments.bonus)}
                                      </Text>
                                    )}
                                    {generalAdjustments.deduction > 0 && (
                                      <Text type="danger">
                                        -{formatCurrency(generalAdjustments.deduction)}
                                      </Text>
                                    )}
                                  </div>
                                )}
                            </div>

                            {renderPeriodWorkflowActions(
                              record,
                              true,
                              classRows.length === 0
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {filterBar}
      <Table
        size="middle"
        columns={groupColumns}
        dataSource={teacherGroups}
        rowKey="teacherId"
        expandable={{
          expandedRowKeys: expandedTeacherIds,
          onExpand: (expanded, record) => {
            setExpandedTeacherIds((prev) =>
              expanded
                ? Array.from(new Set([...prev, record.teacherId]))
                : prev.filter((id) => id !== record.teacherId)
            );
          },
          expandRowByClick: true,
          showExpandColumn: false,
          expandedRowRender: (grp) =>
            expandedTeacherIds.includes(grp.teacherId) ? renderExpandedMonthlyRows(grp) : null,
        }}
        onRow={(record) => ({
          style: { cursor: 'pointer' },
          'data-testid': `teacher-group-row-${record.teacherId}`,
        })}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{
          emptyText: (
            <Empty
              description={t('contracts.table.emptyPayrolls')}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ),
        }}
      />
    </div>
  );
};

export default TeacherPayrollTable;
