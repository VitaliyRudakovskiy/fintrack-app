import type { ComponentType } from 'react';

export type DemoSection = {
  /** Значение ?section= в адресе витрины. */
  id: string;
  title: string;
  Component: ComponentType;
  /** Вся область под шапкой, без полей и общей прокрутки. */
  layout?: 'full';
};
