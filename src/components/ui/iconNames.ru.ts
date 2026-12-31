import type { categoryIcons } from './icons/categories';

const NAMES: Readonly<Record<keyof typeof categoryIcons, string>> = {
  'shopping-cart': 'Корзина',
  'house-line': 'Дом',
  coffee: 'Кофе',
  taxi: 'Такси',
  'first-aid-kit': 'Аптечка',
  gift: 'Подарок',
  'film-slate': 'Кино',
  'paw-print': 'Лапа',
  baby: 'Малыш',
  't-shirt': 'Одежда',
  barbell: 'Спорт',
  'airplane-tilt': 'Самолёт',
  'book-open': 'Книга',
  'device-mobile': 'Телефон',
  wrench: 'Ремонт',
  'gas-pump': 'Заправка',
  scissors: 'Ножницы',
  'game-controller': 'Игры',
  briefcase: 'Портфель',
  laptop: 'Ноутбук',
  'arrow-u-up-left': 'Возврат',
  'dots-three-outline': 'Другое',
};

/** Название значка категории для озвучивания. */
export function iconNameRu(icon: string): string {
  return Object.hasOwn(NAMES, icon) ? NAMES[icon as keyof typeof NAMES] : 'Другой значок';
}
