import { useAnnouncementStore } from "@/entities/announcement";
import { resetPublicationStoreForTests, usePublicationStore } from "@/entities/publication";

export const resetStores = (): void => {
  resetPublicationStoreForTests();
  useAnnouncementStore.setState({ items: [], status: "loading", failure: null, selectedId: null });
};

/**
 * Simulates a page refresh in the same tab: in-memory state is lost, session storage
 * (both the app's and the mock service's) survives, and the stores rehydrate from it.
 */
export const simulateReload = async (): Promise<void> => {
  const saved: [string, string][] = [];
  for (let index = 0; index < sessionStorage.length; index += 1) {
    const key = sessionStorage.key(index);
    if (key !== null) saved.push([key, sessionStorage.getItem(key) ?? ""]);
  }
  // Resetting goes through the persist middleware, which would overwrite storage.
  resetStores();
  sessionStorage.clear();
  for (const [key, value] of saved) sessionStorage.setItem(key, value);
  await usePublicationStore.persist.rehydrate();
  await useAnnouncementStore.persist.rehydrate();
};
