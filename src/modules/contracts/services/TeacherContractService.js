import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { DriveStorageService } from '../../../core/services/DriveStorageService';
import { NotificationService, NOTIFICATION_TYPES } from '../../../core/services/NotificationService';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  CONTRACT_AUDIT_ACTIONS,
  CONTRACT_LIFECYCLE_STATUS,
  isAcademicEditableContractStatus,
  isImmutableSignedContract,
  isTeacherVisibleContractStatus,
} from '../models/contracts.model';
import {
  buildCanonicalContractIntegrityString,
  computeContractEndDate,
  CONTRACT_TAX_OPTIONS,
  convertVndToUsd,
  DEFAULT_OFFICIAL_CONTRACT_TEMPLATE,
  DEFAULT_PARTY_A_LEGAL_INFO,
  DEFAULT_SESSION_HOURS,
  DEFAULT_USD_EXCHANGE_RATE,
  resolveFeeBasisFromContract,
  resolveTaxOptionFromContract,
  resolveWithholdingTaxRate,
  sanitizeXmlSafeText,
  toIsoYmd,
  toUpperAsciiName,
  validateContractForDirectorSubmission,
} from '../models/contractTemplate.model';
import { isValidPngDataUrl } from '../models/contractDocxInjector.model';
import { ContractDocxEngineService } from './ContractDocxEngineService';

export class TeacherContractService extends BaseModuleService {
  static COLLECTION_NAME = 'contracts';
  static _allKnownContractIds = new Set();

  static async _waitForAuth() {
    if (auth && typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
  }

  static sanitizeUndefined(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map((item) => this.sanitizeUndefined(item));
    const clean = {};
    Object.entries(obj).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = this.sanitizeUndefined(v);
      }
    });
    return clean;
  }

  /**
   * Đọc danh sách hợp đồng từ Cloud Firestore (cô lập nghiêm ngặt theo Role & Trạng thái)
   * - `teacher`: Chỉ truy vấn `teacherId == myId` và `status in ['DIRECTOR_SIGNED', 'FULLY_SIGNED', 'Active']`
   * - `accountant`: Chỉ truy vấn các hợp đồng chính thức (`DIRECTOR_SIGNED`, `FULLY_SIGNED`, `Active`), ẩn bản nháp đang soạn của Giáo vụ
   */
  static async getAllContracts({ teacherId = null, viewerRole = null } = {}) {
    if (!IS_FIREBASE_ENABLED || !db) return [];
    await this._waitForAuth();

    try {
      const colRef = collection(db, this.COLLECTION_NAME);
      const role = String(viewerRole || '').toLowerCase();
      let rawDocs = [];

      const officialStatuses = [
        CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED,
        CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED,
        CONTRACT_LIFECYCLE_STATUS.LEGACY_ACTIVE,
      ];

      if (teacherId && (role === 'teacher' || !role)) {
        const snaps = await Promise.all(
          officialStatuses.map((st) =>
            getDocs(
              query(
                colRef,
                where('teacherId', '==', String(teacherId)),
                where('status', '==', st)
              )
            )
          )
        );
        const byId = new Map();
        snaps.forEach((snap) => {
          snap.docs.forEach((d) => byId.set(d.id, { ...d.data(), id: d.id }));
        });
        rawDocs = Array.from(byId.values());
      } else if (role === 'accountant') {
        const snaps = await Promise.all(
          officialStatuses.map((st) =>
            getDocs(query(colRef, where('status', '==', st)))
          )
        );
        const byId = new Map();
        snaps.forEach((snap) => {
          snap.docs.forEach((d) => byId.set(d.id, { ...d.data(), id: d.id }));
        });
        rawDocs = Array.from(byId.values());
      } else {
        const source = teacherId
          ? query(colRef, where('teacherId', '==', String(teacherId)))
          : colRef;
        const snap = await getDocs(source);
        rawDocs = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      }

      rawDocs.forEach((c) => {
        if (c.id) this._allKnownContractIds.add(String(c.id).toUpperCase());
      });

      return rawDocs
        .filter((c) => !c.isDeleted && c.status !== 'Deleted')
        .sort((a, b) =>
          String(b.updatedAt || b.createdAt || '').localeCompare(
            String(a.updatedAt || a.createdAt || '')
          )
        );
    } catch (err) {
      console.warn('[TeacherContractService] Lỗi đọc Firestore contracts:', err.message);
      return [];
    }
  }

  static async saveContract(
    contractData,
    { allowTransitionToFullySigned = false, isEnglish = false } = {}
  ) {
    if (!IS_FIREBASE_ENABLED || !db || !contractData?.id) return contractData;
    await this._waitForAuth();

    if (
      contractData.status === CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR &&
      contractData.templateId !== 'TPL_HDDV_LAK_2026_BILINGUAL' &&
      !contractData.taxReviewConfirmed
    ) {
      throw new Error(
        isEnglish
          ? 'Legal & Tax Review confirmation is required before submitting the agreement to the Director.'
          : 'Bắt buộc xác nhận rà soát phân loại Thuế TNCN (Phương án A/B/C) trước khi gửi trình Giám đốc.'
      );
    }

    const docRef = doc(db, this.COLLECTION_NAME, contractData.id);
    const nowIso = new Date().toISOString();

    const savedPayload = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(docRef);
      let mergedAuditLogs = Array.isArray(contractData.auditLogs)
        ? contractData.auditLogs
        : [];

      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        if (isImmutableSignedContract(existingData)) {
          throw new Error(
            isEnglish
              ? 'This agreement has been signed by both parties and is permanently locked against modification.'
              : 'Hợp đồng đã được hai bên ký hoàn tất và bị khóa cứng bất biến, không thể chỉnh sửa hoặc xóa.'
          );
        }
        if (
          contractData.status === CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED &&
          !allowTransitionToFullySigned
        ) {
          throw new Error(
            isEnglish
              ? 'Final signed state can only be completed through Party B counter-signature.'
              : 'Trạng thái hoàn tất ký 2 bên chỉ được thiết lập khi Giáo viên ký Bên B.'
          );
        }
        // Bảo toàn lịch sử Audit Log nếu có nhiều Giáo vụ cùng lưu liên tiếp
        const dbLogs = Array.isArray(existingData.auditLogs) ? existingData.auditLogs : [];
        const seenIds = new Set(mergedAuditLogs.map((l) => l?.id).filter(Boolean));
        dbLogs.forEach((oldLog) => {
          if (oldLog?.id && !seenIds.has(oldLog.id)) {
            mergedAuditLogs.push(oldLog);
          }
        });
      }

      const sanitized = this.sanitizeUndefined({
        ...contractData,
        auditLogs: mergedAuditLogs,
        isDeleted: Boolean(contractData.isDeleted),
        status: contractData.isDeleted
          ? 'Deleted'
          : contractData.status || CONTRACT_LIFECYCLE_STATUS.DRAFT,
        deletedAt: contractData.isDeleted
          ? contractData.deletedAt || nowIso
          : null,
        updatedAt: nowIso,
      });

      tx.set(docRef, sanitized, { merge: true });
      return sanitized;
    });

    return savedPayload;
  }

  static generateNextContractId(contracts = [], signYear = null) {
    const year = Number(signYear) || new Date().getFullYear();
    const safeList = Array.isArray(contracts) ? contracts : [];
    const existingIds = new Set([
      ...Array.from(this._allKnownContractIds),
      ...safeList.map((c) => String(c.id || '').toUpperCase()),
    ]);
    let maxNum = 0;
    for (const idStr of existingIds) {
      const match = String(idStr || '').match(/^HD-(\d{4})-(\d+)$/i);
      if (match && Number(match[1]) === year) {
        const num = parseInt(match[2], 10);
        if (!Number.isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
    let candidateNum = maxNum + 1;
    let candidateId = `HD-${year}-${String(candidateNum).padStart(3, '0')}`;
    while (existingIds.has(candidateId.toUpperCase())) {
      candidateNum += 1;
      candidateId = `HD-${year}-${String(candidateNum).padStart(3, '0')}`;
    }
    this._allKnownContractIds.add(candidateId.toUpperCase());
    return candidateId;
  }

  static async deleteContract(contractId, isEnglish = false) {
    if (!IS_FIREBASE_ENABLED || !db || !contractId) return;
    await this._waitForAuth();

    const docRef = doc(db, this.COLLECTION_NAME, contractId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const cur = snap.data();
      if (
        [
          CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR,
          CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED,
          CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED,
        ].includes(cur.status)
      ) {
        throw new Error(
          isEnglish
            ? 'Cannot delete an agreement that is under Director review or already signed.'
            : 'Không thể xóa hợp đồng đang chờ Giám đốc duyệt hoặc đã có chữ ký.'
        );
      }
    }
    await setDoc(
      docRef,
      {
        isDeleted: true,
        status: 'Deleted',
        deletedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  }

  static getScopedContracts(contracts, currentUser) {
    const role = String(currentUser?.role || '').toLowerCase();
    if (!role || ['student', 'lesson_planner'].includes(role)) return [];

    if (role === 'teacher') {
      const myId = String(currentUser?.id || currentUser?.code || '').trim();
      return (contracts || []).filter(
        (c) =>
          String(c.teacherId || '').trim() === myId &&
          isTeacherVisibleContractStatus(c.status)
      );
    }

    if (role === 'accountant') {
      return (contracts || []).filter(
        (c) =>
          c.source === 'PROFILE_SYNCED' || isTeacherVisibleContractStatus(c.status)
      );
    }

    return this.scopeByRole(contracts, currentUser, {
      teacherIdField: 'teacherId',
      teacherNameField: 'teacherName',
    });
  }

  static buildAuditEntry(action, actor, noteVi = '', noteEn = '') {
    return {
      id: `AUD_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      action,
      actorId: actor?.id || actor?.code || 'SYSTEM',
      actorName: actor?.name || 'System',
      actorRole: actor?.role || 'system',
      note: String(noteVi || '').trim(),
      noteEn: String(noteEn || noteVi || '').trim(),
      timestamp: new Date().toISOString(),
    };
  }

  static buildContractRecordFromForm({
    existingContract = null,
    existingContracts = [],
    formValues = {},
    selectedTeacher = null,
    targetStatus = CONTRACT_LIFECYCLE_STATUS.DRAFT,
    actor = null,
    auditAction = CONTRACT_AUDIT_ACTIONS.CREATE_DRAFT,
    auditNoteVi = '',
    auditNoteEn = '',
    isEnglish = false,
  }) {
    if (existingContract && isImmutableSignedContract(existingContract)) {
      throw new Error(
        isEnglish
          ? 'This agreement is already signed by both parties and cannot be modified.'
          : 'Hợp đồng đã được hai bên ký hoàn tất, không được phép sửa đổi.'
      );
    }

    const signDate = toIsoYmd(formValues.signDate) || new Date().toISOString().slice(0, 10);
    const signYear = Number(signDate.slice(0, 4)) || new Date().getFullYear();
    const isRealExisting = Boolean(
      existingContract?.id && existingContract.source !== 'PROFILE_SYNCED'
    );
    const id = isRealExisting
      ? existingContract.id
      : this.generateNextContractId(existingContracts, signYear);

    const termMonths = Math.max(
      1,
      Number(formValues.termMonths || existingContract?.termMonths || 12)
    );
    // Luôn tính startDate & endDate trực tiếp từ signDate + termMonths để không bao giờ lưu stale date cũ
    const startDate = signDate;
    const endDate = computeContractEndDate(startDate, termMonths);

    const hourlyRateVnd = Number(
      formValues.hourlyRateVnd || existingContract?.hourlyRateVnd || 225000
    );
    const usdExchangeRate = Number(
      formValues.usdExchangeRate ||
        existingContract?.usdExchangeRate ||
        DEFAULT_USD_EXCHANGE_RATE
    );
    const hourlyRateUsd = Number(
      formValues.hourlyRateUsd || convertVndToUsd(hourlyRateVnd, usdExchangeRate)
    );
    const sessionHours = Number(
      formValues.sessionHours || existingContract?.sessionHours || DEFAULT_SESSION_HOURS
    );
    const ratePerSession = Math.round(hourlyRateVnd * sessionHours);

    const feeBasis = resolveFeeBasisFromContract({
      feeBasis: formValues.feeBasis || existingContract?.feeBasis,
    });
    const taxOption = resolveTaxOptionFromContract({
      taxOption: formValues.taxOption,
      withholdingTaxRate: formValues.withholdingTaxRate,
      hasDtaExemption: formValues.hasDtaExemption,
      corReferenceNo: formValues.corReferenceNo,
      hasBir2303: formValues.hasBir2303,
      birForm2303No: formValues.birForm2303No,
    });
    const corReferenceNo =
      taxOption === CONTRACT_TAX_OPTIONS.OPTION_A_DTA_0
        ? sanitizeXmlSafeText(formValues.corReferenceNo || existingContract?.corReferenceNo || '')
        : '';
    const hasBir2303 =
      taxOption === CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5 || Boolean(formValues.hasBir2303);
    const birForm2303No = hasBir2303
      ? sanitizeXmlSafeText(formValues.birForm2303No || '')
      : '';
    const withholdingTaxRate = resolveWithholdingTaxRate(
      hasBir2303,
      birForm2303No,
      formValues?.withholdingTaxRate,
      taxOption
    );

    const legalFullName = sanitizeXmlSafeText(
      formValues.teacherFullName ||
        selectedTeacher?.name ||
        existingContract?.teacherFullName ||
        existingContract?.teacherName ||
        ''
    );

    const prevLogs = Array.isArray(existingContract?.auditLogs)
      ? existingContract.auditLogs
      : [];
    const nowIso = new Date().toISOString();

    const baseExisting = isRealExisting ? { ...existingContract } : {};
    // Strip any stale signature fields when building a draft/pending record
    delete baseExisting.directorSignatureDataUrl;
    delete baseExisting.directorSignedAt;
    delete baseExisting.directorSignedBy;
    delete baseExisting.directorSignedByName;
    delete baseExisting.teacherSignatureDataUrl;
    delete baseExisting.teacherSignedAt;
    delete baseExisting.teacherSignedBy;
    delete baseExisting.fullySignedAt;
    delete baseExisting.isImmutableLocked;
    delete baseExisting.contractContentHash;
    delete baseExisting.finalDocxMeta;
    delete baseExisting.directorSignedDocxMeta;

    return {
      ...baseExisting,
      id,
      contractNo: sanitizeXmlSafeText(
        formValues.contractNo ||
          existingContract?.contractNo ||
          `${id.slice(-3)}/${signYear}/HĐDV-LAK`
      ),
      templateId:
        formValues.templateId ||
        existingContract?.templateId ||
        DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id,
      teacherId: isRealExisting
        ? existingContract.teacherId
        : selectedTeacher?.id ||
          selectedTeacher?.code ||
          formValues.teacherId ||
          existingContract?.teacherId ||
          '',
      teacherName: sanitizeXmlSafeText(
        selectedTeacher?.name ||
          formValues.teacherName ||
          existingContract?.teacherName ||
          legalFullName
      ),
      teacherEnglishName: sanitizeXmlSafeText(
        selectedTeacher?.englishName ||
          formValues.teacherEnglishName ||
          existingContract?.teacherEnglishName ||
          legalFullName
      ),
      teacherEmail: sanitizeXmlSafeText(
        formValues.teacherEmail ||
          selectedTeacher?.email ||
          existingContract?.teacherEmail ||
          ''
      ),
      teacherPhone: sanitizeXmlSafeText(
        formValues.teacherPhone ||
          selectedTeacher?.phoneNumber ||
          selectedTeacher?.phone ||
          existingContract?.teacherPhone ||
          ''
      ),
      teacherFullName: legalFullName,
      teacherSignatureName: toUpperAsciiName(legalFullName),
      nationalityVi: sanitizeXmlSafeText(formValues.nationalityVi || 'Philippines'),
      nationalityEn: sanitizeXmlSafeText(
        formValues.nationalityEn || formValues.nationalityVi || 'Philippines'
      ),
      passportNo: sanitizeXmlSafeText(formValues.passportNo || ''),
      passportIssueDate: toIsoYmd(formValues.passportIssueDate || ''),
      passportExpiryDate: toIsoYmd(formValues.passportExpiryDate || ''),
      feeBasis,
      taxOption,
      taxReviewConfirmed: Boolean(
        formValues.taxReviewConfirmed ?? existingContract?.taxReviewConfirmed
      ),
      hasDtaExemption: taxOption === CONTRACT_TAX_OPTIONS.OPTION_A_DTA_0,
      corReferenceNo,
      hasBir2303,
      birForm2303No,
      withholdingTaxRate,
      residentialAddress: sanitizeXmlSafeText(formValues.residentialAddress || ''),
      teachingCertificate: sanitizeXmlSafeText(
        formValues.teachingCertificate || 'TESOL 120h'
      ),
      bankAccountHolder: sanitizeXmlSafeText(
        formValues.bankAccountHolder || toUpperAsciiName(legalFullName)
      ),
      bankAccountNo: sanitizeXmlSafeText(formValues.bankAccountNo || ''),
      bankName: sanitizeXmlSafeText(formValues.bankName || ''),
      bankSwiftCode: sanitizeXmlSafeText(formValues.bankSwiftCode || '').toUpperCase(),
      type: formValues.type || existingContract?.type || 'Full-time Native',
      hourlyRateVnd,
      usdExchangeRate,
      hourlyRateUsd,
      sessionHours,
      ratePerSession,
      minSessionsPerMonth: Number(
        formValues.minSessionsPerMonth || existingContract?.minSessionsPerMonth || 24
      ),
      signDate,
      termMonths,
      startDate,
      endDate,
      partyARepVi: sanitizeXmlSafeText(
        formValues.partyARepVi || DEFAULT_PARTY_A_LEGAL_INFO.repVi
      ),
      partyARepEn: sanitizeXmlSafeText(
        formValues.partyARepEn || DEFAULT_PARTY_A_LEGAL_INFO.repEn
      ),
      partyARepSignName: sanitizeXmlSafeText(
        formValues.partyARepSignName || DEFAULT_PARTY_A_LEGAL_INFO.repSignName
      ),
      customMergeValues:
        formValues.customMergeValues || existingContract?.customMergeValues || {},
      syncBackToTeacherProfile: formValues.syncBackToTeacherProfile !== false,
      status: targetStatus,
      isDeleted: false,
      deletedAt: null,
      createdBy: existingContract?.createdBy || actor?.id || actor?.code || '',
      createdByName: existingContract?.createdByName || actor?.name || '',
      createdAt: existingContract?.createdAt || nowIso,
      updatedAt: nowIso,
      auditLogs: [
        this.buildAuditEntry(auditAction, actor, auditNoteVi, auditNoteEn),
        ...prevLogs,
      ],
    };
  }

  /**
   * Chỉ đồng bộ các trường hồ sơ pháp lý / SWIFT về `users/{teacherId}` SAU KHI Giám đốc đã duyệt ký!
   * Tuyệt đối không ghi đè hồ sơ thật từ các bản nháp chưa được kiểm duyệt.
   */
  static async syncContractFieldsToTeacherProfile(contractRecord) {
    if (!IS_FIREBASE_ENABLED || !db || !contractRecord?.teacherId) return;
    if (contractRecord.syncBackToTeacherProfile === false) return;
    await this._waitForAuth();
    try {
      const userRef = doc(db, 'users', String(contractRecord.teacherId));
      const patch = this.sanitizeUndefined({
        ...(contractRecord.passportNo ? { idCardNumber: contractRecord.passportNo } : {}),
        ...(contractRecord.passportIssueDate
          ? { passportIssueDate: contractRecord.passportIssueDate }
          : {}),
        ...(contractRecord.passportExpiryDate
          ? { passportExpiryDate: contractRecord.passportExpiryDate }
          : {}),
        ...(contractRecord.teacherFullName
          ? { legalFullName: contractRecord.teacherFullName }
          : {}),
        ...(contractRecord.teacherPhone
          ? { phoneNumber: contractRecord.teacherPhone }
          : {}),
        ...(contractRecord.residentialAddress
          ? { address: contractRecord.residentialAddress }
          : {}),
        ...(contractRecord.teachingCertificate
          ? { certificate: contractRecord.teachingCertificate }
          : {}),
        ...(contractRecord.bankAccountHolder
          ? { bankAccountHolder: contractRecord.bankAccountHolder }
          : {}),
        ...(contractRecord.bankAccountNo
          ? { bankAccountNo: contractRecord.bankAccountNo }
          : {}),
        ...(contractRecord.bankName ? { bankName: contractRecord.bankName } : {}),
        ...(contractRecord.bankSwiftCode
          ? { bankSwiftCode: contractRecord.bankSwiftCode }
          : {}),
        feeBasis: contractRecord.feeBasis || 'GROSS',
        taxOption: contractRecord.taxOption || 'OPTION_C_PIT_20',
        corReferenceNo: contractRecord.corReferenceNo || '',
        hasBir2303: Boolean(contractRecord.hasBir2303),
        birForm2303No: contractRecord.birForm2303No || '',
      });
      if (Object.keys(patch).length > 0) {
        await setDoc(userRef, patch, { merge: true });
      }
    } catch (err) {
      console.warn('[TeacherContractService] Đồng bộ hồ sơ GV bỏ qua:', err.message);
    }
  }

  static async saveDraftContract({
    existingContract = null,
    existingContracts = [],
    formValues = {},
    selectedTeacher = null,
    actor = null,
    isEnglish = false,
  }) {
    if (
      existingContract &&
      existingContract.source !== 'PROFILE_SYNCED' &&
      !isAcademicEditableContractStatus(existingContract.status)
    ) {
      throw new Error(
        isEnglish
          ? 'This contract is pending approval or already signed and cannot be edited as a draft.'
          : 'Hợp đồng đang chờ duyệt hoặc đã ký, không thể sửa bản nháp.'
      );
    }

    const isUpdate = Boolean(
      existingContract && existingContract.source !== 'PROFILE_SYNCED'
    );
    const record = this.buildContractRecordFromForm({
      existingContract,
      existingContracts,
      formValues,
      selectedTeacher,
      targetStatus: CONTRACT_LIFECYCLE_STATUS.DRAFT,
      actor,
      auditAction: isUpdate
        ? CONTRACT_AUDIT_ACTIONS.UPDATE_DRAFT
        : CONTRACT_AUDIT_ACTIONS.CREATE_DRAFT,
      auditNoteVi: isUpdate
        ? 'Cập nhật bản nháp hợp đồng'
        : 'Khởi tạo bản nháp hợp đồng từ hồ sơ Giáo viên',
      auditNoteEn: isUpdate
        ? 'Updated contract draft'
        : 'Created contract draft from Teacher profile',
      isEnglish,
    });

    return this.saveContract(record, { isEnglish });
  }

  static async submitForDirectorReview({
    existingContract = null,
    existingContracts = [],
    formValues = {},
    selectedTeacher = null,
    actor = null,
    isEnglish = false,
  }) {
    if (
      existingContract &&
      existingContract.source !== 'PROFILE_SYNCED' &&
      !isAcademicEditableContractStatus(existingContract.status)
    ) {
      throw new Error(
        isEnglish
          ? 'Only Draft or Returned agreements can be submitted for Director review.'
          : 'Chỉ hợp đồng ở trạng thái Nháp hoặc Yêu cầu sửa lại mới được gửi duyệt.'
      );
    }

    const editingId =
      existingContract && existingContract.source !== 'PROFILE_SYNCED'
        ? existingContract.id
        : '';
    const validation = validateContractForDirectorSubmission(
      formValues,
      isEnglish,
      existingContracts,
      editingId
    );
    if (!validation.valid) {
      throw new Error(validation.errors.join(' • '));
    }

    const record = this.buildContractRecordFromForm({
      existingContract,
      existingContracts,
      formValues,
      selectedTeacher,
      targetStatus: CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR,
      actor,
      auditAction: CONTRACT_AUDIT_ACTIONS.SUBMIT_TO_DIRECTOR,
      auditNoteVi: 'Giáo vụ hoàn tất thông tin và gửi Giám đốc review & ký duyệt',
      auditNoteEn: 'Academic submitted contract to Executive Director for review & signing',
      isEnglish,
    });
    record.submittedForReviewAt = new Date().toISOString();
    record.submittedBy = actor?.id || actor?.code || '';
    record.submittedByName = actor?.name || '';
    record.directorReturnReason = '';

    const saved = await this.saveContract(record, { isEnglish });

    await NotificationService.sendNotification({
      recipientRole: 'director',
      targetKeys: ['ROLE:director', 'ROLE:admin'],
      type: NOTIFICATION_TYPES.GENERAL,
      title: `Contract Pending Director Approval: ${saved.contractNo}`,
      message: `${actor?.name || 'Academic'} submitted contract ${saved.contractNo} for ${saved.teacherFullName} (${saved.hourlyRateVnd?.toLocaleString('en-US')} VND / ${saved.hourlyRateUsd} USD/hr) for review & signature.`,
      actionUrl: `/contracts-payroll?tab=teacher-contracts&contractId=${encodeURIComponent(saved.id)}`,
      metadata: { contractId: saved.id, teacherId: saved.teacherId },
      createdBy: actor?.id || actor?.code || 'academic',
      createdByName: actor?.name || 'Academic',
      createdByRole: actor?.role || 'academic',
    }).catch(() => {});

    return saved;
  }

  static async directorReturnContract({ contract, reason = '', actor, isEnglish = false }) {
    if (!contract || isImmutableSignedContract(contract)) {
      throw new Error(
        isEnglish
          ? 'Cannot return a fully signed agreement.'
          : 'Không thể trả về hợp đồng đã ký hoàn tất.'
      );
    }
    if (
      ![
        CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR,
        CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED,
      ].includes(contract.status)
    ) {
      throw new Error(
        isEnglish
          ? 'Only contracts pending review or awaiting teacher counter-sign can be returned.'
          : 'Chỉ hợp đồng đang Chờ Giám đốc duyệt (hoặc thu hồi trước khi GV ký) mới có thể trả về.'
      );
    }
    const cleanReason = sanitizeXmlSafeText(reason);
    if (!cleanReason) {
      throw new Error(
        isEnglish
          ? 'Please enter revision instructions for Academic Affairs.'
          : 'Vui lòng nhập lý do/nội dung cần Giáo vụ chỉnh sửa.'
      );
    }

    const updated = {
      ...contract,
      status: CONTRACT_LIFECYCLE_STATUS.RETURNED,
      directorSignatureDataUrl: '',
      directorSignedAt: '',
      directorSignedBy: '',
      directorSignedByName: '',
      isPublishedToTeacher: false,
      directorReturnReason: cleanReason,
      directorReturnedAt: new Date().toISOString(),
      directorReturnedBy: actor?.id || actor?.code || '',
      directorReturnedByName: actor?.name || '',
      auditLogs: [
        this.buildAuditEntry(
          CONTRACT_AUDIT_ACTIONS.DIRECTOR_RETURN,
          actor,
          `Giám đốc trả về chỉnh sửa: ${cleanReason}`,
          `Director requested revision: ${cleanReason}`
        ),
        ...(contract.auditLogs || []),
      ],
    };

    const saved = await this.saveContract(updated, { isEnglish });

    await NotificationService.sendNotification({
      recipientRole: 'academic',
      targetKeys: ['ROLE:academic', 'ROLE:admin'],
      type: NOTIFICATION_TYPES.GENERAL,
      title: `Contract Revision Requested: ${saved.contractNo}`,
      message: `Contract ${saved.contractNo} (${saved.teacherFullName}) requires revision: "${cleanReason}"`,
      actionUrl: `/contracts-payroll?tab=teacher-contracts&contractId=${encodeURIComponent(saved.id)}`,
      metadata: { contractId: saved.id, teacherId: saved.teacherId },
      createdBy: actor?.id || actor?.code || 'director',
      createdByName: actor?.name || 'Director',
      createdByRole: actor?.role || 'director',
    }).catch(() => {});

    return saved;
  }

  static async directorApproveAndSign({
    contract,
    signatureDataUrl,
    signerName = '',
    templateArrayBuffer = null,
    actor,
    isEnglish = false,
  }) {
    if (!contract || isImmutableSignedContract(contract)) {
      throw new Error(
        isEnglish
          ? 'Agreement is already fully executed and cannot be re-signed.'
          : 'Hợp đồng đã hoàn tất ký kết, không thể ký lại.'
      );
    }
    if (contract.status !== CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR) {
      throw new Error(
        isEnglish
          ? 'Agreement must be in Pending Director Review status before signing.'
          : 'Hợp đồng phải ở trạng thái Chờ Giám đốc duyệt mới có thể duyệt ký.'
      );
    }
    if (!isValidPngDataUrl(signatureDataUrl)) {
      throw new Error(
        isEnglish
          ? 'Please draw or generate a valid Party A digital signature before approving.'
          : 'Vui lòng ký chữ ký điện tử Bên A (Giám đốc) hợp lệ trước khi phê duyệt.'
      );
    }
    const cleanSigner = toUpperAsciiName(
      signerName || contract.partyARepSignName || actor?.name || DEFAULT_PARTY_A_LEGAL_INFO.repSignName
    );
    if (cleanSigner.length < 2) {
      throw new Error(
        isEnglish
          ? 'Please enter Party A signatory full name.'
          : 'Vui lòng nhập đầy đủ họ tên Người đại diện Bên A ký.'
      );
    }
    if (!templateArrayBuffer) {
      throw new Error(
        isEnglish
          ? 'Unable to load Word template to verify Party A signed document.'
          : 'Không tải được tệp mẫu Word để sinh bản hợp đồng Giám đốc ký.'
      );
    }

    const nowIso = new Date().toISOString();
    const candidate = {
      ...contract,
      status: CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED,
      partyARepSignName: cleanSigner,
      directorSignatureDataUrl: signatureDataUrl,
      directorSignedAt: nowIso,
      directorSignedBy: actor?.id || actor?.code || '',
      directorSignedByName: actor?.name || cleanSigner,
      directorReturnReason: '',
      isPublishedToTeacher: true,
      auditLogs: [
        this.buildAuditEntry(
          CONTRACT_AUDIT_ACTIONS.DIRECTOR_APPROVE_SIGN,
          actor,
          `Giám đốc (${actor?.name || cleanSigner}) đã duyệt và ký Bên A — Mở khóa cho Giáo viên ký Bên B`,
          `Executive Director (${actor?.name || cleanSigner}) approved and signed Party A — Released to Teacher`
        ),
        ...(contract.auditLogs || []),
      ],
    };

    const rendered = await ContractDocxEngineService.generateContractDocx({
      templateArrayBuffer,
      contractRecord: candidate,
      isEnglish,
    });
    candidate.directorSignedContentHash = rendered.contentSha256;

    try {
      const docxFile = new File([rendered.blob], rendered.fileName, {
        type: rendered.mimeType,
      });
      const driveMeta = await DriveStorageService.uploadFile(docxFile, {
        folderPath: DriveStorageService.FOLDERS.CONTRACTS_PDF,
        tag: 'teacher_contract_director_signed',
        title: `${candidate.contractNo} - ${candidate.teacherFullName} (Director Signed)`,
        purpose: 'teacher_contract',
        key: candidate.id,
      });
      candidate.directorSignedDocxMeta = {
        fileName: rendered.fileName,
        fileSha256: rendered.fileSha256,
        driveFileId: driveMeta?.fileId || driveMeta?.id || '',
        uploadedAt: nowIso,
      };
    } catch (err) {
      console.warn('[TeacherContractService] Lưu bản sao Drive bước GĐ ký bỏ qua:', err.message);
    }

    const saved = await this.saveContract(candidate, { isEnglish });
    await this.syncContractFieldsToTeacherProfile(saved);

    if (saved.teacherId) {
      await NotificationService.sendNotification({
        recipientId: saved.teacherId,
        recipientRole: 'teacher',
        targetKeys: [`USER:${saved.teacherId}`],
        type: NOTIFICATION_TYPES.GENERAL,
        title: `Teaching Agreement Ready to Sign (${saved.contractNo})`,
        message: `Your Online Teaching Service Agreement (${saved.contractNo}) has been approved and signed by Director ${saved.partyARepSignName}. Please review and counter-sign.`,
        actionUrl: `/contracts-payroll?tab=teacher-contracts&contractId=${encodeURIComponent(saved.id)}`,
        metadata: { contractId: saved.id, targetRole: 'teacher' },
        createdBy: actor?.id || actor?.code || 'director',
        createdByName: actor?.name || 'Director',
        createdByRole: actor?.role || 'director',
      }).catch(() => {});
    }

    return saved;
  }

  /**
   * Bước 4: Giáo viên Xem & Ký Bên B (`DIRECTOR_SIGNED` -> `FULLY_SIGNED` — KHÓA BẤT BIẾN 100%)
   * - Dùng `runTransaction` kiểm tra chống TOCTOU (đảm bảo điều khoản trên DB khớp 100% với bản Giáo viên vừa đọc)
   */
  static async teacherCounterSign({
    contract,
    signatureDataUrl,
    signerFullName = '',
    templateArrayBuffer = null,
    actor,
    isEnglish = true,
  }) {
    if (!contract || isImmutableSignedContract(contract)) {
      throw new Error(
        isEnglish
          ? 'This agreement is already fully signed and permanently locked.'
          : 'Hợp đồng này đã được ký hoàn tất và khóa bất biến.'
      );
    }
    if (contract.status !== CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED) {
      throw new Error(
        isEnglish
          ? 'This agreement is not awaiting Teacher signature.'
          : 'Hợp đồng chưa ở trạng thái Chờ Giáo viên ký.'
      );
    }
    const actorId = String(actor?.id || actor?.code || '').trim();
    if (actor?.role === 'teacher' && actorId !== String(contract.teacherId || '').trim()) {
      throw new Error(
        isEnglish
          ? 'You are only permitted to sign your own teaching agreement.'
          : 'Bạn chỉ được phép ký hợp đồng của chính mình.'
      );
    }
    if (!isValidPngDataUrl(signatureDataUrl)) {
      throw new Error(
        isEnglish
          ? 'Please draw or generate a valid signature inside the signature box before signing.'
          : 'Vui lòng vẽ chữ ký điện tử hợp lệ vào khung ký trước khi hoàn tất.'
      );
    }
    const cleanSignName = toUpperAsciiName(
      signerFullName || contract.teacherFullName || actor?.name || ''
    );
    if (cleanSignName.length < 2) {
      throw new Error(
        isEnglish
          ? 'Please enter your full legal name as shown on your passport.'
          : 'Vui lòng nhập đầy đủ họ và tên trên Hộ chiếu.'
      );
    }
    if (!templateArrayBuffer) {
      throw new Error(
        isEnglish
          ? 'Unable to load the Word contract template for final cryptographic verification.'
          : 'Không tải được tệp mẫu Word để xác thực chữ ký số cuối cùng.'
      );
    }

    const expectedIntegritySnapshot = buildCanonicalContractIntegrityString(contract);
    const nowIso = new Date().toISOString();

    const previewFullRecord = {
      ...contract,
      status: CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED,
      teacherSignatureDataUrl: signatureDataUrl,
      teacherSignatureName: cleanSignName,
      teacherSignedAt: nowIso,
      teacherSignedBy: actorId,
      fullySignedAt: nowIso,
    };

    const rendered = await ContractDocxEngineService.generateContractDocx({
      templateArrayBuffer,
      contractRecord: previewFullRecord,
      isEnglish,
    });
    const contractContentHash = rendered.contentSha256;
    if (!contractContentHash || contractContentHash.length !== 64) {
      throw new Error(
        isEnglish
          ? 'Failed to generate SHA-256 integrity hash for the agreement.'
          : 'Không thể khởi tạo mã toàn vẹn SHA-256 cho hợp đồng.'
      );
    }

    const finalDocxMeta = {
      fileName: rendered.fileName,
      fileSha256: rendered.fileSha256,
      generatedAt: nowIso,
    };
    try {
      const docxFile = new File([rendered.blob], rendered.fileName, {
        type: rendered.mimeType,
      });
      const driveMeta = await DriveStorageService.uploadFile(docxFile, {
        folderPath: DriveStorageService.FOLDERS.CONTRACTS_PDF,
        tag: 'teacher_contract_fully_signed',
        title: `${contract.contractNo} - ${contract.teacherFullName} (FULLY SIGNED)`,
        purpose: 'teacher_contract_final',
        key: contract.id,
      });
      finalDocxMeta.driveFileId = driveMeta?.fileId || driveMeta?.id || '';
    } catch (err) {
      console.warn('[TeacherContractService] Lưu bản sao Drive bước GV ký bỏ qua:', err.message);
    }

    const newAuditEntry = this.buildAuditEntry(
      CONTRACT_AUDIT_ACTIONS.TEACHER_COUNTER_SIGN,
      actor,
      `Giáo viên (${cleanSignName}) đã ký Bên B — Hợp đồng hoàn tất 2 bên & khóa bất biến`,
      `Teacher (${cleanSignName}) counter-signed Party B — Agreement fully executed & immutably locked`
    );

    let finalRecord = null;

    if (IS_FIREBASE_ENABLED && db) {
      await this._waitForAuth();
      const docRef = doc(db, this.COLLECTION_NAME, contract.id);

      finalRecord = await runTransaction(db, async (tx) => {
        const liveSnap = await tx.get(docRef);
        if (!liveSnap.exists()) {
          throw new Error(
            isEnglish ? 'Agreement record no longer exists.' : 'Không tìm thấy bản ghi hợp đồng.'
          );
        }
        const liveData = { ...liveSnap.data(), id: liveSnap.id };
        if (liveData.status !== CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED) {
          throw new Error(
            isEnglish
              ? 'Agreement status changed on server (recalled or already signed). Please refresh.'
              : 'Trạng thái hợp đồng vừa thay đổi trên máy chủ, vui lòng tải lại trang.'
          );
        }
        const liveIntegrity = buildCanonicalContractIntegrityString(liveData);
        if (liveIntegrity !== expectedIntegritySnapshot) {
          throw new Error(
            isEnglish
              ? 'Contract terms changed since you opened this view. Signing aborted for your protection — please reload and review again.'
              : 'Điều khoản hợp đồng đã thay đổi từ lúc mở màn hình. Hệ thống đã chặn ký để bảo vệ quyền lợi — vui lòng tải lại để đọc lại.'
          );
        }

        const liveLogs = Array.isArray(liveData.auditLogs) ? liveData.auditLogs : [];
        const teacherSignPatch = this.sanitizeUndefined({
          status: CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED,
          teacherSignatureDataUrl: signatureDataUrl,
          teacherSignatureName: cleanSignName,
          teacherSignedAt: nowIso,
          teacherSignedBy: actorId,
          fullySignedAt: nowIso,
          contractContentHash,
          finalDocxMeta,
          isImmutableLocked: true,
          auditLogs: [newAuditEntry, ...liveLogs],
          updatedAt: nowIso,
        });

        tx.update(docRef, teacherSignPatch);
        return { ...liveData, ...teacherSignPatch };
      });
    } else {
      finalRecord = {
        ...previewFullRecord,
        contractContentHash,
        finalDocxMeta,
        isImmutableLocked: true,
        auditLogs: [newAuditEntry, ...(contract.auditLogs || [])],
      };
    }

    await NotificationService.sendNotification({
      recipientRole: 'director',
      targetKeys: ['ROLE:director', 'ROLE:academic', 'ROLE:accountant', 'ROLE:admin'],
      type: NOTIFICATION_TYPES.GENERAL,
      title: `Agreement Fully Signed: ${contract.contractNo} (${contract.teacherFullName})`,
      message: `Teacher ${contract.teacherFullName} counter-signed Agreement ${contract.contractNo}. The contract is now active and immutably locked.`,
      actionUrl: `/contracts-payroll?tab=teacher-contracts&contractId=${encodeURIComponent(contract.id)}`,
      metadata: { contractId: contract.id, teacherId: contract.teacherId },
      createdBy: actorId || 'teacher',
      createdByName: actor?.name || cleanSignName,
      createdByRole: actor?.role || 'teacher',
    }).catch(() => {});

    return finalRecord;
  }

  static createContract(contracts, formValues, selectedTeacher = null) {
    const newContract = this.buildContractRecordFromForm({
      existingContracts: contracts,
      formValues,
      selectedTeacher,
      targetStatus: formValues.status || CONTRACT_LIFECYCLE_STATUS.DRAFT,
    });
    return [newContract, ...(contracts || [])];
  }
}
