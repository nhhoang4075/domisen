import { useCallback, useState } from "react";

const cache = new Map<string, unknown>();

export const recall = <T>(key: string): T | undefined => cache.get(key) as T | undefined;
export const remember = <T>(key: string, value: T): void => void cache.set(key, value);
export const forgetAll = (): void => cache.clear();

export function useCached<T>(key: string): [T | undefined, (value: T) => void] {
  const [value, setValue] = useState(() => recall<T>(key));
  const set = useCallback(
    (next: T) => {
      remember(key, next);
      setValue(() => next);
    },
    [key],
  );
  return [value, set];
}
