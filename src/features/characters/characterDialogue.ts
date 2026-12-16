import { CharacterId, LanguageCode } from '../../core/engine/types';
import { isValidCharacterId } from '../../app/theme';
import { fmt, t } from '../../l10n/translations';
import type { CharacterMood } from './characterShapes';

export type CharacterSpeechContext =
  | CharacterMood
  | 'questComplete'
  | 'levelUp'
  | 'alarmWake'
  | 'reminderMorning'
  | 'reminderNoon'
  | 'reminderEvening';

export function resolveCharacterId(raw?: string | null): CharacterId {
  return isValidCharacterId(raw) ? raw : 'inky';
}

export function getCharacterInfo(lang: LanguageCode, characterId?: CharacterId | null) {
  const id = resolveCharacterId(characterId);
  return t(lang).characters.roster[id];
}

export function getCharacterSpeech(
  lang: LanguageCode,
  characterId: CharacterId | null | undefined,
  context: CharacterSpeechContext,
  params?: Record<string, string | number>
): string {
  const info = getCharacterInfo(lang, characterId);
  const template = info.speech[context] ?? info.speech.idle;
  return params ? fmt(template, params) : template;
}
