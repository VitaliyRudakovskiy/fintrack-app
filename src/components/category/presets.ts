import {
  createCategory,
  type Category,
  type CategoryInput,
  type TransactionType,
} from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { withWord } from '@/lib/money';
import { palettes, type ColorName } from '@/theme/colors';

import { isConflict } from './saveCategory';

/** Сервер хранит светлый цвет, в тёмной теме его заменяет categoryColor. */
export type Preset = CategoryInput & { icon: string; color: string };

const preset =
  (type: TransactionType) =>
  (name: string, icon: string, color: ColorName): Preset => ({
    name,
    type,
    icon,
    color: palettes.light[color],
  });
const expense = preset('expense');
const income = preset('income');

/** В этом порядке и создаются: им же сервер расставит их в списках. */
export const PRESETS: readonly Preset[] = [
  expense('Продукты', 'shopping-cart', 'cat-food'),
  expense('Кафе', 'coffee', 'cat-cafe'),
  expense('Транспорт', 'taxi', 'cat-move'),
  expense('Жильё', 'house-line', 'cat-home'),
  expense('Здоровье', 'first-aid-kit', 'cat-health'),
  expense('Подарки', 'gift', 'cat-gift'),
  expense('Досуг', 'film-slate', 'cat-fun'),
  expense('Другое', 'dots-three-outline', 'cat-other'),
  income('Зарплата', 'briefcase', 'income'),
  income('Подработка', 'laptop', 'income'),
  income('Возврат', 'arrow-u-up-left', 'income'),
];
const UNPICKED = ['Другое', 'Возврат'];

/** Одинаковый у категорий, которые сервер считает одной. */
export const presetKey = ({ type, name }: Pick<Category, 'type' | 'name'>) =>
  `${type}:${name.trim().toLocaleLowerCase('ru')}`;

export const PICKED_AT_START: readonly string[] = PRESETS.filter(
  ({ name }) => !UNPICKED.includes(name),
).map(presetKey);

export const createLabel = (count: number) =>
  `Создать ${withWord(count, ['категорию', 'категории', 'категорий'])}`;

const LEFT = [
  'Остальную одну',
  'Остальные две',
  'Остальные три',
  'Остальные четыре',
  'Остальные пять',
  'Остальные шесть',
  'Остальные семь',
  'Остальные восемь',
  'Остальные девять',
  'Остальные десять',
];
const FOR = [
  'одной',
  'двух',
  'трёх',
  'четырёх',
  'пяти',
  'шести',
  'семи',
  'восьми',
  'девяти',
  'десяти',
];

/** Что показать, если из запрошенных создались не все. */
export function failureTexts(requested: number, failed: number) {
  if (failed === requested) {
    return { title: 'Не удалось создать категории', note: null, retry: 'Повторить' };
  }
  return {
    title: `Создано ${requested - failed} из ${requested}`,
    note: `${LEFT[failed - 1]} можно создать ещё раз.`,
    retry: `Повторить для ${FOR[failed - 1]}`,
  };
}

/**
 * Создаёт по одной и возвращает несозданные; null: сеанс закончился.
 * onReady получает null, если категория уже была.
 */
export async function createPresets(
  presets: readonly Preset[],
  onReady: (preset: Preset, category: Category | null) => void,
): Promise<Preset[] | null> {
  // Запрос из прежнего сеанса ушёл бы с токеном другого профиля.
  const session = currentSession();
  const failed: Preset[] = [];
  for (const [index, item] of presets.entries()) {
    let category: Category | null = null;
    let failure: unknown = null;
    try {
      category = await createCategory(item);
    } catch (error) {
      failure = error;
    }
    if (currentSession() !== session) return null;
    if (failure instanceof ApiError && failure.status === 401) return null;

    if (!failure || isConflict(failure)) {
      onReady(item, category);
      continue;
    }
    failed.push(item);
    // Связи нет: каждая следующая ждала бы ответа до минуты.
    if (failure instanceof NoResponseError && failure.reason !== 'bad_response') {
      return [...failed, ...presets.slice(index + 1)];
    }
  }
  return failed;
}
