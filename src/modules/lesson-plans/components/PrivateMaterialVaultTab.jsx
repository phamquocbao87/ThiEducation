import React from 'react';
import { Alert, Button, Empty, Input, List, Space, Tag, Typography } from 'antd';
import {
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FolderOpenOutlined,
  LockOutlined,
  ReloadOutlined,
} from '@ant-design/icons';

const { Text, Paragraph } = Typography;

export function PrivateMaterialVaultTab({
  isEnglish,
  isMobile,
  currentUser,
  canUploadPrivate,
  materials,
  loadingMaterials,
  materialQuery,
  setMaterialQuery,
  onReload,
  onOpenCreate,
  onOpenEdit,
  onPreview,
  onDelete,
}) {
  const renderReferenceWarning = (refs) => (
    <div>
      <Paragraph>
        {isEnglish
          ? `This material is currently attached to ${refs.length} lesson plan(s):`
          : `Tài liệu này đang được gắn vào ${refs.length} buổi giáo án:`}
      </Paragraph>
      <ul style={{ paddingLeft: 18, marginBottom: 8 }}>
        {refs.slice(0, 5).map((r, idx) => (
          <li key={idx}>
            <strong>{r.className}</strong> —{' '}
            {isEnglish ? `Session ${r.sessionIndex}` : `Buổi ${r.sessionIndex}`}
          </li>
        ))}
      </ul>
      <Text type="danger">
        {isEnglish
          ? 'Deleting it will make existing lesson plan attachments unavailable.'
          : 'Nếu xóa, các giáo án trên sẽ không thể mở lại tệp này.'}
      </Text>
    </div>
  );

  return (
    <div>
      <Alert
        type="info"
        showIcon
        icon={<LockOutlined />}
        style={{ marginBottom: 16, borderRadius: 10 }}
        message={
          isEnglish
            ? 'Protected Private Reference Vault'
            : 'Kho Tài Liệu Tham Khảo Nội Bộ (Quyền Hạn Hạn Chế)'
        }
        description={
          isEnglish
            ? 'Files uploaded here are restricted strictly to internal teaching & academic staff (Lesson Planners, Teachers, Academic, Director & Admin). Public links are disabled.'
            : 'Tài liệu tại đây được giới hạn chỉ dành cho đội ngũ chuyên môn nội bộ (Chuyên viên soạn giáo án, Giáo viên, Giáo vụ, Giám đốc và Quản trị viên) với tài khoản đang hoạt động.'
        }
      />

      <div
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          flexWrap: 'wrap',
          gap: 10,
          justifyContent: 'space-between',
          marginBottom: 16,
        }}
      >
        <Space
          wrap
          style={{ flex: 1, width: isMobile ? '100%' : 'auto' }}
          direction={isMobile ? 'vertical' : 'horizontal'}
        >
          <Input.Search
            value={materialQuery}
            onChange={(e) => setMaterialQuery(e.target.value)}
            onSearch={() => onReload()}
            placeholder={
              isEnglish ? 'Search private materials...' : 'Tìm tài liệu tham khảo riêng tư...'
            }
            style={{ width: isMobile ? '100%' : 280, maxWidth: '100%' }}
            allowClear
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={() => onReload()}
            block={isMobile}
            style={isMobile ? { height: 40, borderRadius: 8 } : undefined}
          >
            {isEnglish ? 'Refresh' : 'Làm mới'}
          </Button>
        </Space>
        {canUploadPrivate && (
          <Button
            type="primary"
            icon={<CloudUploadOutlined />}
            onClick={onOpenCreate}
            block={isMobile}
            style={isMobile ? { height: 40, borderRadius: 8 } : undefined}
            data-testid="btn-open-private-upload"
          >
            {isEnglish ? 'Upload Private Material' : 'Tải Lên Tài Liệu Riêng Tư'}
          </Button>
        )}
      </div>

      <List
        loading={loadingMaterials}
        dataSource={materials}
        locale={{
          emptyText: (
            <Empty
              description={
                isEnglish
                  ? 'No private reference materials yet'
                  : 'Chưa có tài liệu tham khảo riêng tư nào'
              }
            />
          ),
        }}
        renderItem={(mat) => {
          const isOwnerOrManager =
            ['academic', 'director', 'admin'].includes(currentUser?.role) ||
            (currentUser?.role === 'lesson_planner' &&
              (mat.uploadedByUserId === currentUser?.id ||
                mat.uploadedByUid === currentUser?.uid ||
                mat.uploadedByUid === currentUser?.firebaseUid));

          return (
            <List.Item
              key={mat.id}
              style={{
                background: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: '12px 16px',
                marginBottom: 10,
              }}
              actions={[
                <Button
                  key="preview"
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => onPreview(mat)}
                  data-testid={`btn-preview-private-${mat.id}`}
                >
                  {isEnglish ? 'Preview' : 'Xem'}
                </Button>,
                ...(isOwnerOrManager
                  ? [
                      <Button
                        key="edit"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => onOpenEdit(mat)}
                      >
                        {isEnglish ? 'Edit' : 'Sửa'}
                      </Button>,
                      <Button
                        key="del"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() => onDelete(mat, renderReferenceWarning)}
                        data-testid={`btn-delete-private-${mat.id}`}
                      >
                        {isEnglish ? 'Delete' : 'Xóa'}
                      </Button>,
                    ]
                  : []),
              ]}
            >
              <List.Item.Meta
                avatar={
                  <FolderOpenOutlined style={{ fontSize: 24, color: '#7c3aed', marginTop: 4 }} />
                }
                title={
                  <Space wrap>
                    <Text strong>{mat.title || mat.fileName}</Text>
                    <Tag color="purple" icon={<LockOutlined />}>
                      Private
                    </Tag>
                    {mat.category && <Tag color="blue">{mat.category}</Tag>}
                  </Space>
                }
                description={
                  <Space direction="vertical" size={2}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {mat.fileName} • {((Number(mat.size) || 0) / 1024).toFixed(1)} KB •{' '}
                      {isEnglish ? 'Uploaded by' : 'Người tải'}:{' '}
                      {mat.uploadedByName || mat.uploadedByUserId}
                    </Text>
                    {mat.description && <Text style={{ fontSize: 12 }}>{mat.description}</Text>}
                  </Space>
                }
              />
            </List.Item>
          );
        }}
      />
    </div>
  );
}
