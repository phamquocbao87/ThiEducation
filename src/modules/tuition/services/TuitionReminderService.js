import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import {
  NotificationService,
  NOTIFICATION_TYPES,
} from '../../../core/services/NotificationService';
import { formatCurrency } from '../../../shared/utils/formatter';

/**
 * Sub-Feature Class 5 (Tuition Module): Realtime Tuition Reminder Dispatcher
 */
export class TuitionReminderService extends BaseModuleService {
  static buildReminderMessage(student, isEnglish = false) {
    const rem = formatCurrency(student?.remainingAmount ?? student?.amountDue ?? 0);
    return isEnglish
      ? `Sent tuition payment reminder (${rem}) to ${student?.name || ''} (${student?.studentCode || ''})!`
      : `Đã gửi thông báo nhắc đóng học phí (${rem}) tới học viên ${student?.name || ''} (${student?.studentCode || ''})!`;
  }

  static async sendTuitionReminder(billRecord, actorUser = null, isEnglish = false) {
    if (!billRecord?.studentId) return null;
    const remText = formatCurrency(billRecord.remainingAmount ?? billRecord.amountDue ?? 0);
    await NotificationService.sendNotification({
      recipientId: billRecord.studentId,
      recipientRole: 'student',
      type: NOTIFICATION_TYPES.TUITION_DUE_REMINDER,
      title: isEnglish
        ? `💳 Tuition Reminder (${billRecord.month}): ${remText} due`
        : `💳 Nhắc đóng học phí kỳ ${billRecord.month}: Còn ${remText}`,
      message: isEnglish
        ? `Hi ${billRecord.name}! Please review your itemized tuition statement (${remText}) and upload your transfer receipt.`
        : `Chào Quý phụ huynh & ${billRecord.name}! Vui lòng kiểm tra bảng kê học phí kỳ ${billRecord.month} (${remText}) và tải lên ảnh chuyển khoản xác nhận nhé.`,
      actionUrl: '/tuition-fees',
      createdBy: actorUser?.id || 'academic',
      createdByName: actorUser?.name || 'Giáo Vụ Đào Tạo',
      createdByRole: actorUser?.role || 'academic',
    });
    return this.buildReminderMessage(billRecord, isEnglish);
  }
}
