import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import questsJson from '../assets/config/quests.json';
import {
  applyManualDailyQuestCompletion,
  applyPersonalQuestCompletion,
  canManuallyCompleteQuest,
  getQuestLogDestination,
  isManualQuest,
} from '../src/core/engine/questEngine';
import { QuestInstance, QuestTemplate } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');
const allTemplates = questsJson.quests as QuestTemplate[];

function makeInstance(tpl: QuestTemplate, id: number, dayKey: string): QuestInstance {
  return {
    id,
    templateId: tpl.id,
    template: tpl,
    periodKey: dayKey,
    progress: 0,
    target: typeof tpl.condition.target === 'number' ? tpl.condition.target : 2000,
    status: 'available',
    completedAt: null,
  };
}

describe('Item 2: Log-backed quests cannot be ticked manually', () => {
  it('1. isManualQuest is true ONLY for metric === "manual" and false for every tracked micro quest', () => {
    const trackedMicro = allTemplates.filter((q) => q.micro && q.condition.metric !== 'manual');
    expect(trackedMicro.length).toBeGreaterThanOrEqual(8);

    for (const tpl of trackedMicro) {
      expect(isManualQuest(tpl), `Tracked micro quest ${tpl.id} must NOT be manual`).toBe(false);
    }

    const trueManual = allTemplates.filter((q) => q.condition.metric === 'manual');
    expect(trueManual.length).toBeGreaterThan(0);
    for (const tpl of trueManual) {
      expect(isManualQuest(tpl), `Manual quest ${tpl.id} must remain manual`).toBe(true);
    }
  });

  it('2. applyManualDailyQuestCompletion strictly rejects tracked quests (including micro tracked quests) and allows manual quests', () => {
    const dayKey = '2026-12-23';

    const waterMicro = allTemplates.find((q) => q.id === 'daily_water_3_logs')!;
    const mealMicro = allTemplates.find((q) => q.id === 'daily_meal_2_logs')!;
    const workoutMicro = allTemplates.find((q) => q.id === 'body_pushup_micro')!;
    const manualQuest = allTemplates.find((q) => q.condition.metric === 'manual')!;
    const alreadyDoneTracked: QuestInstance = {
      ...makeInstance(mealMicro, 99, dayKey),
      progress: 2,
      target: 2,
      status: 'completed',
      completedAt: 1700000000000,
    };

    const draft = {
      dailyQuestsByDay: {
        [dayKey]: [
          makeInstance(waterMicro, 1, dayKey),
          makeInstance(mealMicro, 2, dayKey),
          makeInstance(workoutMicro, 3, dayKey),
          makeInstance(manualQuest, 4, dayKey),
          alreadyDoneTracked,
        ],
      },
      manualDailyQuestDoneByDay: {} as Record<string, string[]>,
    };

    // Tracked micro quests must be rejected without mutating state or awarding XP
    for (const trackedId of [1, 2, 3]) {
      const res = applyManualDailyQuestCompletion(draft, dayKey, trackedId);
      expect(res.allowed).toBe(false);
      expect(res.directXpGained).toBe(0);
      expect(res.nextState).toBe(draft);
    }

    // Already completed tracked quest stays completed and untouched
    const doneRes = applyManualDailyQuestCompletion(draft, dayKey, 99);
    expect(doneRes.allowed).toBe(false);
    expect(doneRes.nextState.dailyQuestsByDay[dayKey].find((q) => q.id === 99)?.status).toBe(
      'completed'
    );

    // Genuinely manual quest succeeds
    expect(canManuallyCompleteQuest(draft.dailyQuestsByDay[dayKey][3])).toBe(true);
    const manualRes = applyManualDailyQuestCompletion(draft, dayKey, 4);
    expect(manualRes.allowed).toBe(true);
    expect(manualRes.nextState.manualDailyQuestDoneByDay[dayKey]).toContain(manualQuest.id);
  });

  it('3. applyPersonalQuestCompletion allows manual personal quests and rejects any non-manual personal quest', () => {
    const dayKey = '2026-12-23';

    const trackedPersonal: QuestTemplate = {
      id: 'personal_tracked_water',
      type: 'personal',
      category: 'health',
      title_th: 'ดื่มน้ำ 3 แก้ว',
      title_en: 'Drink 3 glasses',
      condition: { metric: 'water_count', op: '>=', target: 3 },
      reward_xp: 25,
      isCustom: true,
      isActive: true,
    };
    const manualPersonal: QuestTemplate = {
      id: 'personal_manual_read',
      type: 'personal',
      category: 'mind',
      title_th: 'อ่านหนังสือ 10 หน้า',
      title_en: 'Read 10 pages',
      condition: { metric: 'manual', op: '>=', target: 1 },
      reward_xp: 25,
      isCustom: true,
      isActive: true,
    };

    const draft = {
      personalQuestTemplates: [trackedPersonal, manualPersonal],
      personalQuestDoneByDay: {} as Record<string, string[]>,
      xpEvents: [],
    };

    const blocked = applyPersonalQuestCompletion(draft, dayKey, trackedPersonal.id);
    expect(blocked.allowed).toBe(false);
    expect(blocked.directXpGained).toBe(0);
    expect(blocked.nextState).toBe(draft);

    const allowed = applyPersonalQuestCompletion(draft, dayKey, manualPersonal.id);
    expect(allowed.allowed).toBe(true);
    expect(allowed.directXpGained).toBe(25);
    expect(allowed.nextState.personalQuestDoneByDay[dayKey]).toContain(manualPersonal.id);
  });

  it('4. getQuestLogDestination routes every tracked metric to the correct logging tab & subTab', () => {
    expect(getQuestLogDestination('water_ml')).toEqual({ tab: 'track', subTab: 'water' });
    expect(getQuestLogDestination('water_count')).toEqual({ tab: 'track', subTab: 'water' });
    expect(getQuestLogDestination('meal_count')).toEqual({ tab: 'track', subTab: 'food' });
    expect(getQuestLogDestination('workout_count')).toEqual({ tab: 'train', subTab: 'reps' });
    expect(getQuestLogDestination('workout_min')).toEqual({ tab: 'train', subTab: 'timer' });
    expect(getQuestLogDestination('rest_or_stretch')).toEqual({ tab: 'train', subTab: 'timer' });
    expect(getQuestLogDestination('pomodoro_count')).toEqual({ tab: 'train', subTab: 'pomodoro' });
    expect(getQuestLogDestination('journal_count')).toEqual({ tab: 'journey', subTab: 'journal' });
    expect(getQuestLogDestination('mood_count')).toEqual({ tab: 'journey', subTab: 'mood' });
  });

  it('5. HomeScreen and Android Quests Widget enforce manual-only completion without micro bypass', () => {
    const homeSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/home/HomeScreen.tsx'),
      'utf8'
    );
    expect(homeSrc).toContain('isManualQuest');
    expect(homeSrc).toContain('getQuestLogDestination');
    expect(homeSrc).not.toContain('|| q.template.micro');

    const repoSrc = fs.readFileSync(path.join(rootDir, 'src/data/repository.tsx'), 'utf8');
    expect(repoSrc).toContain('applyManualDailyQuestCompletion(draft, todayKey, questInstanceId)');
    expect(repoSrc).toContain('applyPersonalQuestCompletion(draft, todayKey, templateId');

    const widgetKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedQuestsWidgetProvider.kt'),
      'utf8'
    );
    expect(widgetKt).toContain('q.optBoolean("isManual", false)');
    expect(widgetKt).toContain('q.optString("logRoute"');
  });
});
