"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { loadDashboardData } from "../services/dashboardDataService";

export function useDashboardData() { return useDashboardLoader(loadDashboardData); }

export function useDashboardLoader<T>(load: (force: boolean) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const reload = useCallback(async (force = false) => {
    const version = ++generation.current;
    try { const result = await load(force); if (version === generation.current) { setData(result); setError(''); } }
    catch (reason) { if (version === generation.current) setError(reason instanceof Error ? reason.message : "Dashboard data could not be loaded."); }
  }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(reload, 0);
    const refresh = window.setInterval(() => { void reload(true); }, 30000);
    const onChange = () => reload();
    window.addEventListener("storage", onChange);
    window.addEventListener("sonasathi:data-changed", onChange);
    return () => { invalidate(); window.clearTimeout(timer); window.clearInterval(refresh); window.removeEventListener("storage", onChange); window.removeEventListener("sonasathi:data-changed", onChange); };
  }, [reload, invalidate]);
  return { data, error, reload };
}
