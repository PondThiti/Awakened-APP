import { EmergencyQuestState, PlayerStatKey, SystemOverlayEvent } from './types';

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

export function enqueueSystemEvents(
  queue: readonly SystemOverlayEvent[],
  incoming: readonly SystemOverlayEvent[]
): SystemOverlayEvent[] {
  if (incoming.length === 0) return [...queue];
  const seen = new Set(queue.map((e) => e.id));
  const next = [...queue];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      next.push(item);
    }
  }
  return next;
}

export function dismissFirstSystemEvent(
  queue: readonly SystemOverlayEvent[]
): SystemOverlayEvent[] {
  return queue.slice(1);
}

export function clearAllSystemEvents(): SystemOverlayEvent[] {
  return [];
}
