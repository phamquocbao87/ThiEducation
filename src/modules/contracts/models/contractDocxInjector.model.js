/**
 * Pure OpenXML (.docx) PNG Signature Injector & Integrity Hash Helper (`Rule 01`)
 * Works identically in Node.js (`node --test`) and Browser without paid plugins.
 */
import { SIG_ANCHOR_PARTY_A, SIG_ANCHOR_PARTY_B } from './contractTemplate.model.js';

const EMU_PER_PIXEL = 9525; // 96 DPI OpenXML standard: 914400 / 96 = 9525 EMU

export function decodeDataUrlToUint8Array(dataUrl = '') {
  const clean = String(dataUrl || '').trim();
  if (!clean) return null;
  const commaIdx = clean.indexOf(',');
  const b64 = (commaIdx >= 0 ? clean.slice(commaIdx + 1) : clean).replace(/\s+/g, '');
  if (!b64) return null;

  try {
    if (typeof Buffer !== 'undefined') {
      const buf = Buffer.from(b64, 'base64');
      return buf.length > 0 ? new Uint8Array(buf) : null;
    }
    const binStr = atob(b64);
    const out = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) {
      out[i] = binStr.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export function isValidPngBytes(bytes) {
  if (!bytes || bytes.length < 32) return false;
  return (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

export function isValidPngDataUrl(dataUrl = '') {
  if (!String(dataUrl || '').startsWith('data:image/png;base64,')) return false;
  const bytes = decodeDataUrlToUint8Array(dataUrl);
  return isValidPngBytes(bytes);
}

export function uint8ArrayToBase64(bytes) {
  if (!bytes || bytes.length === 0) return '';
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUint8Array(b64 = '') {
  return decodeDataUrlToUint8Array(b64);
}

export function readPngDimensions(pngBytes, fallback = { width: 260, height: 90 }) {
  if (!isValidPngBytes(pngBytes)) return fallback;
  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width > 0 && height > 0 && width < 10000 && height < 10000) {
    return { width, height };
  }
  return fallback;
}

export function computeSignatureEmuSize(pngBytes, maxWidthPx = 165, maxHeightPx = 62) {
  const { width, height } = readPngDimensions(pngBytes);
  const scale = Math.min(maxWidthPx / width, maxHeightPx / height, 1.5);
  const finalW = Math.max(70, Math.round(width * scale));
  const finalH = Math.max(28, Math.round(height * scale));
  return {
    cx: finalW * EMU_PER_PIXEL,
    cy: finalH * EMU_PER_PIXEL,
  };
}

export function buildOpenXmlInlineImageDrawing({ relId, docPrId, name, cx, cy }) {
  return (
    `<w:drawing>` +
    `<wp:inline distT="0" distB="0" distL="0" distR="0" ` +
    `xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">` +
    `<wp:extent cx="${cx}" cy="${cy}"/>` +
    `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
    `<wp:docPr id="${docPrId}" name="${name}"/>` +
    `<wp:cNvGraphicFramePr>` +
    `<a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>` +
    `</wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
    `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:nvPicPr>` +
    `<pic:cNvPr id="${docPrId}" name="${name}"/>` +
    `<pic:cNvPicPr/>` +
    `</pic:nvPicPr>` +
    `<pic:blipFill>` +
    `<a:blip r:embed="${relId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>` +
    `<a:stretch><a:fillRect/></a:stretch>` +
    `</pic:blipFill>` +
    `<pic:spPr>` +
    `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
    `</pic:spPr>` +
    `</pic:pic>` +
    `</a:graphicData>` +
    `</a:graphic>` +
    `</wp:inline>` +
    `</w:drawing>`
  );
}

const DEFAULT_RELS_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';

function ensurePngContentType(contentTypesXml = '') {
  if (!contentTypesXml) return contentTypesXml;
  if (/Extension\s*=\s*['"]png['"]/i.test(contentTypesXml)) return contentTypesXml;
  const expanded = contentTypesXml.replace(/<Types([^>]*)\/>/i, '<Types$1></Types>');
  return expanded.replace(
    /<\/Types>/i,
    '<Default Extension="png" ContentType="image/png"/></Types>'
  );
}

function ensureImageRelationship(relsXmlInput, relId, targetPath) {
  let relsXml = relsXmlInput && relsXmlInput.trim() ? relsXmlInput : DEFAULT_RELS_XML;
  if (relsXml.includes(`Id="${relId}"`) || relsXml.includes(`Id='${relId}'`)) return relsXml;
  relsXml = relsXml.replace(/<Relationships([^>]*)\/>/i, '<Relationships$1></Relationships>');
  const relTag =
    `<Relationship Id="${relId}" ` +
    `Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" ` +
    `Target="${targetPath}"/>`;
  return relsXml.replace(/<\/Relationships>/i, `${relTag}</Relationships>`);
}

/**
 * Thay thế anchor `__SIG_ANCHOR_PARTY_*__` ngay cả khi nằm chung `<w:t>` với text/khoảng trắng xung quanh
 * và tự động cấp `docPrId` duy nhất cho từng lần xuất hiện (Body, Header, Footer).
 */
function replaceTextAnchorWithDrawing(xmlContent, anchorToken, makeDrawingForNextId) {
  const escaped = anchorToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tTagPattern = new RegExp(
    `<w:t(\\s[^>]*)?>([\\s\\S]*?${escaped}[\\s\\S]*?)<\\/w:t>`,
    'g'
  );
  let replacedCount = 0;
  const updatedXml = xmlContent.replace(tTagPattern, (_full, _attrs, innerText) => {
    const parts = innerText.split(anchorToken);
    const pieces = [];
    for (let i = 0; i < parts.length; i += 1) {
      if (parts[i]) {
        pieces.push(`<w:t xml:space="preserve">${parts[i]}</w:t>`);
      }
      if (i < parts.length - 1) {
        replacedCount += 1;
        pieces.push(makeDrawingForNextId());
      }
    }
    return pieces.join('');
  });
  return { xml: updatedXml, replacedCount };
}

/**
 * Chèn ảnh chữ ký PNG của Giám đốc (Bên A) và/hoặc Giáo viên (Bên B) vào mọi part XML của `.docx`
 */
export function injectSignaturesIntoDocxZip(
  zip,
  { partyASignatureDataUrl = '', partyBSignatureDataUrl = '' } = {}
) {
  const rawA = decodeDataUrlToUint8Array(partyASignatureDataUrl);
  const rawB = decodeDataUrlToUint8Array(partyBSignatureDataUrl);
  const sigABytes = isValidPngBytes(rawA) ? rawA : null;
  const sigBBytes = isValidPngBytes(rawB) ? rawB : null;

  const xmlPartNames = Object.keys(zip.files || {}).filter(
    (fname) =>
      fname === 'word/document.xml' ||
      /^word\/header\d*\.xml$/.test(fname) ||
      /^word\/footer\d*\.xml$/.test(fname)
  );

  if (!sigABytes && !sigBBytes) {
    xmlPartNames.forEach((partName) => {
      const txt = zip.file(partName)?.asText();
      if (txt && (txt.includes(SIG_ANCHOR_PARTY_A) || txt.includes(SIG_ANCHOR_PARTY_B))) {
        zip.file(
          partName,
          txt.replaceAll(SIG_ANCHOR_PARTY_A, '').replaceAll(SIG_ANCHOR_PARTY_B, '')
        );
      }
    });
    return zip;
  }

  let contentTypesXml = zip.file('[Content_Types].xml')?.asText() || '';
  contentTypesXml = ensurePngContentType(contentTypesXml);
  if (contentTypesXml) {
    zip.file('[Content_Types].xml', contentTypesXml);
  }

  if (sigABytes) zip.file('word/media/sig_party_a.png', sigABytes);
  if (sigBBytes) zip.file('word/media/sig_party_b.png', sigBBytes);

  const sizeA = sigABytes ? computeSignatureEmuSize(sigABytes) : null;
  const sizeB = sigBBytes ? computeSignatureEmuSize(sigBBytes) : null;
  let nextDocPrId = 9100;

  xmlPartNames.forEach((partName) => {
    let xml = zip.file(partName)?.asText() || '';
    if (!xml) return;

    const baseName = partName.replace(/^word\//, '');
    const relsPath = `word/_rels/${baseName}.rels`;
    let relsXml = zip.file(relsPath)?.asText() || '';
    let relsTouched = false;

    if (sigABytes && xml.includes(SIG_ANCHOR_PARTY_A)) {
      const relIdA = 'rIdLakSigPartyA';
      const resA = replaceTextAnchorWithDrawing(xml, SIG_ANCHOR_PARTY_A, () => {
        nextDocPrId += 1;
        return buildOpenXmlInlineImageDrawing({
          relId: relIdA,
          docPrId: nextDocPrId,
          name: `PartyASignature_${nextDocPrId}`,
          cx: sizeA.cx,
          cy: sizeA.cy,
        });
      });
      if (resA.replacedCount > 0) {
        xml = resA.xml;
        relsXml = ensureImageRelationship(relsXml, relIdA, 'media/sig_party_a.png');
        relsTouched = true;
      }
    }

    if (sigBBytes && xml.includes(SIG_ANCHOR_PARTY_B)) {
      const relIdB = 'rIdLakSigPartyB';
      const resB = replaceTextAnchorWithDrawing(xml, SIG_ANCHOR_PARTY_B, () => {
        nextDocPrId += 1;
        return buildOpenXmlInlineImageDrawing({
          relId: relIdB,
          docPrId: nextDocPrId,
          name: `PartyBSignature_${nextDocPrId}`,
          cx: sizeB.cx,
          cy: sizeB.cy,
        });
      });
      if (resB.replacedCount > 0) {
        xml = resB.xml;
        relsXml = ensureImageRelationship(relsXml, relIdB, 'media/sig_party_b.png');
        relsTouched = true;
      }
    }

    xml = xml.replaceAll(SIG_ANCHOR_PARTY_A, '').replaceAll(SIG_ANCHOR_PARTY_B, '');
    zip.file(partName, xml);
    if (relsTouched) {
      zip.file(relsPath, relsXml);
    }
  });

  return zip;
}

export async function computeSha256Hex(inputStringOrBytes) {
  const bytes =
    typeof inputStringOrBytes === 'string'
      ? new TextEncoder().encode(inputStringOrBytes)
      : inputStringOrBytes;

  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const hashBuf = await subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
