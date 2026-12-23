import {
  EmergencyQuestState,
  LanguageCode,
  PlayerStatKey,
  PlayerStats,
  RankDef,
  SystemEventHistoryEntry,
  SystemEventKind,
  SystemEventPriority,
  SystemEventResolution,
  SystemModePreferences,
  SystemOverlayEvent,
  SystemQuietHoursConfig,
  SystemSoundType,
  ThemeMode,
  UserProfile,
} from './types';

export const CURRENT_DB_SCHEMA_VERSION = 3;
export const MAX_SYSTEM_EVENT_HISTORY = 100;
export const ACTIVATION_DEDUPE_KEY = 'system:activation';
export const ACTIVATION_DEDUPE_WINDOW_MS = 2500;

export const SYSTEM_EVENT_PRIORITY_WEIGHT: Record<SystemEventPriority, number> = {
  low: 25,
  normal: 50,
  high: 75,
  critical: 100,
};

export const DEFAULT_SYSTEM_EVENT_TTL_MS: Record<SystemEventKind, number> = {
  system_init: 5 * 60_000,
  quest_new: 12 * 60 * 60_000,
  quest_complete: 60 * 60_000,
  level_up: 24 * 60 * 60_000,
  rank_up: 24 * 60 * 60_000,
  quest_deadline: 4 * 60 * 60_000,
  penalty: 24 * 60 * 60_000,
};

export const DEFAULT_SYSTEM_SOUND_MAP: Record<SystemEventKind, SystemSoundType> = {
  system_init: 'systemInit',
  quest_new: 'quest',
  quest_complete: 'quest',
  level_up: 'levelUp',
  rank_up: 'rankUp',
  quest_deadline: 'warning',
  penalty: 'penalty',
};

export const DEFAULT_SYSTEM_MODE_PREFERENCES: SystemModePreferences = {
  showActivationPopup: true,
  typewriterEnabled: true,
  animationEnabled: true,
  soundEnabled: true,
  hapticsEnabled: true,
  allowSkip: true,
  enabledKinds: {
    system_init: true,
    quest_new: true,
    quest_complete: true,
    level_up: true,
    rank_up: true,
    quest_deadline: true,
    penalty: true,
  },
  soundMapping: { ...DEFAULT_SYSTEM_SOUND_MAP },
  quietHours: {
    enabled: false,
    startTime: '22:00',
    endTime: '07:00',
    allowCritical: true,
  },
};

const VALID_SYSTEM_SOUNDS: ReadonlySet<string> = new Set<SystemSoundType>([
  'none',
  'xp',
  'quest',
  'levelUp',
  'rankUp',
  'timerDone',
  'systemInit',
  'warning',
  'penalty',
]);

const ALL_SYSTEM_EVENT_KINDS: readonly SystemEventKind[] = [
  'system_init',
  'quest_new',
  'quest_complete',
  'level_up',
  'rank_up',
  'quest_deadline',
  'penalty',
];

function sanitizeHHMM(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const m = raw.trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallback;
  }
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function parseMinutesOfDay(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function resolveSystemModePreferences(
  raw?: Partial<SystemModePreferences> | null
): SystemModePreferences {
  const src = raw && typeof raw === 'object' ? raw : {};
  const enabledKinds = { ...DEFAULT_SYSTEM_MODE_PREFERENCES.enabledKinds };
  if (src.enabledKinds && typeof src.enabledKinds === 'object') {
    for (const kind of ALL_SYSTEM_EVENT_KINDS) {
      if (typeof src.enabledKinds[kind] === 'boolean') {
        enabledKinds[kind] = src.enabledKinds[kind];
      }
    }
  }

  const soundMapping: Partial<Record<SystemEventKind, SystemSoundType>> = {
    ...DEFAULT_SYSTEM_SOUND_MAP,
  };
  if (src.soundMapping && typeof src.soundMapping === 'object') {
    for (const kind of ALL_SYSTEM_EVENT_KINDS) {
      const candidate = src.soundMapping[kind];
      if (typeof candidate === 'string' && VALID_SYSTEM_SOUNDS.has(candidate)) {
        soundMapping[kind] = candidate as SystemSoundType;
      }
    }
  }

  const rawQuiet = src.quietHours && typeof src.quietHours === 'object' ? src.quietHours : undefined;
  const quietHours: SystemQuietHoursConfig = {
    enabled:
      typeof rawQuiet?.enabled === 'boolean'
        ? rawQuiet.enabled
        : DEFAULT_SYSTEM_MODE_PREFERENCES.quietHours.enabled,
    startTime: sanitizeHHMM(rawQuiet?.startTime, DEFAULT_SYSTEM_MODE_PREFERENCES.quietHours.startTime),
    endTime: sanitizeHHMM(rawQuiet?.endTime, DEFAULT_SYSTEM_MODE_PREFERENCES.quietHours.endTime),
    allowCritical:
      typeof rawQuiet?.allowCritical === 'boolean'
        ? rawQuiet.allowCritical
        : DEFAULT_SYSTEM_MODE_PREFERENCES.quietHours.allowCritical,
  };

  return {
    showActivationPopup:
      typeof src.showActivationPopup === 'boolean'
        ? src.showActivationPopup
        : DEFAULT_SYSTEM_MODE_PREFERENCES.showActivationPopup,
    typewriterEnabled:
      typeof src.typewriterEnabled === 'boolean'
        ? src.typewriterEnabled
        : DEFAULT_SYSTEM_MODE_PREFERENCES.typewriterEnabled,
    animationEnabled:
      typeof src.animationEnabled === 'boolean'
        ? src.animationEnabled
        : DEFAULT_SYSTEM_MODE_PREFERENCES.animationEnabled,
    soundEnabled:
      typeof src.soundEnabled === 'boolean'
        ? src.soundEnabled
        : DEFAULT_SYSTEM_MODE_PREFERENCES.soundEnabled,
    hapticsEnabled:
      typeof src.hapticsEnabled === 'boolean'
        ? src.hapticsEnabled
        : DEFAULT_SYSTEM_MODE_PREFERENCES.hapticsEnabled,
    allowSkip:
      typeof src.allowSkip === 'boolean'
        ? src.allowSkip
        : DEFAULT_SYSTEM_MODE_PREFERENCES.allowSkip,
    enabledKinds,
    soundMapping,
    quietHours,
  };
}

export function getDefaultPriorityForKind(kind: SystemEventKind): SystemEventPriority {
  switch (kind) {
    case 'system_init':
    case 'penalty':
      return 'critical';
    case 'rank_up':
    case 'level_up':
    case 'quest_deadline':
      return 'high';
    case 'quest_complete':
    case 'quest_new':
    default:
      return 'normal';
  }
}

export function resolveSystemEventSound(
  event: Pick<SystemOverlayEvent, 'kind' | 'soundType'>,
  prefs?: Partial<SystemModePreferences> | null
): SystemSoundType {
  const resolved = resolveSystemModePreferences(prefs);
  const mapped = resolved.soundMapping[event.kind];
  if (mapped && VALID_SYSTEM_SOUNDS.has(mapped)) {
    return mapped;
  }
  if (event.soundType && VALID_SYSTEM_SOUNDS.has(event.soundType)) {
    return event.soundType;
  }
  return DEFAULT_SYSTEM_SOUND_MAP[event.kind] ?? 'quest';
}

export function resolveEffectiveSystemDisplay(params: {
  globalSoundEnabled: boolean;
  globalReduceEffects: boolean;
  prefs?: Partial<SystemModePreferences> | null;
}): {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  animationEnabled: boolean;
  typewriterEnabled: boolean;
  allowSkip: boolean;
} {
  const resolved = resolveSystemModePreferences(params.prefs);
  const animationEnabled = !params.globalReduceEffects && resolved.animationEnabled;
  return {
    soundEnabled: params.globalSoundEnabled && resolved.soundEnabled,
    hapticsEnabled: resolved.hapticsEnabled,
    animationEnabled,
    typewriterEnabled: animationEnabled && resolved.typewriterEnabled,
    allowSkip: resolved.allowSkip,
  };
}

export function isWithinQuietHours(
  quietHours: SystemQuietHoursConfig,
  now: Date | number = Date.now()
): boolean {
  if (!quietHours.enabled) return false;
  const startStr = sanitizeHHMM(quietHours.startTime, '22:00');
  const endStr = sanitizeHHMM(quietHours.endTime, '07:00');
  const startMin = parseMinutesOfDay(startStr);
  const endMin = parseMinutesOfDay(endStr);
  if (startMin === endMin) return false;

  const d = typeof now === 'number' ? new Date(now) : now;
  const currentMin = d.getHours() * 60 + d.getMinutes();

  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight span (e.g. 22:00 -> 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

export function isSystemEventExpired(
  event: Pick<SystemOverlayEvent, 'expiresAtMs'>,
  nowMs: number = Date.now()
): boolean {
  return (
    typeof event.expiresAtMs === 'number' &&
    Number.isFinite(event.expiresAtMs) &&
    nowMs >= event.expiresAtMs
  );
}

export function pruneExpiredSystemEvents(
  queue: readonly SystemOverlayEvent[],
  nowMs: number = Date.now()
): { active: SystemOverlayEvent[]; expired: SystemOverlayEvent[] } {
  const active: SystemOverlayEvent[] = [];
  const expired: SystemOverlayEvent[] = [];
  for (const item of queue) {
    if (isSystemEventExpired(item, nowMs)) {
      expired.push(item);
    } else {
      active.push(item);
    }
  }
  return { active, expired };
}

export function toSystemEventHistoryEntry(
  event: SystemOverlayEvent,
  status: SystemEventResolution,
  nowMs: number = Date.now()
): SystemEventHistoryEntry {
  return {
    id: event.id,
    dedupeKey: event.dedupeKey,
    kind: event.kind,
    priority: event.priority ?? 'normal',
    codeTag: event.codeTag,
    title: event.title,
    message: event.message,
    detailLines: event.detailLines,
    accentTone: event.accentTone,
    soundType: event.soundType,
    createdAtMs: event.createdAtMs ?? nowMs,
    resolvedAtMs: status === 'queued' ? null : nowMs,
    status,
    read: status === 'confirmed' || status === 'dismissed' || status === 'skipped',
    meta: event.meta,
  };
}

export function appendSystemEventHistory(
  history: readonly SystemEventHistoryEntry[],
  entries: readonly SystemEventHistoryEntry[],
  maxEntries: number = MAX_SYSTEM_EVENT_HISTORY
): SystemEventHistoryEntry[] {
  if (entries.length === 0) return [...history];
  const merged = [...entries, ...history];
  const seen = new Set<string>();
  const deduped: SystemEventHistoryEntry[] = [];
  for (const item of merged) {
    const key = `${item.id}:${item.status}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
    if (deduped.length >= maxEntries) break;
  }
  return deduped;
}

export function markSystemHistoryRead(
  history: readonly SystemEventHistoryEntry[],
  eventId?: string
): SystemEventHistoryEntry[] {
  return history.map((entry) => {
    if (eventId === undefined || entry.id === eventId) {
      return entry.read ? entry : { ...entry, read: true };
    }
    return entry;
  });
}

export function createSystemActivationEvent(params: {
  level: number;
  rank: RankDef;
  lang: LanguageCode;
  codeTag: string;
  title: string;
  message: string;
  detailLines?: string[];
  nowMs?: number;
}): SystemOverlayEvent {
  const nowMs = params.nowMs ?? Date.now();
  const rankTitle = params.lang === 'th' ? params.rank.title_th : params.rank.title_en;
  return {
    id: `sys_init_${nowMs}`,
    kind: 'system_init',
    priority: 'critical',
    dedupeKey: ACTIVATION_DEDUPE_KEY,
    dedupeWindowMs: ACTIVATION_DEDUPE_WINDOW_MS,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + DEFAULT_SYSTEM_EVENT_TTL_MS.system_init,
    codeTag: params.codeTag,
    title: params.title,
    message: params.message,
    detailLines: params.detailLines,
    accentTone: 'primary',
    soundType: 'systemInit',
    meta: {
      playerLevel: params.level,
      rankId: params.rank.id,
      rankName: params.rank.name,
      rankTitle,
    },
  };
}

export function shouldEmitActivationEvent(params: {
  prevEnabled: boolean;
  nextEnabled: boolean;
  prefs: SystemModePreferences;
  queue: readonly SystemOverlayEvent[];
  lastActivationAtMs?: number | null;
  nowMs?: number;
}): boolean {
  if (!params.nextEnabled) return false;
  if (params.prevEnabled) return false; // only trigger on false -> true transition
  if (!params.prefs.showActivationPopup || !params.prefs.enabledKinds.system_init) return false;
  if (
    params.queue.some(
      (e) => e.kind === 'system_init' || e.dedupeKey === ACTIVATION_DEDUPE_KEY
    )
  ) {
    return false;
  }
  const nowMs = params.nowMs ?? Date.now();
  if (
    typeof params.lastActivationAtMs === 'number' &&
    nowMs - params.lastActivationAtMs >= 0 &&
    nowMs - params.lastActivationAtMs < ACTIVATION_DEDUPE_WINDOW_MS
  ) {
    return false;
  }
  return true;
}

export function shouldDeferSystemOverlayForAlarm(params: {
  alarmScreenVisible: boolean;
  alarmRinging?: boolean;
  appLocked?: boolean;
}): boolean {
  return Boolean(params.alarmScreenVisible || params.alarmRinging || params.appLocked);
}

export interface EmergencyQuestTemplate {
  templateId: EmergencyQuestState['templateId'];
  titleTh: string;
  titleEn: string;
  captionTh: string;
  captionEn: string;
  durationSec: number;
  rewardXp: number;
  statKey: PlayerStatKey;
  isRestFriendly: boolean;
}

/**
 * Original Awakened timed bonus directives ("เควสต์ฉุกเฉิน").
 * Strictly optional bonus sprints: ZERO XP penalty if cancelled or expired,
 * and always provides a gentle recovery directive on Rest Days.
 */
export const EMERGENCY_QUEST_TEMPLATES: readonly EmergencyQuestTemplate[] = [
  {
    templateId: 'hydrate_sprint',
    titleTh: 'เควสต์ฉุกเฉิน: เติมน้ำทันที',
    titleEn: 'Timed Directive: Hydration Surge',
    captionTh: 'ดื่มน้ำสะอาด 1 แก้ว (250 มล.) ให้เสร็จก่อนหมดเวลาเพื่อรับโบนัส +20 XP',
    captionEn: 'Drink 1 glass of water (250 ml) before the timer hits zero for +20 bonus XP.',
    durationSec: 5 * 60,
    rewardXp: 20,
    statKey: 'VIT',
    isRestFriendly: true,
  },
  {
    templateId: 'focus_sprint',
    titleTh: 'เควสต์ฉุกเฉิน: โฟกัสไร้สิ่งรบกวน',
    titleEn: 'Timed Directive: Deep Focus Burst',
    captionTh: 'วางหน้าจอโซเชียลแล้วจดจ่อกับงานสำคัญ 10 นาที รับโบนัส +25 XP',
    captionEn: 'Step away from distractions and focus on one key task for 10 min for +25 bonus XP.',
    durationSec: 10 * 60,
    rewardXp: 25,
    statKey: 'INT',
    isRestFriendly: false,
  },
  {
    templateId: 'movement_surge',
    titleTh: 'เควสต์ฉุกเฉิน: ปลุกพลังร่างกาย',
    titleEn: 'Timed Directive: Kinetic Surge',
    captionTh: 'ลุกขยับร่างกาย เดินเร็ว หรือยืดเหยียดต่อเนื่อง 10 นาที รับโบนัส +25 XP',
    captionEn: 'Stand up and move, walk briskly, or stretch for 10 min to earn +25 bonus XP.',
    durationSec: 10 * 60,
    rewardXp: 25,
    statKey: 'STR',
    isRestFriendly: false,
  },
  {
    templateId: 'recovery_breath',
    titleTh: 'เควสต์ฉุกเฉิน (วันพัก): รีเซ็ตลมหายใจ',
    titleEn: 'Rest-Day Directive: Calm Reset',
    captionTh: 'หายใจเข้า-ออกช้า ๆ และคลายไหล่ 5 นาทีเพื่อฟื้นพลัง รับโบนัส +20 XP',
    captionEn: 'Take 5 minutes for slow breathing and gentle shoulder release for +20 bonus XP.',
    durationSec: 5 * 60,
    rewardXp: 20,
    statKey: 'WIL',
    isRestFriendly: true,
  },
] as const;

export function createEmergencyQuest(
  isRestDay: boolean,
  nowMs: number = Date.now(),
  seedIndex?: number
): EmergencyQuestState {
  const pool = isRestDay
    ? EMERGENCY_QUEST_TEMPLATES.filter((q) => q.isRestFriendly)
    : EMERGENCY_QUEST_TEMPLATES;
  const idx =
    seedIndex !== undefined
      ? Math.abs(seedIndex) % pool.length
      : Math.floor(nowMs / 1000) % pool.length;
  const tpl = pool[idx] ?? EMERGENCY_QUEST_TEMPLATES[0];

  return {
    id: `emg_${tpl.templateId}_${nowMs}`,
    templateId: tpl.templateId,
    titleTh: tpl.titleTh,
    titleEn: tpl.titleEn,
    captionTh: tpl.captionTh,
    captionEn: tpl.captionEn,
    durationSec: tpl.durationSec,
    rewardXp: tpl.rewardXp,
    statKey: tpl.statKey,
    startedAtMs: nowMs,
    expiresAtMs: nowMs + tpl.durationSec * 1000,
    isRestFriendly: tpl.isRestFriendly,
  };
}

export function getEmergencyRemainingSec(
  quest: EmergencyQuestState | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!quest) return 0;
  return Math.max(0, Math.ceil((quest.expiresAtMs - nowMs) / 1000));
}

export function isEmergencyExpired(
  quest: EmergencyQuestState | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!quest) return false;
  return nowMs >= quest.expiresAtMs;
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function shouldTriggerDeadlineWarning(params: {
  systemModeEnabled: boolean;
  isRestDay: boolean;
  unfinishedDailyCount: number;
  hourOfDay: number;
  alreadyWarnedToday: boolean;
}): boolean {
  if (!params.systemModeEnabled) return false;
  if (params.isRestDay) return false;
  if (params.alreadyWarnedToday) return false;
  if (params.unfinishedDailyCount <= 0) return false;
  return params.hourOfDay >= 20;
}

export interface EnqueueSystemEventsOptions {
  nowMs?: number;
  /** Keep current queue[0] stable when already being viewed unless preempted. */
  preserveHead?: boolean;
}

function getEffectivePriorityWeight(event: SystemOverlayEvent): number {
  return SYSTEM_EVENT_PRIORITY_WEIGHT[event.priority ?? 'normal'] ?? 50;
}

/**
 * Priority-aware, deduplicating, expiration-pruning queue merger.
 * - Equal priorities (including events without explicit `priority`) remain strictly FIFO.
 * - Deduplicates by both `event.id` and `event.dedupeKey`.
 * - Drops any event whose `expiresAtMs` is already in the past.
 */
export function enqueueSystemEvents(
  queue: readonly SystemOverlayEvent[],
  incoming: readonly SystemOverlayEvent[],
  options?: EnqueueSystemEventsOptions
): SystemOverlayEvent[] {
  const nowMs = options?.nowMs ?? Date.now();
  const { active: baseQueue } = pruneExpiredSystemEvents(queue, nowMs);
  if (incoming.length === 0) return baseQueue;

  const seenIds = new Set(baseQueue.map((e) => e.id));
  const seenDedupeKeys = new Set(
    baseQueue.map((e) => e.dedupeKey).filter((k): k is string => Boolean(k))
  );

  const accepted: SystemOverlayEvent[] = [];
  for (const item of incoming) {
    if (isSystemEventExpired(item, nowMs)) continue;
    if (seenIds.has(item.id)) continue;
    if (item.dedupeKey && seenDedupeKeys.has(item.dedupeKey)) continue;
    seenIds.add(item.id);
    if (item.dedupeKey) seenDedupeKeys.add(item.dedupeKey);
    accepted.push(item);
  }

  if (accepted.length === 0) return baseQueue;

  const sortStableByPriority = (items: readonly SystemOverlayEvent[]) =>
    items
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const diff = getEffectivePriorityWeight(b.item) - getEffectivePriorityWeight(a.item);
        return diff !== 0 ? diff : a.idx - b.idx;
      })
      .map((entry) => entry.item);

  if (options?.preserveHead && baseQueue.length > 0) {
    const [head, ...rest] = baseQueue;
    return [head, ...sortStableByPriority([...rest, ...accepted])];
  }

  return sortStableByPriority([...baseQueue, ...accepted]);
}

export interface IngestSystemEventsResult {
  queue: SystemOverlayEvent[];
  history: SystemEventHistoryEntry[];
  accepted: SystemOverlayEvent[];
  suppressed: SystemEventHistoryEntry[];
  expired: SystemEventHistoryEntry[];
}

/**
 * Full System Event Management pipeline:
 * 1. Prunes expired queued events into history (`expired`).
 * 2. Deduplicates incoming events against active queue AND recent history (`id` or `dedupeKey` + `dedupeWindowMs`).
 * 3. Evaluates per-kind display preferences and Quiet Hours (logging suppressed events to history).
 * 4. Applies user sound mapping and enqueues accepted events in priority order.
 */
export function ingestSystemEvents(params: {
  queue: readonly SystemOverlayEvent[];
  history: readonly SystemEventHistoryEntry[];
  incoming: readonly SystemOverlayEvent[];
  prefs?: Partial<SystemModePreferences> | null;
  nowMs?: number;
  preserveHead?: boolean;
}): IngestSystemEventsResult {
  const nowMs = params.nowMs ?? Date.now();
  const prefs = resolveSystemModePreferences(params.prefs);

  const prunedExisting = pruneExpiredSystemEvents(params.queue, nowMs);
  const expiredEntries: SystemEventHistoryEntry[] = prunedExisting.expired.map((e) =>
    toSystemEventHistoryEntry(e, 'expired', nowMs)
  );

  const seenQueueIds = new Set(prunedExisting.active.map((e) => e.id));
  const seenQueueKeys = new Set(
    prunedExisting.active.map((e) => e.dedupeKey).filter((k): k is string => Boolean(k))
  );
  const historyIds = new Set(params.history.map((h) => h.id));

  const isDuplicateInHistory = (item: SystemOverlayEvent): boolean => {
    if (historyIds.has(item.id)) return true;
    if (!item.dedupeKey) return false;
    const windowMs = item.dedupeWindowMs;
    for (const h of params.history) {
      if (h.dedupeKey !== item.dedupeKey) continue;
      if (typeof windowMs === 'number' && windowMs > 0) {
        const refTs = h.resolvedAtMs ?? h.createdAtMs;
        if (nowMs - refTs >= 0 && nowMs - refTs < windowMs) {
          return true;
        }
      } else {
        // Without an explicit finite cooldown window, identical dedupeKey in history prevents re-firing
        // (e.g. date-scoped keys like `quest:daily_new:2026-12-20` across restarts).
        return true;
      }
    }
    return false;
  };

  const accepted: SystemOverlayEvent[] = [];
  const suppressed: SystemEventHistoryEntry[] = [];
  const quietActive = isWithinQuietHours(prefs.quietHours, nowMs);

  for (const rawItem of params.incoming) {
    const normalized: SystemOverlayEvent = {
      ...rawItem,
      priority: rawItem.priority ?? getDefaultPriorityForKind(rawItem.kind),
      createdAtMs: rawItem.createdAtMs ?? nowMs,
      expiresAtMs:
        rawItem.expiresAtMs !== undefined
          ? rawItem.expiresAtMs
          : nowMs + (DEFAULT_SYSTEM_EVENT_TTL_MS[rawItem.kind] ?? 60 * 60_000),
      soundType: resolveSystemEventSound(rawItem, prefs),
    };

    if (isSystemEventExpired(normalized, nowMs)) {
      expiredEntries.push(toSystemEventHistoryEntry(normalized, 'expired', nowMs));
      continue;
    }

    if (seenQueueIds.has(normalized.id)) continue;
    if (normalized.dedupeKey && seenQueueKeys.has(normalized.dedupeKey)) continue;
    if (isDuplicateInHistory(normalized)) continue;

    // Display preference check
    if (prefs.enabledKinds[normalized.kind] === false) {
      suppressed.push(toSystemEventHistoryEntry(normalized, 'suppressed_preference', nowMs));
      historyIds.add(normalized.id);
      continue;
    }

    // Quiet Hours check (critical events may bypass when allowCritical is enabled)
    if (quietActive && !(prefs.quietHours.allowCritical && normalized.priority === 'critical')) {
      suppressed.push(toSystemEventHistoryEntry(normalized, 'suppressed_quiet_hours', nowMs));
      historyIds.add(normalized.id);
      continue;
    }

    seenQueueIds.add(normalized.id);
    if (normalized.dedupeKey) seenQueueKeys.add(normalized.dedupeKey);
    accepted.push(normalized);
  }

  const nextQueue = enqueueSystemEvents(prunedExisting.active, accepted, {
    nowMs,
    preserveHead: params.preserveHead,
  });

  const nextHistory = appendSystemEventHistory(params.history, [...suppressed, ...expiredEntries]);

  return {
    queue: nextQueue,
    history: nextHistory,
    accepted,
    suppressed,
    expired: expiredEntries,
  };
}

export function resolveHeadSystemEvent(
  queue: readonly SystemOverlayEvent[],
  history: readonly SystemEventHistoryEntry[],
  resolution: 'confirmed' | 'dismissed' | 'skipped',
  nowMs: number = Date.now()
): {
  queue: SystemOverlayEvent[];
  history: SystemEventHistoryEntry[];
  resolved: SystemOverlayEvent | null;
} {
  if (queue.length === 0) {
    return { queue: [], history: [...history], resolved: null };
  }
  const [head, ...rest] = queue;
  const entry = toSystemEventHistoryEntry(head, resolution, nowMs);
  const pruned = pruneExpiredSystemEvents(rest, nowMs);
  const expiredEntries = pruned.expired.map((e) => toSystemEventHistoryEntry(e, 'expired', nowMs));
  return {
    queue: pruned.active,
    history: appendSystemEventHistory(history, [entry, ...expiredEntries]),
    resolved: head,
  };
}

export function skipAllSystemEventsWithHistory(
  queue: readonly SystemOverlayEvent[],
  history: readonly SystemEventHistoryEntry[],
  nowMs: number = Date.now()
): {
  queue: SystemOverlayEvent[];
  history: SystemEventHistoryEntry[];
} {
  if (queue.length === 0) {
    return { queue: [], history: [...history] };
  }
  const entries = queue.map((e) =>
    toSystemEventHistoryEntry(e, isSystemEventExpired(e, nowMs) ? 'expired' : 'skipped', nowMs)
  );
  return {
    queue: [],
    history: appendSystemEventHistory(history, entries),
  };
}

export function dismissFirstSystemEvent(
  queue: readonly SystemOverlayEvent[]
): SystemOverlayEvent[] {
  return queue.slice(1);
}

export function clearAllSystemEvents(): SystemOverlayEvent[] {
  return [];
}

/**
 * Transitions System Mode ON/OFF while preserving the user's previous theme & custom accent:
 * - Turning ON: snapshots current `theme` and `customAccentColor` into `preSystemTheme` /
 *   `preSystemAccentColor` (only if not already enabled), then activates full System Mode dark theme.
 * - Turning OFF: restores `preSystemTheme` and `preSystemAccentColor`, then clears the snapshot.
 */
export function applySystemModeThemeTransition(
  profile: UserProfile,
  nextEnabled: boolean
): Pick<
  UserProfile,
  'systemModeEnabled' | 'theme' | 'customAccentColor' | 'preSystemTheme' | 'preSystemAccentColor'
> {
  const prevEnabled = Boolean(profile.systemModeEnabled);

  if (nextEnabled) {
    const savedTheme: ThemeMode = prevEnabled
      ? profile.preSystemTheme ?? profile.theme
      : profile.theme;
    const savedAccent: string | null = prevEnabled
      ? profile.preSystemAccentColor !== undefined
        ? profile.preSystemAccentColor
        : profile.customAccentColor ?? null
      : profile.customAccentColor ?? null;

    return {
      systemModeEnabled: true,
      theme: 'dark',
      customAccentColor: profile.customAccentColor ?? null,
      preSystemTheme: savedTheme,
      preSystemAccentColor: savedAccent,
    };
  }

  const restoredTheme: ThemeMode = profile.preSystemTheme ?? profile.theme;
  const restoredAccent: string | null =
    profile.preSystemAccentColor !== undefined
      ? profile.preSystemAccentColor
      : profile.customAccentColor ?? null;

  return {
    systemModeEnabled: false,
    theme: restoredTheme,
    customAccentColor: restoredAccent,
    preSystemTheme: null,
    preSystemAccentColor: null,
  };
}

export interface DerivedSystemVitalsInput {
  level: number;
  playerStats: PlayerStats;
  waterMl: number;
  waterGoalMl: number;
  completedQuestsCount: number;
  totalQuestsCount: number;
  workoutMinToday: number;
  focusMinToday: number;
  dailyRepeatableXp: number;
  isRestDay: boolean;
  penaltyShields: number;
  hasMoodOrJournalToday: boolean;
}

export interface DerivedSystemVitals {
  hp: number;
  maxHp: number;
  hpPct: number;
  mp: number;
  maxMp: number;
  mpPct: number;
  fatigue: number; // 0..100
  isBetaDerived: true;
}

/**
 * Beta derived vitals for the System Mode STATUS window.
 * Computed deterministically from real logged app metrics (no fake/random numbers):
 *
 * - maxHp = 100 + level * 15 + VIT * 4
 *   hpRatio = clamp(0.15..1.0, hydrationRatio * 0.55 + questOrRestCredit * 0.35 + shieldCredit * 0.10)
 * - maxMp = 50 + level * 10 + INT * 4 + WIL * 2
 *   mpRatio = clamp(0.15..1.0, focusRatio * 0.45 + reflectionCredit * 0.30 + questRatio * 0.25)
 * - fatigue (0..100) = clamp(0..100, workoutMin * 0.8 + focusMin * 0.35 + overSoftCapXp * 0.15 - restCredit - hydrationCredit)
 */
export function computeDerivedSystemVitals(
  input: DerivedSystemVitalsInput
): DerivedSystemVitals {
  const safeLevel = Math.max(1, Math.floor(input.level || 1));
  const vit = Math.max(0, Math.floor(input.playerStats.VIT || 0));
  const intStat = Math.max(0, Math.floor(input.playerStats.INT || 0));
  const wil = Math.max(0, Math.floor(input.playerStats.WIL || 0));

  const waterGoal = Math.max(1, input.waterGoalMl || 2000);
  const hydrationRatio = Math.min(1, Math.max(0, (input.waterMl || 0) / waterGoal));
  const questRatio =
    input.totalQuestsCount > 0
      ? Math.min(1, Math.max(0, input.completedQuestsCount / input.totalQuestsCount))
      : 0;
  const focusRatio = Math.min(1, Math.max(0, (input.focusMinToday || 0) / 50));

  const maxHp = 100 + safeLevel * 15 + vit * 4;
  const hpBodyCredit = input.isRestDay ? 0.35 : questRatio * 0.35;
  const shieldCredit = input.penaltyShields > 0 ? 0.1 : 0;
  const hpRatio = Math.min(1, Math.max(0.15, hydrationRatio * 0.55 + hpBodyCredit + shieldCredit));
  const hp = Math.round(maxHp * hpRatio);
  const hpPct = Math.round((hp / Math.max(1, maxHp)) * 100);

  const maxMp = 50 + safeLevel * 10 + intStat * 4 + wil * 2;
  const reflectionCredit = input.hasMoodOrJournalToday ? 0.3 : 0.12;
  const mpRatio = Math.min(
    1,
    Math.max(0.15, focusRatio * 0.45 + reflectionCredit + questRatio * 0.25)
  );
  const mp = Math.round(maxMp * mpRatio);
  const mpPct = Math.round((mp / Math.max(1, maxMp)) * 100);

  const workoutLoad = Math.max(0, input.workoutMinToday || 0) * 0.8;
  const focusLoad = Math.max(0, input.focusMinToday || 0) * 0.35;
  const xpOverload = Math.max(0, (input.dailyRepeatableXp || 0) - 200) * 0.15;
  const restRelief = input.isRestDay ? 35 : 0;
  const hydrationRelief = hydrationRatio * 12;
  const fatigue = Math.min(
    100,
    Math.max(0, Math.round(workoutLoad + focusLoad + xpOverload - restRelief - hydrationRelief))
  );

  return {
    hp,
    maxHp,
    hpPct,
    mp,
    maxMp,
    mpPct,
    fatigue,
    isBetaDerived: true,
  };
}
