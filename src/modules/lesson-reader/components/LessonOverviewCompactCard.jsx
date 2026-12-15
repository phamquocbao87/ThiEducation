import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Tag, Button, Space, Typography, Progress, Empty } from 'antd';
import {
  BookOutlined,
  ReadOutlined,
  ClockCircleOutlined,
  GlobalOutlined,
  ExpandOutlined,
  EyeOutlined,
  LeftOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import { formatScheduleForViewer } from '../../../shared/utils/scheduleUtils';
import { FormattedText } from '../../../shared/components/controls';
import { MaterialPreviewModal } from '../../materials/components/MaterialPreviewModal';
import {
  COMPACT_PREVIEW_ROWS,
  computeMinRequiredSeconds,
  evaluatePrepStatus,
  formatHumanDuration,
  formatShortPlanDate,
  getPrepStatusMeta,
  isObjectiveSectionHeading,
  PREP_STATUS,
  resolveNearestSessionMeta,
  summarizeMaterialsProgress,
} from '../models/lessonReader.model';

const { Text, Paragraph } = Typography;

/**
 * LessonOverviewCompactCard — Phiên bản rút gọn thông minh của "Tổng Quan Bài Học (Lesson Overview)"
 * - Desktop: tối đa 4 dòng mục tiêu + hiệu ứng fade-out.
 * - Mobile: tối đa 3 dòng mục tiêu + Zero Overflow-X.
 * - Cho phép tap vào toàn bộ khung để mở Full-Screen Book Reader Viewer.
 */
export const LessonOverviewCompactCard = ({
  activePrepClass = null,
  lessonPrep = null,
  availablePlans = [],
  onSelectSession = null,
  readingLog = null,
  readingLogsMap = null,
  studentUser = null,
  onLogUpdated = null,
  isStudentRole = true,
  onOpenReader = null,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [previewMaterial, setPreviewMaterial] = useState(null);
  const stripRef = useRef(null);
  const activeSessionBtnRef = useRef(null);

  const nearestMeta = useMemo(
    () => resolveNearestSessionMeta(availablePlans),
    [availablePlans]
  );

  // FB-20261215-01: Tự động cuộn ngang thanh chọn buổi đưa buổi gần nhất / đang chọn vào chính giữa tầm nhìn
  useEffect(() => {
    const stripEl = stripRef.current;
    if (!stripEl) return undefined;
    const scrollToActive = () => {
      const activeEl = stripEl.querySelector('[data-active-session="true"]');
      if (!activeEl) return;
      const stripRect = stripEl.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      if (!stripRect.width || !activeRect.width) return;
      const centerDelta = (activeRect.left + activeRect.width / 2) - (stripRect.left + stripRect.width / 2);
      stripEl.scrollLeft = Math.max(0, stripEl.scrollLeft + centerDelta);
    };
    const rafId = window.requestAnimationFrame(scrollToActive);
    const timerId = window.setTimeout(scrollToActive, 200);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scrollToActive);
      ro.observe(stripEl);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      if (ro) ro.disconnect();
    };
  }, [lessonPrep?.sessionIndex, activePrepClass?.id, availablePlans?.length, readingLogsMap, isEnglish, isMobile]);

  const handleScrollStrip = (delta) => {
    if (stripRef.current) {
      stripRef.current.scrollBy({ left: delta, behavior: 'smooth' });
    }
  };

  const isSessionRead = (sessionIdx) => {
    if (!readingLogsMap || !activePrepClass || !studentUser) return false;
    const cId = activePrepClass?.id || activePrepClass?.code;
    const sId = studentUser?.id || studentUser?.code;
    if (!cId || !sId) return false;
    const log = readingLogsMap[`READ_${cId}_S${sessionIdx}_${sId}`];
    return Boolean(log && (Number(log.preClassActiveSeconds) > 0 || Number(log.totalActiveSeconds) > 0));
  };

  const maxVisibleRows = isMobile ? COMPACT_PREVIEW_ROWS.MOBILE : COMPACT_PREVIEW_ROWS.DESKTOP;
  const objectives = Array.isArray(lessonPrep?.objectives) ? lessonPrep.objectives : [];
  const visibleObjectives = objectives.slice(0, maxVisibleRows);
  const hiddenCount = Math.max(0, objectives.length - maxVisibleRows);

  const minRequiredSeconds = computeMinRequiredSeconds(objectives.length);
  const preSeconds = Number(readingLog?.preClassActiveSeconds) || 0;
  const postSeconds = Number(readingLog?.postClassActiveSeconds) || 0;
  const totalSeconds = Number(readingLog?.totalActiveSeconds) || 0;
  const maxScrollPct = Number(readingLog?.maxScrollPercent) || 0;
  const liveMatSummary = readingLog
    ? summarizeMaterialsProgress(lessonPrep?.attachedMaterials || [], readingLog?.materialLogs || {})
    : null;
  const prepStatus = readingLog
    ? evaluatePrepStatus({
      preClassActiveSeconds: preSeconds,
      postClassActiveSeconds: postSeconds,
      maxScrollPercent: maxScrollPct,
      minRequiredSeconds: readingLog?.minRequiredSeconds || minRequiredSeconds,
      materialsTotalCount:
        readingLog?.materialsTotalCount ?? liveMatSummary?.materialsTotalCount ?? 0,
      materialsCompletedCount:
        readingLog?.materialsCompletedCount ?? liveMatSummary?.materialsCompletedCount ?? 0,
      materialActiveSeconds:
        readingLog?.materialActiveSeconds ?? liveMatSummary?.materialActiveSeconds ?? 0,
      materialRatio:
        Number(readingLog?.materialsTotalCount) > 0 ? undefined : liveMatSummary?.materialRatio,
    }).prepStatus
    : PREP_STATUS.NOT_STARTED;
  const statusMeta = getPrepStatusMeta(prepStatus, isEnglish);
  const showTotalBasis = postSeconds > 0 && preSeconds < minRequiredSeconds;
  const progressSeconds = showTotalBasis ? totalSeconds : preSeconds;
  const readingPercent = Math.min(100, Math.round((progressSeconds / minRequiredSeconds) * 100));

  const handleTriggerOpen = () => {
    if (lessonPrep && onOpenReader) {
      onOpenReader();
    }
  };

  return (
    <div
      style={{
        padding: isMobile ? '12px' : '14px 16px',
        borderRadius: 10,
        backgroundColor: '#faf5ff',
        border: '1.5px solid #e9d5ff',
        transition: 'box-shadow 0.2s ease, border-color 0.2s ease',
      }}
      data-testid="pre-class-prep-guide"
    >
      {/* Huy Hiệu Nhận Diện Rõ Tên Lớp & Mã Lớp */}
      <div
        data-testid="active-prep-class-badge"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: isMobile ? '8px 10px' : '10px 14px',
          backgroundColor: '#f3e8ff',
          borderRadius: 8,
          border: '1.5px solid #d8b4fe',
          marginBottom: 12,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
          <Tag
            color="purple"
            style={{
              fontSize: 12,
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: 6,
              margin: 0,
              backgroundColor: '#7e22ce',
              color: '#ffffff',
              border: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            🏫 {activePrepClass?.id || activePrepClass?.code || 'LỚP'}
          </Tag>
          <Text strong style={{ fontSize: isMobile ? 13 : 14, color: '#581c87' }}>
            {activePrepClass?.name}
          </Text>
          <Tag color="cyan" style={{ fontSize: 11, borderRadius: 4, margin: 0, fontWeight: 600, whiteSpace: 'nowrap' }}>
            {activePrepClass?.courseLevel || 'Wonders ELA'}
          </Tag>
        </div>
        <div style={{ fontSize: 12, color: '#6b21a8', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span>👨‍🏫 {activePrepClass?.teacherName || 'Teacher Maj'}</span>
          <span>•</span>
          <span>
            📅{' '}
            {activePrepClass?.scheduleData || activePrepClass?.schedule
              ? formatScheduleForViewer(activePrepClass.scheduleData || activePrepClass.schedule, isEnglish, studentUser)
              : isEnglish
                ? 'Schedule'
                : 'Lịch học'}
          </span>
        </div>
      </div>

      {/* Dải chọn nhanh buổi học thông minh (FB-20261215-01: Smart Focus Strip + Auto-Center buổi gần nhất) */}
      {Array.isArray(availablePlans) && availablePlans.length > 1 && typeof onSelectSession === 'function' && (
        <div
          data-testid="lesson-overview-session-switcher"
          style={{
            marginBottom: 10,
          }}
        >
          {/* Hàng tiêu đề + Nút nhảy nhanh 1 chạm về buổi gần nhất */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 6,
              marginBottom: 6,
            }}
          >
            <Text strong style={{ fontSize: 11.5, color: '#6b21a8', whiteSpace: 'nowrap' }}>
              📚 {isEnglish ? 'Sessions:' : 'Lịch buổi học:'}
            </Text>
            {nearestMeta.nearestSessionIndex != null && (
              Number(lessonPrep?.sessionIndex) !== Number(nearestMeta.nearestSessionIndex) ? (
                <button
                  type="button"
                  data-testid="btn-jump-nearest-session"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSession(nearestMeta.nearestSessionIndex);
                  }}
                  style={{
                    backgroundColor: '#fef3c7',
                    color: '#b45309',
                    border: '1px solid #fcd34d',
                    borderRadius: 999,
                    padding: '2px 10px',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    lineHeight: '18px',
                  }}
                >
                  ⚡{' '}
                  {isEnglish
                    ? `Nearest: Session ${nearestMeta.nearestSessionIndex}${nearestMeta.nearestDateShort ? ` (${nearestMeta.nearestDateShort})` : ''}`
                    : `Về buổi gần nhất (Buổi ${nearestMeta.nearestSessionIndex}${nearestMeta.nearestDateShort ? ` • ${nearestMeta.nearestDateShort}` : ''})`}
                </button>
              ) : (
                <span
                  data-testid="badge-viewing-nearest-session"
                  style={{
                    backgroundColor: '#dcfce7',
                    color: '#15803d',
                    border: '1px solid #86efac',
                    borderRadius: 999,
                    padding: '2px 9px',
                    fontSize: 11,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    lineHeight: '18px',
                  }}
                >
                  ✓ {isEnglish ? 'Viewing nearest session' : 'Đang xem buổi gần nhất'}
                </span>
              )
            )}
          </div>

          {/* Thanh cuộn ngang có nút ‹ › 2 đầu & tự động căn giữa buổi đang chọn */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <Button
              size="small"
              icon={<LeftOutlined style={{ fontSize: 10 }} />}
              aria-label={isEnglish ? 'Scroll sessions left' : 'Cuộn danh sách buổi sang trái'}
              data-testid="btn-session-strip-prev"
              onClick={(e) => {
                e.stopPropagation();
                handleScrollStrip(-220);
              }}
              style={{
                flexShrink: 0,
                width: isMobile ? 30 : 28,
                height: isMobile ? 34 : 30,
                padding: 0,
                borderRadius: 8,
                borderColor: '#d8b4fe',
                color: '#7e22ce',
                backgroundColor: '#ffffff',
              }}
            />

            <div
              ref={stripRef}
              data-testid="lesson-overview-session-strip"
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flex: 1,
                minWidth: 0,
                overflowX: 'auto',
                paddingBottom: 2,
                scrollbarWidth: 'none',
              }}
            >
              {availablePlans.map((p) => {
                const sIdx = Number(p.sessionIndex);
                const isActive = sIdx === Number(lessonPrep?.sessionIndex);
                const isNearest = sIdx === Number(nearestMeta.nearestSessionIndex);
                const sState = nearestMeta.stateBySessionIndex[sIdx] || 'past';
                const isToday = sState === 'today';
                const isPast = sState === 'past';
                const readDone = isPast && isSessionRead(sIdx);
                const shortDate = formatShortPlanDate(p.date);

                const bgColor = isActive
                  ? '#7e22ce'
                  : isNearest
                    ? '#f3e8ff'
                    : isPast
                      ? '#ffffff'
                      : '#ffffff';
                const borderColor = isActive
                  ? '#7e22ce'
                  : isNearest
                    ? '#9333ea'
                    : isPast
                      ? '#e2e8f0'
                      : '#d8b4fe';
                const textColor = isActive
                  ? '#ffffff'
                  : isNearest
                    ? '#581c87'
                    : isPast
                      ? '#64748b'
                      : '#6b21a8';

                const prefix = isToday ? '🔥 ' : (isNearest && sState === 'upcoming' ? '⏰ ' : (readDone ? '✓ ' : ''));
                const suffix = isToday
                  ? (isEnglish ? ' • Today' : ' • Hôm nay')
                  : (isNearest && sState === 'upcoming' ? (isEnglish ? ' • Next' : ' • Sắp tới') : '');

                return (
                  <Button
                    key={sIdx}
                    size="small"
                    type={isActive ? 'primary' : 'default'}
                    data-testid={`btn-overview-session-${sIdx}`}
                    data-active-session={isActive ? 'true' : 'false'}
                    data-session-state={sState}
                    data-nearest-session={isNearest ? 'true' : 'false'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSession(sIdx);
                    }}
                    style={{
                      borderRadius: 8,
                      fontSize: 11.5,
                      fontWeight: 700,
                      height: isMobile ? 34 : 30,
                      paddingInline: 10,
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                      backgroundColor: bgColor,
                      borderColor,
                      color: textColor,
                    }}
                  >
                    {prefix}
                    {isEnglish ? `Session ${sIdx}` : `Buổi ${sIdx}`}
                    {shortDate ? ` (${shortDate})` : ''}
                    {suffix}
                  </Button>
                );
              })}
            </div>

            <Button
              size="small"
              icon={<RightOutlined style={{ fontSize: 10 }} />}
              aria-label={isEnglish ? 'Scroll sessions right' : 'Cuộn danh sách buổi sang phải'}
              data-testid="btn-session-strip-next"
              onClick={(e) => {
                e.stopPropagation();
                handleScrollStrip(220);
              }}
              style={{
                flexShrink: 0,
                width: isMobile ? 30 : 28,
                height: isMobile ? 34 : 30,
                padding: 0,
                borderRadius: 8,
                borderColor: '#d8b4fe',
                color: '#7e22ce',
                backgroundColor: '#ffffff',
              }}
            />
          </div>
        </div>
      )}

      {!lessonPrep ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            isEnglish
              ? `📚 Upcoming lesson materials & Wonders curriculum are being finalized before class. Have a great and engaging session!`
              : `📚 Bài học và tài liệu đọc trước cho buổi học đang được hoàn thiện trước giờ học. Chúc con có một buổi học thật vui và bổ ích!`
          }
          style={{ padding: '16px 0' }}
        />
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={handleTriggerOpen}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTriggerOpen();
            }
          }}
          data-testid="lesson-overview-compact-trigger"
          style={{
            cursor: 'pointer',
            borderRadius: 10,
            padding: isMobile ? '10px' : '12px 14px',
            backgroundColor: '#ffffff',
            border: '1px solid #d8b4fe',
            boxShadow: '0 2px 8px rgba(126, 34, 206, 0.06)',
          }}
        >
          {/* Header Tổng Quan Bài Học + Trạng Thái Đọc Bài */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
              flexWrap: 'wrap',
              gap: 6,
            }}
          >
            <Space size={6} wrap>
              <BookOutlined style={{ color: '#9333ea', fontSize: 16 }} />
              <Text strong style={{ fontSize: 14, color: '#581c87' }}>
                {isEnglish ? 'Lesson Overview:' : 'Tổng Quan Bài Học (Lesson Overview):'}
              </Text>
            </Space>

            <Space size={6} wrap>
              {isStudentRole && (
                <Tag
                  data-testid="lesson-prep-reading-status-badge"
                  style={{
                    margin: 0,
                    borderRadius: 6,
                    fontWeight: 700,
                    fontSize: 11,
                    backgroundColor: statusMeta.bg,
                    borderColor: statusMeta.border,
                    color: statusMeta.textColor,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {statusMeta.icon} {statusMeta.label}
                  {totalSeconds > 0 ? ` (${formatHumanDuration(totalSeconds, isEnglish)})` : ''}
                </Tag>
              )}
              {lessonPrep.isRealPlan && (
                <Tag color="success" style={{ borderRadius: 4, margin: 0, fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap' }}>
                  {isEnglish
                    ? `Session ${lessonPrep.sessionIndex} • ${lessonPrep.authorName}`
                    : `Buổi ${lessonPrep.sessionIndex} • ${lessonPrep.authorName}`}
                </Tag>
              )}
              {lessonPrep.date && (
                <Tag color="default" style={{ borderRadius: 4, margin: 0, fontSize: 11, whiteSpace: 'nowrap' }}>
                  📅 {lessonPrep.date}
                </Tag>
              )}
            </Space>
          </div>

          {/* Thanh tiến trình đọc bài mini cho Học Viên */}
          {isStudentRole && (
            <div
              data-testid="lesson-prep-mini-progress"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '6px 10px',
                borderRadius: 8,
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                marginBottom: 10,
                flexWrap: 'wrap',
              }}
            >
              <ClockCircleOutlined style={{ color: '#7e22ce', fontSize: 13 }} />
              <Text style={{ fontSize: 12, color: '#334155', fontWeight: 600 }}>
                {showTotalBasis
                  ? isEnglish
                    ? `Reading progress (post-class): ${formatHumanDuration(totalSeconds, true)} / ${formatHumanDuration(minRequiredSeconds, true)}`
                    : `Tiến độ đọc bài (sau giờ): ${formatHumanDuration(totalSeconds, false)} / ${formatHumanDuration(minRequiredSeconds, false)}`
                  : isEnglish
                    ? `Pre-class reading goal: ${formatHumanDuration(preSeconds, true)} / ${formatHumanDuration(minRequiredSeconds, true)}`
                    : `Tiến độ đọc bài trước giờ: ${formatHumanDuration(preSeconds, false)} / ${formatHumanDuration(minRequiredSeconds, false)}`}
              </Text>
              <div style={{ flex: 1, minWidth: 90 }}>
                <Progress
                  percent={readingPercent}
                  size="small"
                  strokeColor={prepStatus === PREP_STATUS.PREPARED ? '#16a34a' : '#9333ea'}
                  showInfo={false}
                  style={{ margin: 0 }}
                />
              </div>
              <Text style={{ fontSize: 11, color: '#64748b', whiteSpace: 'nowrap' }}>
                {isEnglish ? `Scrolled ${maxScrollPct}%` : `Đã xem ${maxScrollPct}%`}
              </Text>
            </div>
          )}

          {/* Tiêu đề bài học giáo viên đã soạn (Hỗ trợ xuống dòng Text Set & Essential Question) */}
          {lessonPrep.lessonTitle && (
            <div
              data-testid="overview-compact-lesson-title"
              style={{
                fontSize: isMobile ? 14 : 15,
                fontWeight: 700,
                color: '#3b0764',
                marginBottom: 10,
                lineHeight: 1.45,
                whiteSpace: 'pre-line',
              }}
            >
              📖 {lessonPrep.lessonTitle}
            </div>
          )}

          {/* Reading Lesson Goals & Writing Lesson Goals (Chuẩn Wonders) */}
          {(lessonPrep.readingLessonGoals || lessonPrep.writingLessonGoals) && (
            <div
              data-testid="overview-compact-lesson-goals"
              style={{
                display: 'grid',
                gridTemplateColumns:
                  isMobile || !(lessonPrep.readingLessonGoals && lessonPrep.writingLessonGoals)
                    ? '1fr'
                    : '1fr 1fr',
                gap: 8,
                marginBottom: 10,
              }}
            >
              {lessonPrep.readingLessonGoals && (
                <div
                  style={{
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: 8,
                    padding: '8px 10px',
                  }}
                >
                  <Text strong style={{ fontSize: 11, color: '#1d4ed8', display: 'block', marginBottom: 2 }}>
                    📖 {isEnglish ? 'Reading Lesson Goals:' : 'Mục Tiêu Đọc Hiểu:'}
                  </Text>
                  <Paragraph
                    ellipsis={{ rows: 3 }}
                    style={{ margin: 0, fontSize: 12, color: '#1e3a8a', lineHeight: 1.45, whiteSpace: 'pre-line' }}
                  >
                    {lessonPrep.readingLessonGoals}
                  </Paragraph>
                </div>
              )}

              {lessonPrep.writingLessonGoals && (
                <div
                  style={{
                    backgroundColor: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: 8,
                    padding: '8px 10px',
                  }}
                >
                  <Text strong style={{ fontSize: 11, color: '#15803d', display: 'block', marginBottom: 2 }}>
                    ✍️ {isEnglish ? 'Writing Lesson Goals:' : 'Mục Tiêu Kỹ Năng Viết:'}
                  </Text>
                  <Paragraph
                    ellipsis={{ rows: 3 }}
                    style={{ margin: 0, fontSize: 12, color: '#14532d', lineHeight: 1.45, whiteSpace: 'pre-line' }}
                  >
                    {lessonPrep.writingLessonGoals}
                  </Paragraph>
                </div>
              )}
            </div>
          )}

          {/* 1. Danh sách Mục tiêu RÚT GỌN (Desktop: tối đa 4 dòng, Mobile: tối đa 3 dòng) */}
          {visibleObjectives.length > 0 && (
            <div
              style={{
                position: 'relative',
                marginBottom: 10,
              }}
              data-testid="lesson-plan-objectives"
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 6 }}>
                <Text strong style={{ fontSize: 12, color: '#6b21a8' }}>
                  🎯 {isEnglish ? 'Lesson Objectives & Academic Content:' : 'Mục Tiêu Bài Học & Nội Dung Giảng Dạy:'}
                </Text>
                <Tag color="purple" style={{ margin: 0, fontSize: 11, borderRadius: 4, whiteSpace: 'nowrap' }}>
                  {isEnglish
                    ? `${visibleObjectives.length}/${objectives.length} items`
                    : `Hiện ${visibleObjectives.length}/${objectives.length} mục`}
                </Tag>
              </div>

              <div
                style={{
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                {visibleObjectives.map((obj, idx) => {
                  const isHeading = isObjectiveSectionHeading(obj);
                  return (
                    <div
                      key={idx}
                      data-testid={`compact-objective-row-${idx}`}
                      style={{
                        fontSize: 13,
                        color: isHeading ? '#581c87' : '#1e293b',
                        fontWeight: isHeading ? 700 : 400,
                        padding: isHeading ? '4px 10px' : '5px 10px',
                        backgroundColor: isHeading ? '#f3e8ff' : '#faf5ff',
                        borderRadius: 6,
                        borderLeft: `3px solid ${isHeading ? '#7e22ce' : '#c084fc'}`,
                        lineHeight: 1.45,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      <FormattedText content={obj} />
                    </div>
                  );
                })}

                {/* Hiệu ứng mờ dần (Fade-out gradient) khi còn nội dung ẩn */}
                {hiddenCount > 0 && (
                  <div
                    data-testid="lesson-overview-fade-overlay"
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 36,
                      background: 'linear-gradient(to bottom, rgba(255,255,255,0) 0%, rgba(255,255,255,0.92) 85%, #ffffff 100%)',
                      pointerEvents: 'none',
                      borderRadius: '0 0 6px 6px',
                    }}
                  />
                )}
              </div>
            </div>
          )}

          {/* 2. Tóm tắt gọn Student Prep & Homework (ellipsis 2 dòng) */}
          {(lessonPrep.studentPrep || lessonPrep.homework) && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : (lessonPrep.studentPrep && lessonPrep.homework ? '1fr 1fr' : '1fr'),
                gap: 8,
                marginBottom: 10,
              }}
            >
              {lessonPrep.studentPrep && (
                <div
                  style={{
                    backgroundColor: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: 8,
                    padding: '8px 10px',
                  }}
                  data-testid="lesson-plan-student-prep"
                >
                  <Text strong style={{ fontSize: 11, color: '#15803d', display: 'block', marginBottom: 2 }}>
                    📖 {isEnglish ? 'Student Pre-Class Prep:' : 'Chuẩn Bị Trước Giờ Học:'}
                  </Text>
                  <Paragraph
                    ellipsis={{ rows: 2 }}
                    style={{ margin: 0, fontSize: 12, color: '#166534', fontWeight: 600, lineHeight: 1.4 }}
                  >
                    {lessonPrep.studentPrep}
                  </Paragraph>
                </div>
              )}

              {lessonPrep.homework && (
                <div
                  style={{
                    backgroundColor: '#fff7ed',
                    border: '1px solid #fed7aa',
                    borderRadius: 8,
                    padding: '8px 10px',
                  }}
                  data-testid="lesson-plan-homework"
                >
                  <Text strong style={{ fontSize: 11, color: '#c2410c', display: 'block', marginBottom: 2 }}>
                    📚 {isEnglish ? 'Assigned Homework:' : 'Bài Tập Về Nhà:'}
                  </Text>
                  <Paragraph
                    ellipsis={{ rows: 2 }}
                    style={{ margin: 0, fontSize: 12, color: '#9a3412', fontWeight: 600, lineHeight: 1.4 }}
                  >
                    {lessonPrep.homework}
                  </Paragraph>
                </div>
              )}
            </div>
          )}

          {/* 2.5. Dải tóm tắt tài liệu đính kèm buổi học (ẩn tài liệu nội bộ PRIVATE_VAULT với Học viên) */}
          {(() => {
            const visibleMats = Array.isArray(lessonPrep.attachedMaterials)
              ? lessonPrep.attachedMaterials.filter((m) => m && m.matchScope !== 'PRIVATE_VAULT')
              : [];
            if (visibleMats.length === 0) return null;
            return (
              <div
                data-testid="lesson-overview-attached-materials"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginBottom: 10,
                  padding: '6px 10px',
                  borderRadius: 8,
                  backgroundColor: '#f5f3ff',
                  border: '1px solid #ddd6fe',
                }}
              >
                <Text strong style={{ fontSize: 11, color: '#6b21a8' }}>
                  📎 {isEnglish ? 'Session Materials:' : 'Tài liệu buổi học:'}
                </Text>
                {visibleMats.slice(0, 3).map((mat, idx) => {
                  const matLog = readingLog?.materialLogs?.[String(mat.id)] || null;
                  const matSec = Number(matLog?.activeSeconds) || 0;
                  const matDone = Boolean(matLog?.completed);
                  return (
                    <Tag
                      key={`${mat.id || idx}_${idx}`}
                      color={matDone ? 'success' : 'purple'}
                      icon={<EyeOutlined />}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewMaterial({
                          ...mat,
                          courseName: activePrepClass?.name || activePrepClass?.courseName || '',
                        });
                      }}
                      data-testid={`btn-overview-preview-material-${mat.id || idx}`}
                      style={{ margin: 0, fontSize: 11, fontWeight: 600, maxWidth: '100%', whiteSpace: 'normal', cursor: 'pointer' }}
                    >
                      {mat.title}
                      {mat.pageLocation ? ` (📍 ${mat.pageLocation})` : ''}
                      {isStudentRole && matSec > 0 ? ` • ${matDone ? '✅' : '⏱'} ${formatHumanDuration(matSec, isEnglish)}` : ''}
                    </Tag>
                  );
                })}
                {visibleMats.length > 3 && (
                  <Tag color="geekblue" style={{ margin: 0, fontSize: 11 }}>
                    +{visibleMats.length - 3}
                  </Tag>
                )}
              </div>
            );
          })()}

          {/* 3. Thanh Chân Trang CTA Mở Sách Đọc Full-Screen */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              paddingTop: 8,
              borderTop: '1px dashed #e9d5ff',
            }}
          >
            <Button
              type="primary"
              icon={isStudentRole ? <ReadOutlined /> : <ExpandOutlined />}
              size={isMobile ? 'middle' : 'middle'}
              data-testid="btn-open-lesson-book-reader"
              onClick={(e) => {
                e.stopPropagation();
                handleTriggerOpen();
              }}
              style={{
                backgroundColor: '#7e22ce',
                borderColor: '#7e22ce',
                borderRadius: 8,
                fontWeight: 700,
                minHeight: 40,
                width: isMobile ? '100%' : 'auto',
                boxShadow: '0 2px 8px rgba(126, 34, 206, 0.22)',
              }}
            >
              {isStudentRole
                ? isEnglish
                  ? `Open Book Reader${hiddenCount > 0 ? ` (+${hiddenCount} more items)` : ' (Full View)'}`
                  : `Mở Chế Độ Đọc Sách Toàn Màn Hình${hiddenCount > 0 ? ` (+${hiddenCount} mục)` : ''}`
                : isEnglish
                  ? `View Full Lesson Overview (${objectives.length} items)`
                  : `Xem Đầy Đủ Tổng Quan Bài Học (${objectives.length} mục)`}
            </Button>

            {lessonPrep.slideLink && (
              <Button
                type="link"
                href={lessonPrep.slideLink}
                target="_blank"
                rel="noopener noreferrer"
                icon={<GlobalOutlined />}
                onClick={(e) => e.stopPropagation()}
                style={{ padding: '0 4px', fontWeight: 600, color: '#2563eb', fontSize: 12 }}
              >
                {isEnglish ? 'Open Slides' : 'Mở Slide Bài Giảng'}
              </Button>
            )}
          </div>
        </div>
      )}
      <MaterialPreviewModal
        open={Boolean(previewMaterial)}
        material={previewMaterial}
        onClose={() => setPreviewMaterial(null)}
        zIndex={1200}
        trackingContext={
          isStudentRole && previewMaterial && studentUser
            ? {
              enabled: true,
              classItem: activePrepClass,
              lessonPrep,
              studentUser,
              initialMaterialLog: readingLog?.materialLogs?.[String(previewMaterial.id)] || null,
              onLogUpdated,
            }
            : null
        }
      />
    </div>
  );
};

export default LessonOverviewCompactCard;
