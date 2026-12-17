"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { fetchDashboardData, type Section } from "../services/dashboardDataService";

export function useDashboardData(section: Section = 'all') {
  const load = useCallback((_force: boolean, signal: AbortSignal) => fetchDashboardData(section, signal), [section]);
  return useDashboardLoader(load);
}

export function useDashboardLoader<T>(load: (force: boolean, signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; controller.current?.abort(); }, []);
  const reload = useCallback(async (force = false) => {
    controller.current?.abort();
    controller.current = new AbortController();
    const version = ++generation.current;
    try { const result = await load(force, controller.current.signal); if (version === generation.current) { setData(result); setError(''); } }
    catch (reason) { if (version === generation.current) setError(reason instanceof Error ? reason.message : "Dashboard data could not be loaded."); }
  }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(reload, 0);
    const refresh = window.setInterval(() => { if (!document.hidden) void reload(true); }, 120000);
    const onChange = () => reload();
    window.addEventListener("storage", onChange);
    window.addEventListener("sonasathi:data-changed", onChange);
    return () => { invalidate(); window.clearTimeout(timer); window.clearInterval(refresh); window.removeEventListener("storage", onChange); window.removeEventListener("sonasathi:data-changed", onChange); };
  }, [reload, invalidate]);
  return { data, error, reload };
}
