import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

import { onPageReturn } from '@/lib/pageReturn';
import {
  isExpired,
  savePendingOperation,
  type MoneyInput,
  type MoneyKind,
} from '@/lib/pendingOperation';
import {
  readPendingOperation,
  removePendingOperation,
  type PendingOperation,
  type PendingRead,
} from '@/lib/pendingOperationStorage';

import { ApiError } from './client';
import { invalidateAfter } from './invalidate';
import { sendMoneyOperation } from './money';

/**
 * noResponse и expired: запись лежит в хранилище, исход операции неизвестен.
 * failed: эта операция не выполнена.
 */
export type MoneyStatus = 'idle' | 'sending' | 'noResponse' | 'failed' | 'done' | 'expired';

/** gone: записи уже нет, операцию мог завершить повтор в другой вкладке. */
export type NotSentReason =
  'noProfile' | 'busy' | 'pending' | 'storage' | 'key' | 'invalid' | 'gone';

export type MoneyState = {
  status: MoneyStatus;
  operation: PendingOperation | null;
  error: Error | null;
  data: unknown;
};

/** income: доход хранится как transaction, но человеку это другая операция. */
type PendingName = MoneyKind | 'income';

/** Запрос не отправлен. */
export class NotSentError extends Error {
  readonly reason: NotSentReason;
  /** Для pending: какую операцию надо завершить сначала. */
  readonly pendingKind?: PendingName;

  constructor(reason: NotSentReason, pendingKind?: PendingName) {
    super(`Not sent: ${reason}`);
    this.name = 'NotSentError';
    this.reason = reason;
    this.pendingKind = pendingKind;
  }
}

/** Состояние одного вида операции у одного профиля, общее для всех экземпляров хука. */
type Slot = {
  readonly kind: MoneyKind;
  readonly profileId: number | null;
  state: MoneyState;
  needsRestore: boolean;
  restoring: Promise<void> | null;
  readonly listeners: Set<() => void>;
  readonly getState: () => MoneyState;
  readonly subscribe: (listener: () => void) => () => void;
};

type Outcome = {
  state: MoneyState;
  /** Ответ вызывающему, если он отличается от общего состояния. */
  result?: MoneyState;
  refresh?: boolean;
};

const IDLE: MoneyState = { status: 'idle', operation: null, error: null, data: null };

const slots = new Map<string, Slot>();
/** Ключи завершённых операций, запись которых не удалось удалить. */
const finishedKeys = new Set<string>();
/**
 * Замок профиля ставится до первого await, поэтому второй вызов подряд запрос не отправит.
 * Записи профилей лежат отдельно, и ждать чужого ответа незачем.
 */
const locks = new Map<number | null, Slot>();
let currentProfileId: number | null = null;

function getSlot(kind: MoneyKind, profileId: number | null): Slot {
  const id = `${kind}:${profileId}`;
  const existing = slots.get(id);
  if (existing) return existing;

  const slot: Slot = {
    kind,
    profileId,
    state: IDLE,
    needsRestore: false,
    restoring: null,
    listeners: new Set(),
    getState: () => slot.state,
    subscribe: (listener) => {
      slot.listeners.add(listener);
      return () => {
        slot.listeners.delete(listener);
        // Иначе открытая заново форма на первом кадре увидит прошлый исход.
        if (slot.listeners.size === 0 && isSettled(slot.state)) slot.state = IDLE;
      };
    },
  };
  slots.set(id, slot);
  return slot;
}

function isFinal({ status }: MoneyState): boolean {
  return status === 'done' || status === 'failed';
}

function isUnfinished({ status }: MoneyState): boolean {
  return status === 'noResponse' || status === 'expired';
}

function isGone({ error }: MoneyState): boolean {
  return error instanceof NotSentError && error.reason === 'gone';
}

/** После закрытия экрана помнить нечего: записи в хранилище нет. */
function isSettled(state: MoneyState): boolean {
  return isFinal(state) || isGone(state);
}

/** Форму с прежней суммой отпирать нельзя: новая отправка ушла бы с новым ключом. */
function gone(state: MoneyState): MoneyState {
  return isGone(state) ? state : { ...state, error: new NotSentError('gone') };
}

function publish(slot: Slot, state: MoneyState): void {
  const next = slot.listeners.size === 0 && isSettled(state) ? IDLE : state;
  if (slot.state === next) return;
  slot.state = next;
  for (const listener of [...slot.listeners]) listener();
}

function sending(operation: PendingOperation | null): MoneyState {
  return { status: 'sending', operation, error: null, data: null };
}

function pendingName({ kind, body }: PendingOperation): PendingName {
  return 'type' in body && body.type === 'income' ? 'income' : kind;
}

function notSent(reason: NotSentReason, pendingKind?: PendingName): MoneyState {
  const error = new NotSentError(reason, pendingKind);
  return { status: 'failed', operation: null, error, data: null };
}

/** Незавершённая операция профиля, кроме тех, что завершились, но не удалились. */
export async function findPendingOperation(profileId: number): Promise<PendingRead> {
  const read = await readPendingOperation(profileId);
  if (read.status !== 'ok' || !finishedKeys.has(read.operation.key)) return read;
  await removePendingOperation(profileId, read.operation.key);
  return { status: 'empty' };
}

function stateFromRead(slot: Slot, read: PendingRead): MoneyState {
  if (read.status !== 'ok') return IDLE;
  const { operation } = read;
  if (operation.kind !== slot.kind || operation.profileId !== slot.profileId) return IDLE;

  const status = isExpired(operation.createdAt) ? 'expired' : 'noResponse';
  const { state } = slot;
  // Второй экземпляр хука не должен стирать причину, которую показывает первый.
  if (state.status === status && state.operation?.key === operation.key) return state;
  return { status, operation, error: null, data: null };
}

async function restore(slot: Slot, profileId: number): Promise<void> {
  const read = await findPendingOperation(profileId);
  slot.restoring = null;
  const before = slot.state;
  if (before.status === 'sending') return;
  const found = stateFromRead(slot, read);
  if (found.operation || !isUnfinished(before)) {
    publish(slot, found);
  } else if (read.status !== 'unavailable' && !isGone(before)) {
    publish(slot, gone(before));
    void refreshData(slot.kind);
  }
}

function restoreWaiting(): void {
  for (const slot of slots.values()) {
    if (!slot.needsRestore || slot.profileId === null || locks.has(slot.profileId)) continue;
    slot.needsRestore = false;
    slot.restoring ??= restore(slot, slot.profileId);
  }
}

/** Чтение удаляет повреждённую запись: опоздав, оно стёрло бы уже новую. */
async function restoresSettled(profileId: number): Promise<void> {
  const own = [...slots.values()].filter((slot) => slot.profileId === profileId);
  await Promise.all(own.map((slot) => slot.restoring));
}

function onShown(slot: Slot): void {
  if (slot.profileId !== null) currentProfileId = slot.profileId;
  if (locks.get(slot.profileId) === slot) return;
  if (slot.profileId === null || isFinal(slot.state)) publish(slot, IDLE);
  if (slot.profileId === null) return;
  slot.needsRestore = true;
  restoreWaiting();
}

async function refreshData(kind: MoneyKind): Promise<void> {
  try {
    await invalidateAfter(kind);
  } catch {
    // Деньги уже записаны: сбой обновления данных на исход операции не влияет.
  }
}

async function exclusive(slot: Slot, work: () => Promise<Outcome>): Promise<MoneyState> {
  locks.set(slot.profileId, slot);
  let outcome: Outcome;
  try {
    outcome = await work();
  } finally {
    if (locks.get(slot.profileId) === slot) locks.delete(slot.profileId);
    restoreWaiting();
  }
  // Замок уже снят: экран может отправить новую операцию сразу, как увидит done.
  publish(slot, outcome.state);
  if (outcome.refresh) void refreshData(slot.kind);
  return outcome.result ?? outcome.state;
}

function whileLocked(slot: Slot): MoneyState {
  return locks.get(slot.profileId) === slot && slot.state.status === 'sending'
    ? slot.state
    : notSent('busy');
}

async function finish({ profileId, key }: PendingOperation): Promise<void> {
  if (await removePendingOperation(profileId, key)) return;
  if (await removePendingOperation(profileId, key)) return;
  finishedKeys.add(key);
}

/** Так отвечает и прокси хостинга, хотя запрос мог дойти до сервера и выполниться. */
const UNCERTAIN_STATUSES = [408, 429];

function isRefusal(error: unknown): error is ApiError {
  if (!(error instanceof ApiError) || error.status === 401) return false;
  // Сервер отвечает так, только если операция с этим ключом уже записана: это не отказ.
  if (error.code === 'idempotency_conflict') return false;
  if (UNCERTAIN_STATUSES.includes(error.status)) return false;
  return error.status >= 400 && error.status < 500;
}

async function send(
  slot: Slot,
  operation: PendingOperation,
  isCurrentProfile: () => boolean,
): Promise<Outcome> {
  const noResponse = (error: Error): MoneyState => ({
    status: 'noResponse',
    operation,
    error,
    data: null,
  });
  // Запрос ушёл бы с токеном нового профиля.
  if (!isCurrentProfile()) return { state: noResponse(new NotSentError('noProfile')) };

  publish(slot, sending(operation));
  let data: unknown;
  try {
    data = await sendMoneyOperation(operation);
  } catch (reason) {
    const error = reason instanceof Error ? reason : new Error('Unknown error');
    if (!isRefusal(error)) {
      const unauthorized = error instanceof ApiError && error.status === 401;
      return { state: noResponse(error), refresh: !unauthorized };
    }
    await finish(operation);
    return {
      state: { status: 'failed', operation, error, data: null },
      refresh: error.status === 404 || error.status === 409,
    };
  }
  await finish(operation);
  return { state: { status: 'done', operation, error: null, data }, refresh: true };
}

/** Форма, которая пишет операции двух видов, должна увидеть и запись соседнего вида. */
function reveal(read: PendingRead & { status: 'ok' }): void {
  const { kind, profileId } = read.operation;
  const slot = slots.get(`${kind}:${profileId}`);
  if (slot?.listeners.size) publish(slot, stateFromRead(slot, read));
}

async function submitTo<K extends MoneyKind>(
  slot: Slot,
  kind: K,
  input: MoneyInput<K>,
  isCurrentProfile: () => boolean,
): Promise<MoneyState> {
  const { profileId } = slot;
  if (profileId === null) {
    const state = notSent('noProfile');
    publish(slot, state);
    return state;
  }
  if (locks.has(profileId)) return whileLocked(slot);

  return exclusive(slot, async () => {
    if (isUnfinished(slot.state)) {
      await restoresSettled(profileId);
      if (isUnfinished(slot.state)) return { state: slot.state, result: notSent('pending', kind) };
    }
    const before = slot.state;
    publish(slot, sending(null));
    await restoresSettled(profileId);

    const read = await findPendingOperation(profileId);
    if (read.status === 'unavailable') return { state: notSent('storage') };
    if (read.status === 'ok') {
      const own = read.operation.kind === kind;
      const state = own ? stateFromRead(slot, read) : before;
      if (!own) reveal(read);
      return { state, result: notSent('pending', pendingName(read.operation)) };
    }
    if (!isCurrentProfile()) return { state: notSent('noProfile') };

    const saved = await savePendingOperation(kind, profileId, input);
    if (!saved.ok) return { state: notSent(saved.reason) };
    return send(slot, saved.operation, isCurrentProfile);
  });
}

async function retryIn(slot: Slot, isCurrentProfile: () => boolean): Promise<MoneyState> {
  const { profileId } = slot;
  if (profileId === null) return slot.state;
  if (locks.has(profileId)) return whileLocked(slot);

  return exclusive(slot, async () => {
    if (slot.state.status !== 'noResponse') await restoresSettled(profileId);
    const before = slot.state;
    if (!isUnfinished(before)) return { state: before };
    if (before.status === 'noResponse') publish(slot, sending(before.operation));
    await restoresSettled(profileId);

    const read = await findPendingOperation(profileId);
    if (read.status === 'unavailable') {
      return { state: { ...before, error: new NotSentError('storage') } };
    }
    const found = stateFromRead(slot, read);
    if (!found.operation) return { state: gone(before), refresh: true };
    // Человек повторял другую операцию: эту он должен сначала увидеть.
    if (found.operation.key !== before.operation?.key) return { state: found };
    // Из expired не отправляем, даже если часы перевели и запись снова кажется свежей.
    if (before.status === 'expired' || found.status !== 'noResponse') {
      return { state: found };
    }
    return send(slot, found.operation, isCurrentProfile);
  });
}

async function discardIn(slot: Slot): Promise<boolean> {
  const { profileId } = slot;
  if (profileId === null || locks.has(profileId)) return false;

  let discarded = false;
  await exclusive(slot, async () => {
    await restoresSettled(profileId);
    const before = slot.state;
    if (!isUnfinished(before)) return { state: before };

    const read = await findPendingOperation(profileId);
    if (read.status === 'unavailable') return { state: before };
    if (read.status === 'ok' && read.operation.key === before.operation?.key) {
      discarded = await removePendingOperation(profileId, read.operation.key);
      return { state: discarded ? IDLE : before };
    }
    const state = stateFromRead(slot, read);
    discarded = state === IDLE;
    return { state };
  });
  return discarded;
}

/**
 * Отправка денежной операции не больше одного раза. Промисы submit, retry и discard
 * не отклоняются. Размонтирование запрос не прерывает.
 */
export function useMoneyMutation<K extends MoneyKind>(
  kind: K,
  profileId: number | null,
): MoneyState & {
  submit: (input: MoneyInput<K>) => Promise<MoneyState>;
  retry: () => Promise<MoneyState>;
  discard: () => Promise<boolean>;
} {
  const slot = getSlot(kind, profileId);
  const state = useSyncExternalStore(slot.subscribe, slot.getState, slot.getState);
  const latestProfileId = useRef(profileId);

  useEffect(() => {
    latestProfileId.current = profileId;
    onShown(slot);
    // Операцию могла записать или завершить другая страница приложения.
    return onPageReturn(() => {
      if (!isFinal(slot.state)) onShown(slot);
    });
  }, [slot, profileId]);

  // Второе условие: экран уже закрыт, а новый открыт от имени другого профиля.
  const isCurrentProfile = useCallback(
    () => latestProfileId.current === profileId && currentProfileId === profileId,
    [profileId],
  );

  const submit = useCallback(
    (input: MoneyInput<K>) => submitTo(slot, kind, input, isCurrentProfile),
    [slot, kind, isCurrentProfile],
  );
  const retry = useCallback(() => retryIn(slot, isCurrentProfile), [slot, isCurrentProfile]);
  const discard = useCallback(() => discardIn(slot), [slot]);

  return { ...state, submit, retry, discard };
}

/**
 * Забывает операцию профиля, который выходит; чужие остаются. false — запись не удалена.
 * Ответ на отправку, которая ещё идёт, придёт уже без записи.
 */
export async function forgetPendingOperation(profileId: number): Promise<boolean> {
  await restoresSettled(profileId);
  if (!(await removePendingOperation(profileId))) return false;
  for (const slot of slots.values()) {
    if (slot.profileId === profileId && isUnfinished(slot.state)) publish(slot, IDLE);
  }
  return true;
}

/** Только для тестов: имитация перезапуска приложения. Хранилище не трогает. */
export function resetMoneyState(): void {
  slots.clear();
  finishedKeys.clear();
  locks.clear();
  currentProfileId = null;
}
