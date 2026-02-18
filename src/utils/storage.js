/**
 * Storage helper for Chrome Extension
 * Wraps chrome.storage.local with promises
 */

export const storage = {
    get: (keys) => new Promise((resolve) => {
        chrome.storage.local.get(keys, (result) => resolve(result));
    }),

    set: (items) => new Promise((resolve) => {
        chrome.storage.local.set(items, () => resolve());
    }),

    remove: (keys) => new Promise((resolve) => {
        chrome.storage.local.remove(keys, () => resolve());
    }),

    // Helper for profile ID
    getProfileId: async () => {
        const { profileId } = await storage.get('profileId');
        return profileId;
    },

    setProfileId: async (id) => {
        await storage.set({ profileId: id });
    }
};
