import * as admin from 'firebase-admin';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import * as fs from 'fs';
import * as path from 'path';
import { doc, getDoc, setDoc } from './adminFirestoreCompat';

export type RoutingMode = 'DEV_ONLY' | 'DUAL_MIRROR' | 'PROD_ONLY';
export type LakEnvKey = 'dev' | 'prod';

export interface ZoomRouterConfig {
  routingMode: RoutingMode;
  writeToDev: boolean;
  writeToProd: boolean;
  earlyLeaveThresholdMinutes: number;
  autoTrashZoomCloudAfterDays: number;
  minRecordingDurationSeconds: number;
  minRecordingSizeBytes: number;
  updatedBy: string;
  updatedAt: string;
}

const DATABASE_ID = 'lakeducationdb';
const ROUTER_COLLECTION = 'zoom_sync_config';
const ROUTER_DOC_ID = 'router';

function resolveServiceAccountPath(fileName: string): string | null {
  const candidates = [
    path.resolve(__dirname, `../../${fileName}`),
    path.resolve(__dirname, `../../../${fileName}`),
    path.resolve(__dirname, `../../../../hosting-store/functions/${fileName}`),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function ensureAdminApp(
  appName: string,
  projectId: string,
  envJsonKey: string,
  saFileName: string
): admin.app.App {
  const existing = admin.apps.find((a) => a?.name === appName);
  if (existing) return existing;

  const rawEnvJson = process.env[envJsonKey];
  if (rawEnvJson) {
    const parsed = JSON.parse(rawEnvJson);
    return admin.initializeApp(
      { credential: admin.credential.cert(parsed), projectId },
      appName
    );
  }

  const saPath = resolveServiceAccountPath(saFileName);
  if (saPath) {
    const parsed = JSON.parse(fs.readFileSync(saPath, 'utf8'));
    return admin.initializeApp(
      { credential: admin.credential.cert(parsed), projectId },
      appName
    );
  }

  return admin.initializeApp({ projectId }, appName);
}

const appDev = ensureAdminApp(
  'LAK_ZOOM_ADMIN_DEV',
  'lakeducation-dev',
  'LAKE_DEV_SERVICE_ACCOUNT_JSON',
  'lakeducation-dev-service-account.json'
);
const appProd = ensureAdminApp(
  'LAK_ZOOM_ADMIN_PROD',
  'lakeducation',
  'LAKE_PROD_SERVICE_ACCOUNT_JSON',
  'lakeducation-prod-service-account.json'
);

export const dbDev: Firestore = getFirestore(appDev, DATABASE_ID);
export const dbProd: Firestore = getFirestore(appProd, DATABASE_ID);

try {
  dbDev.settings({ ignoreUndefinedProperties: true });
} catch {}
try {
  dbProd.settings({ ignoreUndefinedProperties: true });
} catch {}

export const DEFAULT_ROUTER_CONFIG: ZoomRouterConfig = {
  routingMode: 'DEV_ONLY',
  writeToDev: true,
  writeToProd: false,
  earlyLeaveThresholdMinutes: 10,
  autoTrashZoomCloudAfterDays: 7,
  minRecordingDurationSeconds: 600,
  minRecordingSizeBytes: 25 * 1024 * 1024,
  updatedBy: 'SYSTEM_INIT',
  updatedAt: new Date().toISOString(),
};

let cachedRouter: { data: ZoomRouterConfig; expiresAt: number } | null = null;

export async function getZoomRouterConfig(forceRefresh = false): Promise<ZoomRouterConfig> {
  const now = Date.now();
  if (!forceRefresh && cachedRouter && cachedRouter.expiresAt > now) {
    return cachedRouter.data;
  }

  const ref = doc(dbDev, ROUTER_COLLECTION, ROUTER_DOC_ID);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, DEFAULT_ROUTER_CONFIG);
    cachedRouter = { data: DEFAULT_ROUTER_CONFIG, expiresAt: now + 15_000 };
    return DEFAULT_ROUTER_CONFIG;
  }

  const raw = (snap.data() || {}) as Partial<ZoomRouterConfig>;
  const mode: RoutingMode =
    raw.routingMode === 'DUAL_MIRROR' || raw.routingMode === 'PROD_ONLY'
      ? raw.routingMode
      : 'DEV_ONLY';

  const normalized: ZoomRouterConfig = {
    routingMode: mode,
    writeToDev: mode === 'DEV_ONLY' || mode === 'DUAL_MIRROR',
    writeToProd: mode === 'PROD_ONLY' || mode === 'DUAL_MIRROR',
    earlyLeaveThresholdMinutes: Number(raw.earlyLeaveThresholdMinutes ?? 10),
    autoTrashZoomCloudAfterDays: Number(raw.autoTrashZoomCloudAfterDays ?? 7),
    minRecordingDurationSeconds: Number(raw.minRecordingDurationSeconds ?? 600),
    minRecordingSizeBytes: Number(raw.minRecordingSizeBytes ?? 25 * 1024 * 1024),
    updatedBy: raw.updatedBy || 'ADM001',
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };

  cachedRouter = { data: normalized, expiresAt: now + 15_000 };
  return normalized;
}

export async function updateZoomRouterConfig(
  patch: Partial<ZoomRouterConfig>,
  actorId = 'ADM001'
): Promise<ZoomRouterConfig> {
  const current = await getZoomRouterConfig(true);
  const nextMode: RoutingMode =
    patch.routingMode === 'DUAL_MIRROR' || patch.routingMode === 'PROD_ONLY' || patch.routingMode === 'DEV_ONLY'
      ? patch.routingMode
      : current.routingMode;

  const updated: ZoomRouterConfig = {
    ...current,
    ...patch,
    routingMode: nextMode,
    writeToDev: nextMode === 'DEV_ONLY' || nextMode === 'DUAL_MIRROR',
    writeToProd: nextMode === 'PROD_ONLY' || nextMode === 'DUAL_MIRROR',
    updatedBy: actorId,
    updatedAt: new Date().toISOString(),
  };

  await setDoc(doc(dbDev, ROUTER_COLLECTION, ROUTER_DOC_ID), updated);
  if (updated.writeToProd) {
    await setDoc(doc(dbProd, ROUTER_COLLECTION, ROUTER_DOC_ID), updated);
  }
  cachedRouter = { data: updated, expiresAt: Date.now() + 15_000 };
  return updated;
}

export function prioritizeProdFirstTargets<T extends { env: LakEnvKey }>(targets: T[]): T[] {
  return [...targets].sort((a, b) => {
    if (a.env === b.env) return 0;
    return a.env === 'prod' ? -1 : 1;
  });
}

export async function resolveWebhookTargets(): Promise<Array<{ env: LakEnvKey; db: Firestore }>> {
  const cfg = await getZoomRouterConfig();
  const targets: Array<{ env: LakEnvKey; db: Firestore }> = [];
  // BG-20261208-03: Ưu tiên PROD đứng đầu (Source of Truth) khi bật writeToProd / DUAL_MIRROR
  if (cfg.writeToProd) targets.push({ env: 'prod', db: dbProd });
  if (cfg.writeToDev) targets.push({ env: 'dev', db: dbDev });
  if (targets.length === 0) {
    targets.push({ env: 'dev', db: dbDev });
  }
  return prioritizeProdFirstTargets(targets);
}

export function resolveReadOnlyTargetDb(requestedEnv?: string): { env: LakEnvKey; db: Firestore } {
  const cleanEnv: LakEnvKey = requestedEnv === 'prod' ? 'prod' : 'dev';
  return cleanEnv === 'prod' ? { env: 'prod', db: dbProd } : { env: 'dev', db: dbDev };
}

export async function resolveApiTargetDb(requestedEnv?: string): Promise<{ env: LakEnvKey; db: Firestore }> {
  const cleanEnv: LakEnvKey = requestedEnv === 'prod' ? 'prod' : 'dev';
  if (cleanEnv === 'prod') {
    const cfg = await getZoomRouterConfig(true);
    if (!cfg.writeToProd) {
      throw new Error(
        'PROD_WRITE_LOCKED: Hệ thống đang khóa an toàn ở chế độ DEV_ONLY. Hãy gạt công tắc sang DUAL_MIRROR hoặc PROD_ONLY trước khi ghi lên Production.'
      );
    }
    return { env: 'prod', db: dbProd };
  }
  return { env: 'dev', db: dbDev };
}

export async function resolveWriteTargetsForAction(
  requestedEnv?: string
): Promise<Array<{ env: LakEnvKey; db: Firestore }>> {
  const cleanEnv: LakEnvKey = requestedEnv === 'prod' ? 'prod' : 'dev';
  // BG-20261208-03: Mọi thao tác gọi từ DEV/Localhost (x-lak-target-env: dev) chỉ ghi vào dbDev, tuyệt đối không chạm dbProd
  if (cleanEnv === 'dev') {
    return [{ env: 'dev', db: dbDev }];
  }
  const cfg = await getZoomRouterConfig(true);
  if (cfg.routingMode === 'DUAL_MIRROR') {
    return [
      { env: 'prod', db: dbProd },
      { env: 'dev', db: dbDev },
    ];
  }
  const single = await resolveApiTargetDb(requestedEnv);
  return [single];
}
