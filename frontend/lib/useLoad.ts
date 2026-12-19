import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";

// Loads data every time the tab is opened + supports pull to refresh
export function useLoad<T>(fn: () => Promise<T>, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setError("");
      setData(await fn());
    } catch (e: any) {
      setError(e.message);
    }
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return { data, loading, error, reload };
}
