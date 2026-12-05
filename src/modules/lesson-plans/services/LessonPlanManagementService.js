import { collection, getDocs } from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { ClassroomRealtimeService } from '../../../shared/services/ClassroomRealtimeService';
import { NotificationService, NOTIFICATION_TYPES } from '../../../core/services/NotificationService';

export class LessonPlanManagementService extends BaseModuleService {
  static async listClasses() {
    if (IS_FIREBASE_ENABLED && auth?.authStateReady) {
      await auth.authStateReady();
    }
    const snapshot = await getDocs(collection(db, 'classes'));
    return snapshot.docs.map((item) => ({ ...item.data(), id: item.id }))
      .filter((item) => !item.isDeleted && item.status !== 'Deleted');
  }
  static async save(classId, sessionIndex, data, user) {
    const plan = await ClassroomRealtimeService.saveLessonPlan(classId, sessionIndex, data, user);
    const classes = await this.listClasses().catch(() => []);
    const cls = classes.find((item) => item.id === classId);
    if (cls?.teacherId && cls.teacherId !== user.id) {
      NotificationService.sendNotification({
        recipientId: cls.teacherId,
        targetKeys: [`USER:${cls.teacherId}`],
        requirePersistence: true,
        recipientRole: 'teacher',
        type: NOTIFICATION_TYPES.LESSON_PLAN_DUE_REMINDER,
        title: `Giáo án ${cls.name || classId} • Buổi ${sessionIndex} đã cập nhật`,
        message: plan.lessonTitle || 'Giáo án buổi học đã được cập nhật.',
        actionUrl: `/classroom/${encodeURIComponent(classId)}?tab=curriculum`,
        metadata: { classId, sessionIndex },
        createdBy: user.id,
        createdByName: user.name || '',
        createdByRole: user.role,
      }).catch((error) => console.warn('[LessonPlanManagementService] Không thể gửi thông báo:', error.message));
    }
    return plan;
  }
}
