import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import * as z from "zod/mini";

import type { IAnnouncement, IRequestFailure } from "@/shared/api";

type LoadStatus = "loading" | "ready" | "failed";

interface IAnnouncementStore {
  items: IAnnouncement[];
  status: LoadStatus;
  failure: IRequestFailure | null;
  /** Restored after a refresh for convenience; publication data never depends on it. */
  selectedId: string | null;
  loadStarted: () => void;
  loaded: (items: IAnnouncement[]) => void;
  loadFailed: (failure: IRequestFailure) => void;
  select: (id: string) => void;
}

const persistedSchema = z.object({ selectedId: z.nullable(z.string().check(z.maxLength(200))) });

export const useAnnouncementStore = create<IAnnouncementStore>()(
  persist(
    (set) => ({
      items: [],
      status: "loading",
      failure: null,
      selectedId: null,
      loadStarted: () => {
        set({ status: "loading" });
      },
      loaded: (items) => {
        set((state) => ({
          items,
          status: "ready",
          failure: null,
          selectedId: items.some((item) => item.id === state.selectedId)
            ? state.selectedId
            : (items[0]?.id ?? null),
        }));
      },
      loadFailed: (failure) => {
        set({ status: "failed", failure });
      },
      select: (id) => {
        set({ selectedId: id });
      },
    }),
    {
      name: "announcement-workspace:ui:v1",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ selectedId: state.selectedId }),
      // Stored data is untrusted; an unreadable selection simply falls back to the first item.
      merge: (persisted, current) => {
        const parsed = persistedSchema.safeParse(persisted);
        return parsed.success ? { ...current, selectedId: parsed.data.selectedId } : current;
      },
    },
  ),
);

export const useSelectedAnnouncement = (): IAnnouncement | null =>
  useAnnouncementStore((state) => state.items.find((item) => item.id === state.selectedId) ?? null);
