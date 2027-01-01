import { act } from 'react';

import { NoResponseError } from '@/api/client';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import type { FormInput, Source } from '@/components/operation/operationDraft';
import { useOperationMoney } from '@/components/operation/useOperationMoney';
import { renderScreen, wait } from '@/test-utils/screen';

let mockKeys = 0;
const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => `bbbbbbbb-0000-4000-8000-00000000000${++mockKeys}`,
}));
jest.mock('@/lib/storage', () => ({
  getItem: async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null }),
  setItem: async (key: string, value: string) => Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const sendMoney = jest.mocked(sendMoneyOperation);
const body = { amount_cents: 500, category_id: 2, date: '2026-12-30' };
const INPUTS: Record<Source, FormInput> = {
  personal: { kind: 'transaction', body: { ...body, type: 'expense' } },
  savings: { kind: 'savingsSpend', body },
};

let form: ReturnType<typeof useOperationMoney>;
const see = (next: typeof form) => {
  form = next;
};
function Probe({ source }: { source: Source }) {
  see(useOperationMoney(source, 1));
  return null;
}

beforeEach(() => {
  jest.useFakeTimers();
  resetMoneyState();
  mockStored.clear();
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.useRealTimers();
});

test.each([
  ['personal', 'savings'],
  ['savings', 'personal'],
] as const)(
  'не завершена операция «%s»: форма с источником «%s» заперта и вторую не отправляет',
  async (sent, other) => {
    const { rerender } = await renderScreen(<Probe source={sent} />);
    sendMoney.mockRejectedValueOnce(new NoResponseError('network', null));
    await act(async () => void (await form.send(INPUTS[sent])));
    await rerender(<Probe source={other} />);
    await wait(0);
    expect(form).toMatchObject({ locked: true, showsNext: false });
    expect(form.operation).toMatchObject(INPUTS[sent]);

    await act(async () => void (await form.send(INPUTS[other])));
    expect(sendMoney).toHaveBeenCalledTimes(1);
    expect(mockStored.size).toBe(1);
  },
);
