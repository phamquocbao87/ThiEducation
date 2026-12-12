import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Button, Space, Typography, Upload, message } from 'antd';
import { ClearOutlined, EditOutlined, UploadOutlined } from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';

const { Text } = Typography;

const MIN_INK_PIXELS = 60;

function countNonTransparentInkPixels(canvas) {
  if (!canvas) return 0;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let count = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 24) {
      count += 1;
      if (count >= MIN_INK_PIXELS) return count;
    }
  }
  return count;
}

/**
 * ContractSignaturePad — Digital Signature Canvas (Desktop Mouse + Mobile 390px Touch)
 * - Rejects accidental 1-pixel blank taps (< 60 ink pixels).
 * - Auto-syncs Quick Sign cursive signature when `signerDisplayName` changes.
 * - Auto-scales long passport names (> 26 chars) without truncation.
 * - Strips opaque white JPEG paper backgrounds to transparent PNG alpha.
 */
export const ContractSignaturePad = ({
  value = '',
  onChange,
  signerDisplayName = '',
  disabled = false,
  testIdPrefix = 'sig-pad',
}) => {
  const { isEnglish } = useLanguage();
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const isQuickSignModeRef = useRef(false);
  const lastEmittedUrlRef = useRef('');
  const [hasInk, setHasInk] = useState(Boolean(value));

  const renderCursiveNameOntoCanvas = useCallback(
    (nameInput) => {
      const canvas = canvasRef.current;
      if (!canvas) return '';
      const cleanName = String(nameInput || '').trim();
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (cleanName.length < 2) {
        setHasInk(false);
        lastEmittedUrlRef.current = '';
        onChange?.('');
        return '';
      }

      ctx.save();
      ctx.fillStyle = '#0f3d91';
      ctx.strokeStyle = '#0f3d91';
      let fontSize = 32;
      ctx.font = `italic 600 ${fontSize}px "Georgia", "Times New Roman", serif`;
      const maxTextWidth = canvas.width - 48;
      while (fontSize > 15 && ctx.measureText(cleanName).width > maxTextWidth) {
        fontSize -= 2;
        ctx.font = `italic 600 ${fontSize}px "Georgia", "Times New Roman", serif`;
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.translate(canvas.width / 2, canvas.height / 2 - 4);
      ctx.rotate(-0.04);
      ctx.fillText(cleanName, 0, 0);

      const lineHalf = Math.min(130, Math.max(60, ctx.measureText(cleanName).width / 2));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-lineHalf, 18);
      ctx.quadraticCurveTo(0, 8, lineHalf + 5, 16);
      ctx.stroke();
      ctx.restore();

      const pngUrl = canvas.toDataURL('image/png');
      lastEmittedUrlRef.current = pngUrl;
      setHasInk(true);
      onChange?.(pngUrl);
      return pngUrl;
    },
    [onChange]
  );

  // Repaint externally provided PNG dataUrl if remounted
  useEffect(() => {
    setHasInk(Boolean(value));
    if (!value) {
      const canvas = canvasRef.current;
      if (canvas && lastEmittedUrlRef.current) {
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        lastEmittedUrlRef.current = '';
      }
      return;
    }
    if (value !== lastEmittedUrlRef.current && canvasRef.current) {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        lastEmittedUrlRef.current = value;
      };
      img.src = value;
    }
  }, [value]);

  // Keep Quick Sign synchronized if user edits Full Legal Name after clicking Quick Sign
  useEffect(() => {
    if (isQuickSignModeRef.current && !disabled) {
      renderCursiveNameOntoCanvas(signerDisplayName);
    }
  }, [signerDisplayName, disabled, renderCursiveNameOntoCanvas]);

  const getCanvasPoint = (evt) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || 1);
    const scaleY = canvas.height / (rect.height || 1);
    return {
      x: (evt.clientX - rect.left) * scaleX,
      y: (evt.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (evt) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (isQuickSignModeRef.current) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      isQuickSignModeRef.current = false;
    }
    canvas.setPointerCapture?.(evt.pointerId);
    const ctx = canvas.getContext('2d');
    const pt = getCanvasPoint(evt);
    ctx.strokeStyle = '#0f3d91';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
  };

  const handlePointerMove = (evt) => {
    if (!isDrawingRef.current || disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pt = getCanvasPoint(evt);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const emitValidatedCanvasPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const inkCount = countNonTransparentInkPixels(canvas);
    if (inkCount < MIN_INK_PIXELS) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      setHasInk(false);
      lastEmittedUrlRef.current = '';
      onChange?.('');
      return;
    }
    const pngUrl = canvas.toDataURL('image/png');
    lastEmittedUrlRef.current = pngUrl;
    setHasInk(true);
    onChange?.(pngUrl);
  };

  const handlePointerUp = (evt) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    canvas?.releasePointerCapture?.(evt.pointerId);
    emitValidatedCanvasPng();
  };

  const handleClear = () => {
    isQuickSignModeRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    }
    lastEmittedUrlRef.current = '';
    setHasInk(false);
    onChange?.('');
  };

  const handleAutoSignCursive = () => {
    if (disabled) return;
    const cleanName = String(signerDisplayName || '').trim();
    if (cleanName.length < 2) {
      message.warning(
        isEnglish
          ? 'Please enter the signatory full name before generating a signature.'
          : 'Vui lòng nhập đầy đủ họ tên người ký trước khi tạo chữ ký mẫu.'
      );
      return;
    }
    isQuickSignModeRef.current = true;
    renderCursiveNameOntoCanvas(cleanName);
  };

  const handleUploadImage = (file) => {
    isQuickSignModeRef.current = false;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => {
        message.error(
          isEnglish
            ? 'Invalid image file. Please select a PNG or JPG signature image.'
            : 'Tệp ảnh không hợp lệ. Vui lòng chọn ảnh chữ ký PNG hoặc JPG.'
        );
      };
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const scale = Math.min(
          (canvas.width - 24) / (img.width || 1),
          (canvas.height - 16) / (img.height || 1)
        );
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);

        // Strip near-white paper backgrounds from JPEG photos to clean transparent PNG alpha
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const px = imgData.data;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] > 0 && px[i] > 238 && px[i + 1] > 238 && px[i + 2] > 238) {
            px[i + 3] = 0;
          }
        }
        ctx.putImageData(imgData, 0, 0);
        emitValidatedCanvasPng();
      };
      img.src = String(e.target?.result || '');
    };
    reader.readAsDataURL(file);
    return false;
  };

  return (
    <div
      data-testid={`${testIdPrefix}-container`}
      style={{
        border: '1.5px dashed #91caff',
        borderRadius: 10,
        padding: 12,
        background: '#f8fbff',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <Text strong style={{ fontSize: 13, color: '#0958d9' }}>
          {isEnglish
            ? 'Draw Digital Signature (or generate / upload image):'
            : 'Ký chữ ký điện tử (vẽ trực tiếp, tạo chữ ký mẫu hoặc tải ảnh):'}
        </Text>
        <Space wrap size={6}>
          <Button
            icon={<EditOutlined />}
            disabled={disabled}
            onClick={handleAutoSignCursive}
            data-testid={`${testIdPrefix}-btn-autosign`}
            style={{ minHeight: 40, borderRadius: 8 }}
          >
            {isEnglish ? 'Quick Sign' : 'Tạo chữ ký mẫu'}
          </Button>
          <Upload
            accept=".png,.jpg,.jpeg,.webp"
            showUploadList={false}
            beforeUpload={handleUploadImage}
            disabled={disabled}
          >
            <Button
              icon={<UploadOutlined />}
              disabled={disabled}
              data-testid={`${testIdPrefix}-btn-upload`}
              style={{ minHeight: 40, borderRadius: 8 }}
            >
              {isEnglish ? 'Upload Image' : 'Tải ảnh'}
            </Button>
          </Upload>
          <Button
            danger
            icon={<ClearOutlined />}
            disabled={disabled || !hasInk}
            onClick={handleClear}
            data-testid={`${testIdPrefix}-btn-clear`}
            style={{ minHeight: 40, borderRadius: 8 }}
          >
            {isEnglish ? 'Clear' : 'Xóa'}
          </Button>
        </Space>
      </div>

      <div
        style={{
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: 8,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <canvas
          ref={canvasRef}
          width={460}
          height={130}
          data-testid={`${testIdPrefix}-canvas`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            width: '100%',
            height: 120,
            display: 'block',
            touchAction: 'none',
            cursor: disabled ? 'not-allowed' : 'crosshair',
          }}
        />
        {!hasInk && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              fontSize: 13,
            }}
          >
            {isEnglish ? 'Draw your signature inside this box' : 'Vẽ chữ ký vào khung này'}
          </div>
        )}
      </div>
    </div>
  );
};

export default ContractSignaturePad;
