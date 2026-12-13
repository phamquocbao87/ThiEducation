import React, { useState } from 'react';
import {
  Button,
  Card,
  Col,
  Empty,
  Input,
  List,
  Popconfirm,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  CopyOutlined,
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  ImportOutlined,
  PlusOutlined,
  RocketOutlined,
  SearchOutlined,
  StarOutlined,
  UpOutlined,
} from '@ant-design/icons';
import {
  getVaultLevelMeta,
  LessonPlanCardPreview,
  TEMPLATE_SCOPES,
  VAULT_LEVEL_OPTIONS,
} from '../../../shared/lesson-vault';

const { Text } = Typography;

/**
 * Tab Quản Trị Kho Giáo Án Mẫu Chuẩn (`/lesson-plans?tab=vault`)
 * - Sổ xuống trực tiếp khung `LessonPlanCardPreview` giống hệt 100% ảnh chụp thực tế của buổi học
 * - Đạt chuẩn 8 chỉ số QC Layout (`Zero Overflow-X`, Mobile Filters `100% width, height: 40`)
 */
export function LessonPlanVaultTab({
  isEnglish = true,
  isMobile = false,
  currentUser = null,
  templates = [],
  allTemplatesCount = 0,
  loading = false,
  canManageOfficial = false,
  queryText = '',
  setQueryText,
  levelFilter = 'ALL',
  setLevelFilter,
  scopeFilter = 'ALL',
  setScopeFilter,
  onOpenCreate,
  onOpenImportFromClass,
  onOpenEdit,
  onClone,
  onPromoteOfficial,
  onDelete,
  onAssignToClass,
}) {
  const [expandedMap, setExpandedMap] = useState({});

  const controlStyle = { width: '100%', height: 40, borderRadius: 8 };
  const firstId = templates?.[0]?.id || null;

  const isExpanded = (id) => {
    if (Object.prototype.hasOwnProperty.call(expandedMap, id)) {
      return Boolean(expandedMap[id]);
    }
    return id === firstId;
  };

  const toggleExpand = (id) => {
    setExpandedMap((prev) => ({ ...prev, [id]: !isExpanded(id) }));
  };

  return (
    <div data-testid="lesson-plan-vault-tab">
      {/* Thanh hành động & Bộ lọc */}
      <Card
        size="small"
        style={{ marginBottom: 16, borderRadius: 12, background: '#f8fafc', borderColor: '#e2e8f0' }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <Space size={8} wrap>
            <Tag color="geekblue" style={{ margin: 0, fontWeight: 700, padding: '2px 10px' }}>
              📚 {isEnglish ? `Stored Lesson Plans: ${allTemplatesCount}` : `Tổng mẫu lưu kho: ${allTemplatesCount}`}
            </Tag>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {isEnglish
                ? 'Reusable standard lesson plans for 1-click session assignment or customization.'
                : 'Kho giáo án lưu sẵn để GV gán nhanh 1 chạm hiện chi tiết ngay hoặc copy vào form tùy chỉnh.'}
            </Text>
          </Space>

          <Space
            wrap
            size={[8, 8]}
            style={isMobile ? { width: '100%' } : undefined}
          >
            <Button
              icon={<ImportOutlined />}
              onClick={onOpenImportFromClass}
              data-testid="btn-vault-import-from-class"
              style={
                isMobile
                  ? { flex: 1, minHeight: 40, borderRadius: 8 }
                  : { minHeight: 38, borderRadius: 8 }
              }
            >
              {isEnglish ? 'Extract from Class' : 'Trích Xuất Từ Lớp'}
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={onOpenCreate}
              data-testid="btn-vault-create-template"
              style={
                isMobile
                  ? { flex: 1, minHeight: 40, borderRadius: 8, fontWeight: 700 }
                  : { minHeight: 38, borderRadius: 8, fontWeight: 700 }
              }
            >
              {isEnglish ? 'New Template' : 'Tạo Giáo Án Mẫu'}
            </Button>
          </Space>
        </div>

        <Row gutter={[10, 10]} align="middle">
          <Col xs={24} md={10}>
            <Input
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={
                isEnglish
                  ? 'Search code, Unit/Week, Essential Question, PDF book...'
                  : 'Tìm mã mẫu, Unit/Week, chủ đề bài học, tên sách PDF...'
              }
              allowClear
              style={controlStyle}
              data-testid="vault-search-input"
            />
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Select
              value={levelFilter}
              onChange={setLevelFilter}
              style={controlStyle}
              data-testid="vault-level-filter"
              options={VAULT_LEVEL_OPTIONS.map((o) => ({
                value: o.value,
                label: isEnglish ? o.labelEn : o.labelVi,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Select
              value={scopeFilter}
              onChange={setScopeFilter}
              style={controlStyle}
              data-testid="vault-scope-filter"
              options={[
                { value: 'ALL', label: isEnglish ? 'All Scopes' : 'Mọi phạm vi mẫu' },
                { value: TEMPLATE_SCOPES.OFFICIAL, label: isEnglish ? '🏛️ Official Templates' : '🏛️ Mẫu Chuẩn Trung Tâm' },
                { value: TEMPLATE_SCOPES.SHARED, label: isEnglish ? '🌐 Shared (Level)' : '🌐 Dùng Chung Cấp Độ' },
                { value: TEMPLATE_SCOPES.PERSONAL, label: isEnglish ? '👤 Personal Templates' : '👤 Mẫu Cá Nhân GV' },
              ]}
            />
          </Col>
        </Row>
      </Card>

      <List
        loading={loading}
        dataSource={templates}
        locale={{
          emptyText: (
            <Empty
              description={
                isEnglish
                  ? 'No stored lesson templates yet. Click "Extract from Class" or "New Template" to populate the Vault!'
                  : 'Chưa có giáo án mẫu nào khớp bộ lọc. Bấm "Trích Xuất Từ Lớp" hoặc "Tạo Giáo Án Mẫu" để lưu sẵn vào kho!'
              }
            />
          ),
        }}
        renderItem={(tpl) => {
          const expanded = isExpanded(tpl.id);
          const lvlMeta = getVaultLevelMeta(tpl.curriculumLevel, isEnglish);
          const isPersonal = tpl.templateScope === TEMPLATE_SCOPES.PERSONAL;
          const isShared = tpl.templateScope === TEMPLATE_SCOPES.SHARED;
          const canEditThis =
            canManageOfficial ||
            ((isPersonal || isShared) && String(tpl.ownerTeacherId) === String(currentUser?.id));
          const matCount = Array.isArray(tpl.attachedMaterials) ? tpl.attachedMaterials.length : 0;

          return (
            <List.Item
              key={tpl.id}
              data-testid={`vault-template-card-${tpl.id}`}
              style={{
                display: 'block',
                background: '#ffffff',
                border: expanded ? '1.5px solid #93c5fd' : '1px solid #e2e8f0',
                borderRadius: 12,
                padding: isMobile ? '12px 14px' : '14px 18px',
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'stretch' : 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div
                  style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                  onClick={() => toggleExpand(tpl.id)}
                >
                  <Space size={[6, 6]} wrap>
                    <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
                      {tpl.code}
                    </Tag>
                    <Tag color="geekblue" style={{ margin: 0 }}>
                      {lvlMeta.label}
                    </Tag>
                    {tpl.unitWeek && (
                      <Tag color="cyan" style={{ margin: 0, fontWeight: 600 }}>
                        {tpl.unitWeek}
                      </Tag>
                    )}
                    <Tag color={isPersonal ? 'purple' : isShared ? 'cyan' : 'green'} style={{ margin: 0 }}>
                      {isPersonal
                        ? isEnglish
                          ? `👤 ${tpl.ownerName || 'Teacher'}`
                          : `👤 Cá nhân (${tpl.ownerName || 'GV'})`
                        : isShared
                        ? isEnglish
                          ? `🌐 Shared (${tpl.ownerName || 'Teacher'})`
                          : `🌐 Dùng chung (${tpl.ownerName || 'GV'})`
                        : isEnglish
                        ? '🏛️ Official'
                        : '🏛️ Mẫu Chuẩn'}
                    </Tag>
                    {matCount > 0 && (
                      <Tag color="purple" style={{ margin: 0 }}>
                        📎 {matCount} PDF
                      </Tag>
                    )}
                    {tpl.usageCount > 0 && (
                      <Tag color="default" style={{ margin: 0 }}>
                        {isEnglish ? `Used ${tpl.usageCount}x` : `Đã dùng ${tpl.usageCount} lần`}
                      </Tag>
                    )}
                  </Space>
                  <div style={{ marginTop: 6 }}>
                    <Text strong style={{ fontSize: 14.5, color: '#0f172a', whiteSpace: 'pre-line' }}>
                      {tpl.lessonTitle}
                    </Text>
                  </div>
                </div>

                <Space wrap size={[6, 6]} style={isMobile ? { width: '100%' } : { flexShrink: 0 }}>
                  <Button
                    size={isMobile ? 'middle' : 'small'}
                    icon={expanded ? <UpOutlined /> : <DownOutlined />}
                    onClick={() => toggleExpand(tpl.id)}
                    style={{ minHeight: isMobile ? 40 : 32, borderRadius: 8, flex: isMobile ? '1 1 auto' : undefined }}
                    data-testid={`btn-vault-toggle-${tpl.id}`}
                  >
                    {expanded
                      ? isEnglish
                        ? 'Hide Detail'
                        : 'Thu gọn'
                      : isEnglish
                      ? 'View Detail'
                      : 'Xem chi tiết'}
                  </Button>

                  <Button
                    type="primary"
                    size={isMobile ? 'middle' : 'small'}
                    icon={<RocketOutlined />}
                    onClick={() => onAssignToClass?.(tpl)}
                    style={{ minHeight: isMobile ? 40 : 32, borderRadius: 8, fontWeight: 600, flex: isMobile ? '1 1 auto' : undefined }}
                    data-testid={`btn-vault-assign-${tpl.id}`}
                  >
                    {isEnglish ? 'Assign to Class' : 'Gán Vào Lớp'}
                  </Button>

                  {(isPersonal || isShared) && canManageOfficial && (
                    <Button
                      size={isMobile ? 'middle' : 'small'}
                      icon={<StarOutlined />}
                      onClick={() => onPromoteOfficial?.(tpl)}
                      style={{ minHeight: isMobile ? 40 : 32, borderRadius: 8, color: '#d97706', borderColor: '#fcd34d', flex: isMobile ? '1 1 auto' : undefined }}
                      data-testid={`btn-vault-promote-${tpl.id}`}
                    >
                      {isEnglish ? 'Promote Official' : 'Duyệt Chuẩn'}
                    </Button>
                  )}

                  {canEditThis && (
                    <>
                      <Button
                        size={isMobile ? 'middle' : 'small'}
                        icon={<EditOutlined />}
                        onClick={() => onOpenEdit?.(tpl)}
                        style={{ minHeight: isMobile ? 40 : 32, minWidth: isMobile ? 40 : 32, borderRadius: 8 }}
                        data-testid={`btn-vault-edit-${tpl.id}`}
                      />
                      <Button
                        size={isMobile ? 'middle' : 'small'}
                        icon={<CopyOutlined />}
                        onClick={() => onClone?.(tpl)}
                        style={{ minHeight: isMobile ? 40 : 32, minWidth: isMobile ? 40 : 32, borderRadius: 8 }}
                        data-testid={`btn-vault-clone-${tpl.id}`}
                      />
                      <Popconfirm
                        title={
                          isEnglish
                            ? 'Remove this template from Vault?'
                            : 'Xóa giáo án mẫu này khỏi Kho?'
                        }
                        onConfirm={() => onDelete?.(tpl)}
                      >
                        <Button
                          danger
                          size={isMobile ? 'middle' : 'small'}
                          icon={<DeleteOutlined />}
                          style={{ minHeight: isMobile ? 40 : 32, minWidth: isMobile ? 40 : 34, borderRadius: 8 }}
                          data-testid={`btn-vault-delete-${tpl.id}`}
                        />
                      </Popconfirm>
                    </>
                  )}
                </Space>
              </div>

              {expanded && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px dashed #e2e8f0' }}>
                  <LessonPlanCardPreview template={tpl} isEnglish={isEnglish} />
                </div>
              )}
            </List.Item>
          );
        }}
      />
    </div>
  );
}
