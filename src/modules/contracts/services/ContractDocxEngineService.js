import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import {
  buildBilingualContractMergeContext,
  buildCanonicalContractIntegrityString,
  extractPlaceholdersFromXmlText,
  toUpperAsciiName,
} from '../models/contractTemplate.model';
import {
  computeSha256Hex,
  injectSignaturesIntoDocxZip,
} from '../models/contractDocxInjector.model';

const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * ContractDocxEngineService — Sub-Feature Service (`Rule 01`)
 * Lazy-loads `pizzip` & `docxtemplater` to inspect `.docx` templates,
 * merge 18+ bilingual contract fields + custom merge tags, and embed Party A & Party B PNG signatures.
 */
export class ContractDocxEngineService extends BaseModuleService {
  static async _loadDocxLibraries() {
    const [{ default: PizZip }, { default: Docxtemplater }] = await Promise.all([
      import('pizzip'),
      import('docxtemplater'),
    ]);
    return { PizZip, Docxtemplater };
  }

  static async inspectTemplateBuffer(arrayBuffer, isEnglish = false) {
    const { PizZip } = await this._loadDocxLibraries();
    let zip;
    try {
      zip = new PizZip(arrayBuffer);
    } catch {
      return {
        valid: false,
        placeholders: [],
        knownTags: [],
        customTags: [],
        syntaxErrors: [
          isEnglish
            ? 'Invalid Microsoft Word (.docx) archive.'
            : 'Tệp không phải định dạng Microsoft Word (.docx) hợp lệ.',
        ],
      };
    }

    const docFile = zip.file('word/document.xml');
    if (!docFile) {
      return {
        valid: false,
        placeholders: [],
        knownTags: [],
        customTags: [],
        syntaxErrors: [
          isEnglish
            ? 'Missing word/document.xml structure inside .docx file.'
            : 'Thiếu cấu trúc word/document.xml trong tệp .docx.',
        ],
      };
    }

    const xmlChunks = [];
    Object.keys(zip.files || {}).forEach((fname) => {
      if (
        fname === 'word/document.xml' ||
        /^word\/header\d*\.xml$/.test(fname) ||
        /^word\/footer\d*\.xml$/.test(fname)
      ) {
        const f = zip.file(fname);
        if (f) xmlChunks.push(f.asText());
      }
    });

    return extractPlaceholdersFromXmlText(xmlChunks.join('\n'));
  }

  static buildOutputFileName(contract = {}) {
    const safeNo = String(contract.contractNo || contract.id || 'HD_LAK')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const safeTeacher = toUpperAsciiName(
      contract.teacherFullName || contract.teacherName || 'TEACHER'
    )
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const statusSuffix = contract.status ? `_${contract.status}` : '';
    return `Hop_Dong_${safeNo}_${safeTeacher}${statusSuffix}.docx`;
  }

  static async generateContractDocx({
    templateArrayBuffer,
    contractRecord,
    isEnglish = false,
  }) {
    if (!templateArrayBuffer) {
      throw new Error(
        isEnglish
          ? 'Master Word (.docx) template binary could not be loaded.'
          : 'Không tải được dữ liệu tệp mẫu Word (.docx).'
      );
    }

    const { PizZip, Docxtemplater } = await this._loadDocxLibraries();
    const zip = new PizZip(templateArrayBuffer);

    const doc = new Docxtemplater(zip, {
      delimiters: { start: '{{', end: '}}' },
      paragraphLoop: true,
      linebreaks: true,
      parser: (tag) => ({
        get: (scope) => {
          const clean = String(tag || '').trim();
          if (clean === '.') return scope;
          return scope && scope[clean] !== undefined && scope[clean] !== null
            ? scope[clean]
            : '';
        },
      }),
      nullGetter: () => '',
    });

    const mergeContext = buildBilingualContractMergeContext(contractRecord);
    try {
      doc.render(mergeContext);
    } catch (renderErr) {
      throw new Error(
        isEnglish
          ? `Failed to render Word template placeholders: ${renderErr?.message || 'Template format error'}`
          : `Không thể trộn dữ liệu vào mẫu Word: ${renderErr?.message || 'Lỗi định dạng thẻ mẫu'}`
      );
    }

    const renderedZip = doc.getZip();
    injectSignaturesIntoDocxZip(renderedZip, {
      partyASignatureDataUrl: contractRecord?.directorSignatureDataUrl || '',
      partyBSignatureDataUrl: contractRecord?.teacherSignatureDataUrl || '',
    });

    // Normalize ZIP entry timestamps deterministically so bit-for-bit DOCX SHA-256 is 100% reproducible on re-download!
    const anchorIso =
      contractRecord?.fullySignedAt ||
      contractRecord?.teacherSignedAt ||
      contractRecord?.directorSignedAt ||
      contractRecord?.signDate ||
      '2026-01-01T00:00:00.000Z';
    const parsedAnchor = new Date(anchorIso);
    const deterministicZipDate = Number.isNaN(parsedAnchor.getTime())
      ? new Date('2026-01-01T00:00:00.000Z')
      : parsedAnchor;
    Object.values(renderedZip.files || {}).forEach((entry) => {
      if (entry && typeof entry === 'object') {
        entry.date = deterministicZipDate;
      }
    });

    const uint8Array = renderedZip.generate({
      type: 'uint8array',
      mimeType: DOCX_MIME_TYPE,
      compression: 'DEFLATE',
    });

    const blob = new Blob([uint8Array], { type: DOCX_MIME_TYPE });
    const fileName = this.buildOutputFileName(contractRecord);
    const canonicalPayload = buildCanonicalContractIntegrityString(contractRecord);
    const contentSha256 = await computeSha256Hex(canonicalPayload);
    const fileSha256 = await computeSha256Hex(uint8Array);

    return {
      uint8Array,
      blob,
      fileName,
      mimeType: DOCX_MIME_TYPE,
      contentSha256,
      fileSha256,
      mergeContext,
    };
  }
}

export default ContractDocxEngineService;
