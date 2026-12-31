import * as demos from './demos';
import type { DemoSection } from './types';

/** Новый раздел: файл *.demo.tsx и строка в demos.ts. */
export const sections: DemoSection[] = [
  demos.AppText,
  ...Object.values(demos).filter((section) => section !== demos.AppText),
];
