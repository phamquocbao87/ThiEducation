import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Checkbox, Col, Empty, Input, Row, Segmented, Select, Space, Spin, Tag, Tooltip, Typography } from 'antd';
import {
  CheckCircleFilled,
  CloseCircleOutlined,
  DownOutlined,
  EyeOutlined,
  RightOutlined,
  RocketOutlined,
  SearchOutlined,
  StarFilled,
} from '@ant-design/icons';
import { useLanguage } from '../../core/context/LanguageContext';
import { PracticeHubBridgeService } from './PracticeHubBridgeService';
import {
  computeTopicCounts,
  extractWondersUnits,
  filterAndSortHubCatalog,
  formatCleanSkillCode,
  formatGradeShortLabel,
  getHubTopicMeta,
  groupHubCatalogByTopic,
  HUB_LEVEL_OPTIONS,
  HUB_TOPIC_GROUPS,
  resolveDefaultHubLevelFilter,
} from './hubCatalogSort.model';

const { Text } = Typography;

export const HubCatalogPickerPanel = ({
  selectedSkillId = '',
  selectedSkillIds = [],
  allowMultiSelect = true,
  defaultLevelFilter = 'ALL',
  onSelectHubActivity,
  onClearAllSelected,
  onPreviewSkill,
  preferredLevels = [],
  isMobile = false,
}) => {
  const { isEnglish } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [catalog, setCatalog] = useState([]);
  const resolvedDefaultLevel = useMemo(
    () => resolveDefaultHubLevelFilter({ defaultLevelFilter, preferredLevels }),
    [defaultLevelFilter, preferredLevels.join(',')]
  );
  const [levelFilter, setLevelFilter] = useState(() => resolvedDefaultLevel);
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [kindFilter, setKindFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('TOPIC');
  const [keyword, setKeyword] = useState('');
  const [collapsedTopics, setCollapsedTopics] = useState({});
  const [expandedAllTopics, setExpandedAllTopics] = useState({});

  useEffect(() => {
    setLevelFilter(resolvedDefaultLevel);
  }, [resolvedDefaultLevel]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setErrorMsg('');
    PracticeHubBridgeService.fetchVerifiedCatalog()
      .then((rows) => {
        if (mounted) setCatalog(rows);
      })
      .catch((err) => {
        if (mounted) setErrorMsg(err?.message || 'Unable to load LAK Hub catalog');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const selectedSet = useMemo(() => {
    if (Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0) {
      return new Set(selectedSkillIds);
    }
    return selectedSkillId ? new Set([selectedSkillId]) : new Set();
  }, [selectedSkillIds, selectedSkillId]);

  const topicCounts = useMemo(
    () => computeTopicCounts(catalog, { levelFilter, kindFilter, unitFilter, keyword }),
    [catalog, levelFilter, kindFilter, unitFilter, keyword]
  );

  const availableUnits = useMemo(() => {
    const unitSet = new Set();
    for (const item of catalog) {
      if (levelFilter !== 'ALL' && item.curriculumLevel !== levelFilter) continue;
      for (const u of extractWondersUnits(item)) {
        unitSet.add(u);
      }
    }
    return Array.from(unitSet).sort((a, b) => a - b);
  }, [catalog, levelFilter]);

  const filtered = useMemo(
    () =>
      filterAndSortHubCatalog(catalog, {
        levelFilter,
        topicFilter,
        kindFilter,
        unitFilter,
        keyword,
      }),
    [catalog, levelFilter, topicFilter, kindFilter, unitFilter, keyword]
  );

  const topicSections = useMemo(() => groupHubCatalogByTopic(filtered), [filtered]);

  const toggleTopicCollapse = (key) => {
    setCollapsedTopics((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderSkillRow = (item, showTopicBadge = false) => {
    const isSelected = selectedSet.has(item.lakSkillId);
    const isGame = item.activityKind === 'GAME';
    const gradeBadge = formatGradeShortLabel(item, isEnglish);
    const cleanCode = formatCleanSkillCode(item);
    const topicMeta = getHubTopicMeta(item);

    return (
      <div
        key={item.lakSkillId}
        data-testid={`hub-picker-card-${item.lakSkillId}`}
        onClick={() => onSelectHubActivity(item)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '8px 11px',
          borderRadius: 10,
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          border: isSelected ? '2px solid #2563eb' : '1px solid #e2e8f0',
          backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
          boxShadow: isSelected ? '0 2px 8px rgba(37, 99, 235, 0.12)' : 'none',
        }}
      >
        {allowMultiSelect && (
          <Checkbox
            checked={isSelected}
            onClick={(e) => e.stopPropagation()}
            onChange={() => onSelectHubActivity(item)}
            style={{ flexShrink: 0 }}
          />
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginBottom: 3 }}>
            <Tag
              color={isGame ? 'gold' : 'geekblue'}
              style={{ margin: 0, fontSize: 11, lineHeight: '18px', padding: '0 6px', fontWeight: 600 }}
            >
              {gradeBadge}
            </Tag>
            {cleanCode && !isGame && (
              <Tag style={{ margin: 0, fontSize: 11, lineHeight: '18px', padding: '0 6px', color: '#334155' }}>
                {cleanCode}
                {item.ixlPermacode ? ` • ${item.ixlPermacode}` : ''}
              </Tag>
            )}
            {showTopicBadge && (
              <Tag
                color={topicMeta.tagColor}
                style={{ margin: 0, fontSize: 11, lineHeight: '18px', padding: '0 6px' }}
              >
                {topicMeta.icon} {isEnglish ? topicMeta.labelEn : topicMeta.labelVi}
              </Tag>
            )}
            {item.wondersRef && item.wondersRef.includes('Unit ') && (
              <Tag color="cyan" style={{ margin: 0, fontSize: 10.5, lineHeight: '18px', padding: '0 6px' }}>
                {String(item.wondersRef).replace(/^WONDERS-G[0-9K]+\s*•\s*/i, '')}
              </Tag>
            )}
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: isGame ? '#b45309' : '#15803d',
                backgroundColor: isGame ? '#fef3c7' : '#dcfce7',
                padding: '1px 7px',
                borderRadius: 999,
                whiteSpace: 'nowrap',
              }}
            >
              {isGame
                ? isEnglish
                  ? '🎮 5-Scene Game'
                  : '🎮 Game 5 cảnh'
                : `✓ ${item.itemCount} ${isEnglish ? 'items' : 'câu'}`}
            </span>
          </div>

          <div
            style={{
              fontWeight: 600,
              fontSize: 13.5,
              color: '#0f172a',
              lineHeight: 1.35,
              wordBreak: 'break-word',
            }}
          >
            {item.title}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {onPreviewSkill && (
            <Tooltip title={isEnglish ? 'Preview interactive player' : 'Xem thử bài tập / game'}>
              <Button
                size="small"
                type="text"
                icon={<EyeOutlined />}
                className="lak-nowrap-btn"
                data-testid={`btn-preview-hub-${item.lakSkillId}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onPreviewSkill(item.lakSkillId);
                }}
                style={{
                  minHeight: isMobile ? 38 : 32,
                  minWidth: isMobile ? 38 : 32,
                  color: '#0284c7',
                  borderRadius: 7,
                  backgroundColor: '#f0f9ff',
                }}
              >
                {!isMobile && (isEnglish ? 'Preview' : 'Xem thử')}
              </Button>
            </Tooltip>
          )}
          <Button
            size="small"
            type={isSelected ? 'primary' : 'default'}
            icon={isSelected ? <CheckCircleFilled /> : null}
            className="lak-nowrap-btn"
            data-testid={`btn-select-hub-${item.lakSkillId}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectHubActivity(item);
            }}
            style={{
              borderRadius: 7,
              minHeight: isMobile ? 38 : 32,
              paddingInline: 10,
              fontWeight: 600,
              borderColor: isSelected ? '#2563eb' : '#cbd5e1',
            }}
          >
            {isSelected
              ? isEnglish
                ? 'Selected'
                : 'Đã chọn'
              : isEnglish
                ? 'Select'
                : 'Chọn'}
          </Button>
        </div>
      </div>
    );
  };

  const primaryTaughtLevel = preferredLevels.find((lvl) =>
    HUB_LEVEL_OPTIONS.some((o) => o.value === lvl && o.value !== 'ALL')
  );

  return (
    <div
      data-testid="hub-catalog-picker-panel"
      style={{
        padding: isMobile ? 10 : 12,
        borderRadius: 12,
        backgroundColor: '#f8fafc',
        border: '1px solid #cbd5e1',
      }}
    >
      {/* Top Bar: Counter + Multi-Select Badge + Quick Taught Level + View Switch */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <Space size={6} wrap>
          <Tag color="blue" style={{ margin: 0, fontWeight: 700, borderRadius: 6 }}>
            <RocketOutlined /> {isEnglish ? 'LAK HUB LIBRARY' : 'THƯ VIỆN LAK HUB'}
          </Tag>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {isEnglish ? `${filtered.length} activities` : `${filtered.length} bài & game`}
          </Text>
          {selectedSet.size > 0 && (
            <Tag
              color="processing"
              data-testid="hub-selected-count-tag"
              style={{ margin: 0, borderRadius: 999, fontWeight: 700 }}
            >
              ✓ {isEnglish ? `${selectedSet.size} selected` : `Đã chọn ${selectedSet.size}`}
            </Tag>
          )}
          {allowMultiSelect && selectedSet.size >= 2 && onClearAllSelected && (
            <Tag
              data-testid="btn-clear-all-hub-selected"
              onClick={onClearAllSelected}
              style={{ cursor: 'pointer', margin: 0, borderRadius: 999 }}
            >
              <CloseCircleOutlined style={{ marginRight: 3 }} />
              {isEnglish ? 'Clear' : 'Bỏ hết'}
            </Tag>
          )}
          {primaryTaughtLevel && (
            <Tag
              color={levelFilter === primaryTaughtLevel ? 'gold' : 'default'}
              style={{ cursor: 'pointer', margin: 0, borderRadius: 999, fontWeight: 600 }}
              onClick={() =>
                setLevelFilter((prev) => (prev === primaryTaughtLevel ? 'ALL' : primaryTaughtLevel))
              }
            >
              <StarFilled style={{ color: '#eab308', marginRight: 4 }} />
              {isEnglish ? 'My Class Level' : 'Khối đang dạy'}
            </Tag>
          )}
        </Space>

        <Segmented
          size="small"
          data-testid="hub-picker-view-mode"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: 'TOPIC', label: isEnglish ? 'By Topic' : 'Theo chủ đề' },
            { value: 'GRADE', label: isEnglish ? 'By Grade' : 'Theo cấp lớp' },
          ]}
        />
      </div>

      {/* Search + Grade Level + Wonders Unit + Format Controls */}
      <Row gutter={[8, 8]} style={{ marginBottom: 8 }}>
        <Col xs={24} sm={availableUnits.length > 0 ? 8 : 10}>
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#64748b' }} />}
            data-testid="hub-picker-search-input"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={
              isEnglish
                ? 'Search skill, Unit/Week, or code (e.g. Unit 1, WXB)...'
                : 'Tìm tên bài, Unit/Week, mã IXL (VD: Unit 1, ngữ pháp)...'
            }
            style={{ width: '100%', height: 40, borderRadius: 8 }}
          />
        </Col>
        <Col xs={24} sm={availableUnits.length > 0 ? 6 : 8}>
          <Select
            value={levelFilter}
            onChange={(nextLvl) => {
              setLevelFilter(nextLvl);
              setUnitFilter('ALL');
            }}
            data-testid="hub-picker-level-select"
            style={{ width: '100%', height: 40 }}
            options={HUB_LEVEL_OPTIONS.map((o) => ({
              value: o.value,
              label: isEnglish ? o.labelEn : o.labelVi,
            }))}
          />
        </Col>
        {availableUnits.length > 0 && (
          <Col xs={24} sm={5}>
            <Select
              value={unitFilter}
              onChange={setUnitFilter}
              data-testid="hub-picker-unit-select"
              style={{ width: '100%', height: 40 }}
              options={[
                { value: 'ALL', label: isEnglish ? 'All Units' : 'Mọi Unit' },
                ...availableUnits.map((u) => ({
                  value: String(u),
                  label: `Unit ${u}`,
                })),
              ]}
            />
          </Col>
        )}
        <Col xs={24} sm={availableUnits.length > 0 ? 5 : 6}>
          <Select
            value={kindFilter}
            onChange={setKindFilter}
            data-testid="hub-picker-kind-select"
            style={{ width: '100%', height: 40 }}
            options={[
              { value: 'ALL', label: isEnglish ? 'All Types' : 'Mọi định dạng' },
              { value: 'PRACTICE', label: isEnglish ? 'Skills' : 'Bài luyện' },
              { value: 'GAME', label: isEnglish ? 'Games' : 'Trò chơi' },
            ]}
          />
        </Col>
      </Row>

      {/* Topic Quick-Filter Chips (6 Pedagogical Pillars) */}
      <div
        data-testid="hub-picker-topic-chips"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          marginBottom: 10,
        }}
      >
        <button
          type="button"
          data-testid="hub-topic-chip-ALL"
          onClick={() => setTopicFilter('ALL')}
          style={{
            border: topicFilter === 'ALL' ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
            backgroundColor: topicFilter === 'ALL' ? '#dbeafe' : '#ffffff',
            color: topicFilter === 'ALL' ? '#1d4ed8' : '#334155',
            borderRadius: 999,
            padding: isMobile ? '5px 10px' : '3px 10px',
            minHeight: isMobile ? 34 : 28,
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          🌟 {isEnglish ? 'All Topics' : 'Tất cả'} ({topicCounts.ALL || 0})
        </button>

        {HUB_TOPIC_GROUPS.map((grp) => {
          const count = topicCounts[grp.key] || 0;
          const active = topicFilter === grp.key;
          return (
            <button
              key={grp.key}
              type="button"
              data-testid={`hub-topic-chip-${grp.key}`}
              onClick={() => setTopicFilter((prev) => (prev === grp.key ? 'ALL' : grp.key))}
              style={{
                border: active ? `1.5px solid ${grp.accent}` : '1px solid #e2e8f0',
                backgroundColor: active ? grp.bg : '#ffffff',
                color: active ? grp.accent : count === 0 ? '#94a3b8' : '#334155',
                borderRadius: 999,
                padding: isMobile ? '5px 10px' : '3px 10px',
                minHeight: isMobile ? 34 : 28,
                fontSize: 12,
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
                opacity: count === 0 && !active ? 0.65 : 1,
              }}
            >
              {grp.icon} {isEnglish ? grp.labelEn : grp.labelVi} ({count})
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <Alert type="error" showIcon message={errorMsg} style={{ marginBottom: 8, borderRadius: 8 }} />
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: 28 }}>
          <Spin />
        </div>
      ) : filtered.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            isEnglish
              ? 'No matching activities found. Try clearing topic or level filters.'
              : 'Không có bài phù hợp bộ lọc hiện tại. Hãy chọn "Tất cả" để mở rộng tìm kiếm.'
          }
          style={{ margin: '18px 0' }}
        />
      ) : (
        <div
          style={{
            maxHeight: isMobile ? 320 : 415,
            overflowY: 'auto',
            paddingRight: 4,
          }}
        >
          {viewMode === 'TOPIC' ? (
            topicSections.map((sec) => {
              const hasActiveSearchOrSingleTopic =
                Boolean(keyword.trim()) || topicFilter !== 'ALL' || unitFilter !== 'ALL';
              const isCollapsed = Boolean(collapsedTopics[sec.key]) && !hasActiveSearchOrSingleTopic;
              const isFullyExpanded =
                hasActiveSearchOrSingleTopic || Boolean(expandedAllTopics[sec.key]) || sec.items.length <= 4;
              const visibleItems = isFullyExpanded ? sec.items : sec.items.slice(0, 3);
              const hiddenCount = sec.items.length - visibleItems.length;

              return (
                <div
                  key={sec.key}
                  data-testid={`hub-topic-section-${sec.key}`}
                  style={{
                    borderRadius: 10,
                    border: `1px solid ${sec.border}`,
                    backgroundColor: '#ffffff',
                    marginBottom: 10,
                  }}
                >
                  <div
                    onClick={() => toggleTopicCollapse(sec.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 11px',
                      backgroundColor: sec.bg,
                      borderTopLeftRadius: 9,
                      borderTopRightRadius: 9,
                      borderBottomLeftRadius: isCollapsed ? 9 : 0,
                      borderBottomRightRadius: isCollapsed ? 9 : 0,
                      cursor: 'pointer',
                      userSelect: 'none',
                    }}
                  >
                    <Space size={6}>
                      <span style={{ fontSize: 14 }}>{sec.icon}</span>
                      <Text strong style={{ color: sec.accent, fontSize: 13 }}>
                        {isEnglish ? sec.labelEn : sec.labelVi}
                      </Text>
                      <Tag
                        color={sec.tagColor}
                        style={{ margin: 0, borderRadius: 999, fontSize: 11, fontWeight: 600 }}
                      >
                        {sec.items.length} {isEnglish ? 'items' : 'bài'}
                      </Tag>
                    </Space>
                    <span style={{ color: sec.accent, fontSize: 11 }}>
                      {isCollapsed ? <RightOutlined /> : <DownOutlined />}
                    </span>
                  </div>

                  {!isCollapsed && (
                    <div style={{ padding: 7, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {visibleItems.map((item) => renderSkillRow(item, false))}
                      {hiddenCount > 0 && (
                        <Button
                          size="small"
                          type="dashed"
                          block
                          onClick={() =>
                            setExpandedAllTopics((prev) => ({ ...prev, [sec.key]: true }))
                          }
                          style={{
                            borderRadius: 8,
                            minHeight: isMobile ? 36 : 30,
                            fontSize: 12,
                            color: sec.accent,
                            borderColor: sec.border,
                            backgroundColor: sec.bg,
                            fontWeight: 600,
                          }}
                        >
                          {isEnglish
                            ? `+ Show ${hiddenCount} more in ${sec.labelEn}`
                            : `+ Xem thêm ${hiddenCount} bài ${sec.labelVi}`}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {filtered.map((item) => renderSkillRow(item, true))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
