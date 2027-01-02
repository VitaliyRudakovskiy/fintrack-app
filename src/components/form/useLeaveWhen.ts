import { useEffect, useRef } from 'react';

/** Один раз уходит с экрана, когда ready. Вызывать после того, что держит экран: сначала снимается охрана. */
export function useLeaveWhen(ready: boolean, leave: () => void): void {
  const latest = useRef(leave);
  useEffect(() => {
    latest.current = leave;
  });
  const left = useRef(false);
  useEffect(() => {
    if (!ready || left.current) return;
    left.current = true;
    latest.current();
  }, [ready]);
}
