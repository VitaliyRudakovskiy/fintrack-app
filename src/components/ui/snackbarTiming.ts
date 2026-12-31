import { AccessibilityInfo } from 'react-native';

const SHOW_MS = 6000;
const SPOKEN_SHOW_MS = 15000;

/** Сколько показывать сообщение: с программой озвучивания дольше. */
export async function showTime(): Promise<number> {
  try {
    if (!(await AccessibilityInfo.isScreenReaderEnabled())) return SHOW_MS;
    return Math.max(SPOKEN_SHOW_MS, await AccessibilityInfo.getRecommendedTimeoutMillis(SHOW_MS));
  } catch {
    return SHOW_MS;
  }
}

/** Отсчёт останавливают только курсор и фокус в вебе. */
export function useHold(): { held: boolean; holdProps: object } {
  return { held: false, holdProps: {} };
}
