import React, { useEffect, useMemo, useState } from 'react';
import {
  Table,
  Tag,
  Space,
  Rate,
  Button,
  Typography,
  Empty,
  Popover,
  Select,
  Grid,
} from 'antd';
import {
  GlobalOutlined,
  SoundOutlined,
  TranslationOutlined,
  CheckOutlined,
  PlayCircleOutlined,
  CommentOutlined,
  CalendarOutlined,
  FilterOutlined,
  SortAscendingOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import {
  EVALUATION_SORT_MODES,
  normalizeSessionEvaluationRecord,
} from '../models/attendance.model';

const { Text } = Typography;
const { useBreakpoint } = Grid;

export const SessionEvaluationTable = ({
  attendances = [],
  totalCount,
  classOptions = [],
  classFilter = 'ALL',
  onChangeClassFilter,
  sortBy = EVALUATION_SORT_MODES.DATE_DESC,
  onChangeSortBy,
  studentDisplayMap = {},
}) => {
  const { isEnglish, t } = useLanguage();
  const screens = useBreakpoint();
  const isMobile = !screens.md;

  // Hỗ trợ hoạt động độc lập cả khi truyền callback từ Controller lẫn khi dùng nội bộ
  const [localClassFilter, setLocalClassFilter] = useState('ALL');
  const [localSortBy, setLocalSortBy] = useState(EVALUATION_SORT_MODES.DATE_DESC);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  const effectiveClassFilter = onChangeClassFilter ? classFilter : localClassFilter;
  const effectiveSortBy = onChangeSortBy ? sortBy : localSortBy;

  const handleClassChange = (val) => {
    const nextVal = val || 'ALL';
    if (onChangeClassFilter) {
      onChangeClassFilter(nextVal);
    } else {
      setLocalClassFilter(nextVal);
    }
    setCurrentPage(1);
  };

  const handleSortChange = (val) => {
    const nextSort = val || EVALUATION_SORT_MODES.DATE_DESC;
    if (onChangeSortBy) {
      onChangeSortBy(nextSort);
    } else {
      setLocalSortBy(nextSort);
    }
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    handleClassChange('ALL');
    handleSortChange(EVALUATION_SORT_MODES.DATE_DESC);
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [effectiveClassFilter, effectiveSortBy]);

  const normalizedData = useMemo(
    () =>
      (attendances || []).map((rec) =>
        rec && rec.displayDate && typeof rec.presentCount === 'number'
          ? rec
          : normalizeSessionEvaluationRecord(rec)
      ),
    [attendances]
  );

  const effectiveTotal = typeof totalCount === 'number' ? totalCount : normalizedData.length;
  const isFilteredOrCustomSorted =
    effectiveClassFilter !== 'ALL' || effectiveSortBy !== EVALUATION_SORT_MODES.DATE_DESC;

  const classSelectOptions = useMemo(
    () => [
      {
        value: 'ALL',
        label: isEnglish
          ? `All Classrooms (${effectiveTotal})`
          : `Tất cả lớp học (${effectiveTotal})`,
      },
      ...(classOptions || []).map((opt) => ({
        value: opt.value,
        label: `${opt.label} (${opt.count})`,
      })),
    ],
    [classOptions, effectiveTotal, isEnglish]
  );

  const sortSelectOptions = useMemo(
    () => [
      {
        value: EVALUATION_SORT_MODES.DATE_DESC,
        label: isEnglish ? 'Sort: Date (Newest → Oldest)' : 'Sắp xếp: Ngày học (Mới nhất → Cũ nhất)',
      },
      {
        value: EVALUATION_SORT_MODES.DATE_ASC,
        label: isEnglish ? 'Sort: Date (Oldest → Newest)' : 'Sắp xếp: Ngày học (Cũ nhất → Mới nhất)',
      },
      {
        value: EVALUATION_SORT_MODES.CLASS_ASC,
        label: isEnglish ? 'Sort: Classroom (A → Z)' : 'Sắp xếp: Theo lớp học (A → Z)',
      },
      {
        value: EVALUATION_SORT_MODES.CLASS_DESC,
        label: isEnglish ? 'Sort: Classroom (Z → A)' : 'Sắp xếp: Theo lớp học (Z → A)',
      },
    ],
    [isEnglish]
  );

  const handleTableChange = (paginationInfo, _filters, sorter) => {
    if (paginationInfo?.current) {
      setCurrentPage(paginationInfo.current);
    }
    if (paginationInfo?.pageSize && paginationInfo.pageSize !== pageSize) {
      setPageSize(paginationInfo.pageSize);
      setCurrentPage(1);
    }

    // Đồng bộ 2 chiều khi bấm trực tiếp lên tiêu đề cột Session Date hoặc Online Classroom
    if (sorter && sorter.columnKey) {
      if (sorter.columnKey === 'date') {
        const nextMode =
          sorter.order === 'ascend'
            ? EVALUATION_SORT_MODES.DATE_ASC
            : EVALUATION_SORT_MODES.DATE_DESC;
        if (nextMode !== effectiveSortBy) {
          handleSortChange(nextMode);
        }
      } else if (sorter.columnKey === 'className') {
        const nextMode =
          sorter.order === 'descend'
            ? EVALUATION_SORT_MODES.CLASS_DESC
            : sorter.order === 'ascend'
            ? EVALUATION_SORT_MODES.CLASS_ASC
            : EVALUATION_SORT_MODES.DATE_DESC;
        if (nextMode !== effectiveSortBy) {
          handleSortChange(nextMode);
        }
      }
    }
  };

  const formatStudentLabel = (sid) => {
    const info = studentDisplayMap?.[sid];
    if (!info) return sid;
    const displayName =
      info.englishName && info.name && info.englishName !== info.name
        ? `${info.englishName} (${info.name})`
        : info.englishName || info.name || sid;
    return info.code && info.code !== displayName ? `${displayName} · ${info.code}` : displayName;
  };

  const columns = useMemo(
    () => [
      {
        title: isEnglish ? 'Session Date' : 'Ngày Học',
        dataIndex: 'displayDate',
        key: 'date',
        width: 132,
        sorter: true,
        sortOrder:
          effectiveSortBy === EVALUATION_SORT_MODES.DATE_DESC
            ? 'descend'
            : effectiveSortBy === EVALUATION_SORT_MODES.DATE_ASC
            ? 'ascend'
            : null,
        showSorterTooltip: {
          title: isEnglish ? 'Click to sort by Session Date' : 'Bấm để sắp xếp theo Ngày học',
        },
        render: (displayDate, record) => (
          <Space size={6} style={{ whiteSpace: 'nowrap' }}>
            <CalendarOutlined style={{ color: '#1677ff', fontSize: 13 }} />
            <Text
              strong
              style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
              data-testid="session-evaluation-date-cell"
            >
              {displayDate || record.date || '—'}
            </Text>
          </Space>
        ),
      },
      {
        title: isEnglish ? 'Online Classroom' : 'Lớp Học Trực Tuyến',
        dataIndex: 'className',
        key: 'className',
        width: 210,
        sorter: true,
        sortOrder:
          effectiveSortBy === EVALUATION_SORT_MODES.CLASS_ASC
            ? 'ascend'
            : effectiveSortBy === EVALUATION_SORT_MODES.CLASS_DESC
            ? 'descend'
            : null,
        showSorterTooltip: {
          title: isEnglish ? 'Click to sort by Classroom' : 'Bấm để sắp xếp theo Lớp học',
        },
        render: (text) => (
          <Text strong style={{ color: '#1677ff' }} data-testid="session-evaluation-class-cell">
            {text || '—'}
          </Text>
        ),
      },
      {
        title: isEnglish ? 'Native Teacher' : 'Giáo Viên Bản Xứ',
        dataIndex: 'teacherName',
        key: 'teacherName',
        width: 135,
        render: (tName) => (
          <Tag
            color="geekblue"
            style={{
              whiteSpace: 'nowrap',
               wordBreak: 'keep-all',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              margin: 0,
            }}
          >
            <GlobalOutlined />
            <span>{tName || 'Teacher'}</span>
          </Tag>
        ),
      },
      {
        title: isEnglish ? 'Class Attendance' : 'Điểm Danh Lớp Học',
        key: 'attendance',
        width: 185,
        render: (_, record) => {
          const present = Number.isFinite(Number(record.presentCount))
            ? Number(record.presentCount)
            : 0;
          const absent = Number.isFinite(Number(record.absentCount))
            ? Number(record.absentCount)
            : 0;
          const unmarked = Number.isFinite(Number(record.unmarkedCount))
            ? Number(record.unmarkedCount)
            : 0;
          return (
            <Space size={[4, 4]} wrap data-testid="session-evaluation-attendance-cell">
              <Tag color="green" style={{ whiteSpace: 'nowrap', wordBreak: 'keep-all', margin: 0 }}>
                {isEnglish ? `Present: ${present}` : `Có mặt: ${present}`}
              </Tag>
              <Tag
                color={absent > 0 ? 'volcano' : 'default'}
                style={{ whiteSpace: 'nowrap', wordBreak: 'keep-all', margin: 0 }}
              >
                {isEnglish ? `Absent: ${absent}` : `Vắng: ${absent}`}
              </Tag>
              {unmarked > 0 && (
                <Tag style={{ whiteSpace: 'nowrap', wordBreak: 'keep-all', margin: 0 }}>
                  {t('classroom.unmarkedCount', { count: unmarked })}
                </Tag>
              )}
            </Space>
          );
        },
      },
      {
        title: isEnglish ? '4 Skills Evaluation (⭐ 1-5 Stars)' : 'Đánh Giá 4 Kỹ Năng (⭐ 1-5 Sao)',
        key: 'scores',
        width: 175,
        render: (_, record) =>
          record.sessionId && record.pronunciationScore == null ? (
            <Text type="secondary">—</Text>
          ) : (
            <Space direction="vertical" size={2} style={{ fontSize: 12 }}>
              <div style={{ whiteSpace: 'nowrap' }}>
                <Text type="secondary">
                  <SoundOutlined /> {isEnglish ? 'Pronunciation:' : 'Phát âm:'}
                </Text>{' '}
                <Rate disabled defaultValue={record.pronunciationScore || 5} style={{ fontSize: 12 }} />
              </div>
              <div style={{ whiteSpace: 'nowrap' }}>
                <Text type="secondary">
                  <TranslationOutlined /> {isEnglish ? 'Spelling:' : 'Chính tả:'}
                </Text>{' '}
                <Rate disabled defaultValue={record.spellingScore || 5} style={{ fontSize: 12 }} />
              </div>
              <div style={{ whiteSpace: 'nowrap' }}>
                <Text type="secondary">
                  <CheckOutlined /> {isEnglish ? 'Seriousness:' : 'Thái độ:'}
                </Text>{' '}
                <Rate disabled defaultValue={record.seriousnessScore || 5} style={{ fontSize: 12 }} />
              </div>
            </Space>
          ),
      },
      {
        title: isEnglish ? "Teacher's Feedback" : 'Nhận Xét Của Giáo Viên (English Feedback)',
        key: 'teacherFeedback',
        width: 210,
        render: (_, record) => {
          const text = record.teacherFeedback;
          if (text) {
            const isLong = text.length > 70;
            if (!isLong) {
              return <Text style={{ fontSize: 13, fontStyle: 'italic' }}>"{text}"</Text>;
            }
            return (
              <Popover
                title={isEnglish ? "Teacher's Detailed Feedback" : 'Nhận Xét Chi Tiết Của Giáo Viên'}
                content={
                  <div style={{ maxWidth: 360, lineHeight: 1.6, fontStyle: 'italic', padding: '4px 0' }}>
                    "{text}"
                  </div>
                }
                trigger="click"
              >
                <div
                  style={{ cursor: 'pointer' }}
                  title={isEnglish ? 'Click to read full feedback' : 'Bấm để đọc toàn bộ nhận xét'}
                >
                  <Text style={{ fontSize: 13, fontStyle: 'italic' }}>"{text.slice(0, 65)}..."</Text>
                  <div style={{ color: '#1890ff', fontSize: 11, fontWeight: 600, marginTop: 2 }}>
                    {isEnglish ? '🔍 Click for more details' : '🔍 Bấm để xem đầy đủ'}
                  </div>
                </div>
              </Popover>
            );
          }

          // Fallback: Trích xuất nhận xét từ studentEvaluations của các học viên
          const studentEvals = record.studentEvaluations || {};
          const evalEntries = Object.entries(studentEvals).filter(
            ([_, ev]) => ev?.comment && ev.comment.trim()
          );
          if (evalEntries.length > 0) {
            return (
              <Popover
                title={
                  <Space>
                    <CommentOutlined style={{ color: '#1677ff' }} />
                    <span>
                      {isEnglish
                        ? `Native Teacher Feedbacks (${evalEntries.length}) · ${record.displayDate || ''}`
                        : `Nhận Xét Từng Học Viên (${evalEntries.length}) · ${record.displayDate || ''}`}
                    </span>
                  </Space>
                }
                content={
                  <div style={{ maxWidth: 420, maxHeight: 320, overflowY: 'auto', padding: '4px 0' }}>
                    {evalEntries.map(([sid, ev]) => (
                      <div
                        key={sid}
                        style={{
                          marginBottom: 10,
                          paddingBottom: 8,
                          borderBottom: '1px solid #f0f0f0',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 2,
                          }}
                        >
                          <Text strong style={{ fontSize: 12, color: '#1677ff' }}>
                            {formatStudentLabel(sid)}
                          </Text>
                          <Rate disabled value={ev.stars || 5} style={{ fontSize: 11, flexShrink: 0 }} />
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: '#333',
                            fontStyle: 'italic',
                            lineHeight: '18px',
                          }}
                        >
                          "{ev.comment}"
                        </div>
                      </div>
                    ))}
                  </div>
                }
                trigger="click"
              >
                <Button
                  size="small"
                  type="dashed"
                  style={{
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#1677ff',
                    borderColor: '#91caff',
                    whiteSpace: 'nowrap',
                  }}
                  data-testid="session-student-feedbacks-btn"
                >
                  <Space size={4}>
                    <CommentOutlined />
                    <span>
                      {isEnglish
                        ? `${evalEntries.length} Student Feedbacks`
                        : `${evalEntries.length} Nhận xét chi tiết`}
                    </span>
                  </Space>
                </Button>
              </Popover>
            );
          }

          return <Text type="secondary">—</Text>;
        },
      },
      {
        title: isEnglish ? 'Recorded Video' : 'Video Ghi Hình',
        key: 'recording',
        width: 110,
        render: (_, record) =>
          record.recordingUrl ? (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<PlayCircleOutlined />}
              style={{ whiteSpace: 'nowrap' }}
              onClick={() => window.open(record.recordingUrl, '_blank')}
            >
              {isEnglish ? 'Watch Video' : 'Xem Video'}
            </Button>
          ) : (
            <Text type="secondary">N/A</Text>
          ),
      },
    ],
    [isEnglish, t, effectiveSortBy, studentDisplayMap]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Thanh Lọc theo Lớp & Sắp xếp theo Ngày / Lớp (Desktop & Mobile 100% Harmonized) */}
      <div
        data-testid="session-evaluation-filter-bar"
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: isMobile ? 'stretch' : 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: isMobile ? '10px 12px' : '10px 14px',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            alignItems: isMobile ? 'stretch' : 'center',
            flexWrap: 'wrap',
            gap: 10,
            flex: 1,
          }}
        >
          <Select
            data-testid="select-evaluation-class-filter"
            value={effectiveClassFilter}
            onChange={handleClassChange}
            options={classSelectOptions}
            suffixIcon={<FilterOutlined style={{ color: '#1677ff' }} />}
            showSearch
            optionFilterProp="label"
            style={{
              width: isMobile ? '100%' : 300,
              height: isMobile ? 40 : 36,
              borderRadius: 8,
            }}
          />

          <Select
            data-testid="select-evaluation-sort-by"
            value={effectiveSortBy}
            onChange={handleSortChange}
            options={sortSelectOptions}
            suffixIcon={<SortAscendingOutlined style={{ color: '#1677ff' }} />}
            style={{
              width: isMobile ? '100%' : 270,
              height: isMobile ? 40 : 36,
              borderRadius: 8,
            }}
          />

          {isFilteredOrCustomSorted && (
            <Button
              data-testid="btn-reset-evaluation-filters"
              icon={<ReloadOutlined />}
              onClick={handleResetFilters}
              style={{
                width: isMobile ? '100%' : 'auto',
                height: isMobile ? 40 : 36,
                borderRadius: 8,
              }}
            >
              {isEnglish ? 'Reset' : 'Đặt lại'}
            </Button>
          )}
        </div>

        <div
          data-testid="evaluation-result-summary"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isMobile ? 'space-between' : 'flex-end',
            whiteSpace: 'nowrap',
          }}
        >
          <Tag color="blue" style={{ margin: 0, borderRadius: 6, fontWeight: 600 }}>
            {isEnglish
              ? `Showing ${normalizedData.length} / ${effectiveTotal} sessions`
              : `Hiển thị ${normalizedData.length} / ${effectiveTotal} buổi học`}
          </Tag>
        </div>
      </div>

      <Table
        columns={columns}
        dataSource={normalizedData}
        rowKey={(r) => r.id || r.sessionId || `${r.dateIso}_${r.classId}`}
        onChange={handleTableChange}
        scroll={{ x: 1050 }}
        pagination={{
          current: currentPage,
          pageSize,
          showSizeChanger: !isMobile,
          pageSizeOptions: ['5', '8', '15', '30'],
        }}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                effectiveClassFilter !== 'ALL'
                  ? isEnglish
                    ? 'No session evaluations match the selected classroom.'
                    : 'Chưa có nhận xét buổi học nào thuộc lớp đang lọc.'
                  : isEnglish
                  ? 'No session evaluations recorded yet. Teachers can take attendance and evaluate live sessions above.'
                  : 'Chưa có buổi học nào được điểm danh. Giáo viên hoặc Giáo vụ có thể bấm "Điểm Danh" ở thẻ lớp phía trên.'
              }
            />
          ),
        }}
      />
    </div>
  );
};
