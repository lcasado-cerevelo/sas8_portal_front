// src/services/store.ts
import { create } from 'zustand';
import {
  PortalUser, ClientInfo, Application,
  LookupItem, MunicipioFormSchema, PortalConfig,
} from '../types';

// ── Auth Store ────────────────────────────────────────────────────────────────
interface AuthStore {
  user:         PortalUser | null;
  client:       ClientInfo | null;
  token:        string | null;
  isLoading:    boolean;
  setAuth:      (user: PortalUser, client: ClientInfo, token: string) => void;
  clearAuth:    () => void;
  setLoading:   (v: boolean) => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user:       null,
  client:     null,
  token:      null,
  isLoading:  true,
  setAuth:    (user, client, token) => set({ user, client, token, isLoading: false }),
  clearAuth:  () => set({ user: null, client: null, token: null }),
  setLoading: (v) => set({ isLoading: v }),
}));

// ── Application Store ─────────────────────────────────────────────────────────
interface AppStore {
  application:    Application | null;
  setApplication: (app: Application | null) => void;
}

export const useAppStore = create<AppStore>((set) => ({
  application:    null,
  setApplication: (app) => set({ application: app }),
}));

// ── Lookup Cache Store ────────────────────────────────────────────────────────
interface LookupStore {
  cache: Record<string, LookupItem[]>;
  setLookup: (type: string, items: LookupItem[]) => void;
  getLookup: (type: string) => LookupItem[] | undefined;
}

export const useLookupStore = create<LookupStore>((set, get) => ({
  cache: {},
  setLookup: (type, items) => set((s) => ({ cache: { ...s.cache, [type]: items } })),
  getLookup: (type) => get().cache[type],
}));

// ── Form Schema Store ─────────────────────────────────────────────────────────
interface FormSchemaStore {
  schema:    MunicipioFormSchema | null;
  setSchema: (s: MunicipioFormSchema | null) => void;
}

export const useFormSchemaStore = create<FormSchemaStore>((set) => ({
  schema:    null,
  setSchema: (s) => set({ schema: s }),
}));

// ── Config Store ──────────────────────────────────────────────────────────────
interface ConfigStore {
  config:    PortalConfig | null;
  setConfig: (c: PortalConfig) => void;
  getConfigValue: (key: string) => string | undefined;
}

export const useConfigStore = create<ConfigStore>((set, get) => ({
  config:    null,
  setConfig: (c) => set({ config: c }),
  getConfigValue: (key) =>
    get().config?.dbConfig.find((x) => x.configKey === key)?.configValue,
}));
