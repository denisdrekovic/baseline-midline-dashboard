"use client";

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import { setDisplayCurrency, type DisplayCurrency } from "@/lib/utils/formatters";

export type CurrencyOption = DisplayCurrency;
export type AreaUnitOption = "Acres" | "Hectares" | "Bigha";

interface SettingsState {
  currency: CurrencyOption;
  areaUnit: AreaUnitOption;
  defaultRegion: string;
}

interface SettingsContextValue extends SettingsState {
  setCurrency: (v: CurrencyOption) => void;
  setAreaUnit: (v: AreaUnitOption) => void;
  setDefaultRegion: (v: string) => void;
}

const STORAGE_KEY = "shubhminth-settings";

const CURRENCY_OPTIONS: CurrencyOption[] = ["INR", "USD"];

const DEFAULTS: SettingsState = {
  currency: "INR",
  areaUnit: "Acres",
  defaultRegion: "All Regions",
};

const SettingsContext = createContext<SettingsContextValue>({
  ...DEFAULTS,
  setCurrency: () => {},
  setAreaUnit: () => {},
  setDefaultRegion: () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SettingsState>(DEFAULTS);
  const [hydrated, setHydrated] = useState(false);

  // Written during render, not in an effect, so children formatting money in
  // the same render pass already see the chosen currency.
  setDisplayCurrency(state.currency);

  // Hydrate from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<SettingsState>;
        // Older builds stored a third option (EUR); fall back to the default for anything unknown.
        if (parsed.currency && !CURRENCY_OPTIONS.includes(parsed.currency)) delete parsed.currency;
        setState((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    }
    setHydrated(true);
  }, []);

  // Persist to localStorage on change
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state, hydrated]);

  const setCurrency = useCallback((v: CurrencyOption) => setState((s) => ({ ...s, currency: v })), []);
  const setAreaUnit = useCallback((v: AreaUnitOption) => setState((s) => ({ ...s, areaUnit: v })), []);
  const setDefaultRegion = useCallback((v: string) => setState((s) => ({ ...s, defaultRegion: v })), []);

  return (
    <SettingsContext.Provider value={{ ...state, setCurrency, setAreaUnit, setDefaultRegion }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
