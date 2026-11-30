import { create } from "zustand";
import { api } from "./api";
import { getLang, setLangGlobal, type Lang } from "./lib/lang";
import type { DatasetInfo, Health, PageId, Profile } from "./types";

export interface Toast {
  id: number;
  kind: "success" | "error" | "info";
  text: string;
}

interface AppState {
  health: Health | null;
  datasets: DatasetInfo[];
  currentId: string | null;
  profile: Profile | null;
  profileLoading: boolean;
  profileError: string | null;
  page: PageId;
  theme: "light" | "dark";
  lang: Lang;
  focusColumn: string | null;
  pendingPrompt: string | null;
  settingsOpen: boolean;
  tourOpen: boolean;
  sidebarCollapsed: boolean;
  mobileNav: boolean;
  toasts: Toast[];
  droppedFile: File | null;

  setDroppedFile: (f: File | null) => void;
  init: () => Promise<void>;
  refreshHealth: () => Promise<void>;
  refreshDatasets: () => Promise<void>;
  loadProfile: () => Promise<void>;
  openDataset: (ds: DatasetInfo, page?: PageId) => Promise<void>;
  closeDataset: (id: string) => Promise<void>;
  setPage: (p: PageId) => void;
  toggleTheme: () => void;
  setLang: (l: Lang) => void;
  showColumn: (name: string) => void;
  askAI: (prompt: string) => void;
  consumePrompt: () => string | null;
  setSettingsOpen: (v: boolean) => void;
  setTourOpen: (v: boolean) => void;
  toggleSidebar: () => void;
  setMobileNav: (v: boolean) => void;
  toast: (kind: Toast["kind"], text: string) => void;
  dismissToast: (id: number) => void;
}

const PAGES: PageId[] = ["home", "overview", "data", "columns", "quality", "correlations", "visualize", "assistant", "guide"];
const pageFromHash = (): PageId => {
  const h = window.location.hash.replace("#/", "").replace("#", "");
  return (PAGES.includes(h as PageId) ? h : "home") as PageId;
};

let toastSeq = 0;

export const useApp = create<AppState>((set, get) => ({
  health: null,
  datasets: [],
  currentId: localStorage.getItem("dv-current"),
  profile: null,
  profileLoading: false,
  profileError: null,
  page: pageFromHash(),
  theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
  lang: getLang(),
  focusColumn: null,
  pendingPrompt: null,
  settingsOpen: false,
  tourOpen: false,
  sidebarCollapsed: localStorage.getItem("dv-sidebar") === "collapsed",
  mobileNav: false,
  toasts: [],
  droppedFile: null,

  setDroppedFile: (f) => set({ droppedFile: f }),
  init: async () => {
    window.addEventListener("hashchange", () => set({ page: pageFromHash(), mobileNav: false }));
    await Promise.all([get().refreshHealth(), get().refreshDatasets()]);
    const { datasets, currentId } = get();
    const current = datasets.find((d) => d.id === currentId);
    if (current) await get().openDataset(current, get().page);
    else {
      set({ currentId: null });
      localStorage.removeItem("dv-current");
      if (get().page !== "guide") get().setPage("home");
    }
    if (!localStorage.getItem("dv-tour-done")) set({ tourOpen: true });
  },

  refreshHealth: async () => {
    try {
      set({ health: await api.health() });
    } catch {
      set({ health: null });
    }
  },

  refreshDatasets: async () => {
    try {
      set({ datasets: await api.datasets() });
    } catch {
      /* backend hors ligne */
    }
  },

  loadProfile: async () => {
    const id = get().currentId;
    if (!id) return;
    set({ profileLoading: true, profileError: null });
    try {
      const profile = await api.profile(id);
      if (get().currentId === id) set({ profile, profileLoading: false });
    } catch (e) {
      set({ profileLoading: false, profileError: (e as Error).message });
    }
  },

  openDataset: async (ds, page = "overview") => {
    localStorage.setItem("dv-current", ds.id);
    set({ currentId: ds.id, profile: null, focusColumn: null });
    get().setPage(page);
    void get().refreshDatasets();
    await get().loadProfile();
  },

  closeDataset: async (id) => {
    try {
      await api.deleteDataset(id);
    } catch {
      /* déjà supprimé */
    }
    if (get().currentId === id) {
      localStorage.removeItem("dv-current");
      set({ currentId: null, profile: null });
      get().setPage("home");
    }
    await get().refreshDatasets();
  },

  setPage: (p) => {
    if (window.location.hash !== `#/${p}`) window.location.hash = `/${p}`;
    set({ page: p, mobileNav: false });
  },

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    localStorage.setItem("dv-theme", next);
    set({ theme: next });
  },

  setLang: (l) => {
    if (l === get().lang) return;
    setLangGlobal(l);
    set({ lang: l });
    // Le profil contient des textes générés côté serveur : on le recharge dans la nouvelle langue
    if (get().currentId) void get().loadProfile();
  },

  showColumn: (name) => {
    set({ focusColumn: name });
    get().setPage("columns");
  },

  askAI: (prompt) => {
    set({ pendingPrompt: prompt });
    get().setPage("assistant");
  },

  consumePrompt: () => {
    const p = get().pendingPrompt;
    if (p !== null) set({ pendingPrompt: null });
    return p || null;
  },

  setSettingsOpen: (v) => set({ settingsOpen: v }),
  setTourOpen: (v) => {
    if (!v) localStorage.setItem("dv-tour-done", "1");
    set({ tourOpen: v });
  },
  toggleSidebar: () => {
    const next = !get().sidebarCollapsed;
    localStorage.setItem("dv-sidebar", next ? "collapsed" : "open");
    set({ sidebarCollapsed: next });
  },
  setMobileNav: (v) => set({ mobileNav: v }),

  toast: (kind, text) => {
    const id = ++toastSeq;
    set({ toasts: [...get().toasts, { id, kind, text }] });
    setTimeout(() => get().dismissToast(id), kind === "error" ? 6000 : 3500);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));
