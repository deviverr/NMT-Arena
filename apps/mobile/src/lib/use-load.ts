import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { errorMessage } from "./api";

/**
 * Minimal data loader for a screen: loads on mount, reloads when the screen regains focus
 * (after navigating back), exposes pull-to-refresh.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const first = useRef(true);

  const run = useCallback(async () => {
    try {
      setData(await loadRef.current());
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Не вдалося завантажити дані"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void run();
    }, [run])
  );

  const refresh = useCallback(() => {
    setRefreshing(true);
    return run();
  }, [run]);

  return { data, error, loading, refreshing, refresh, reload: run, setData };
}
