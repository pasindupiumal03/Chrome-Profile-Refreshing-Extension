import { storage } from '../utils/storage.js';
import { logger } from '../utils/logger.js';
import { WebSocketClient } from '../utils/websocket.js';

// Configuration
let WS_URL = 'ws://localhost:9696'; // Change this to your deployed URL (wss://...)
let wsClient = null;
let profileId = null;
let refreshGap = 1000; // Default 1s
let isActive = false;
let refreshTimer = null;
let activeProfiles = [];
let myIndex = -1;
let finderId = null;

// Initialize
(async () => {
  logger.info('Background Service Worker Starting...');

  // Load or generate Profile ID
  profileId = await storage.getProfileId();
  if (!profileId) {
    profileId = 'profile_' + Math.random().toString(36).substr(2, 9);
    await storage.setProfileId(profileId);
  }
  logger.info(`Profile ID: ${profileId}`);

  // Restore active state
  const state = await storage.get(['isActive', 'refreshGap']);
  if (state.refreshGap) refreshGap = state.refreshGap;
  if (state.isActive) {
    isActive = true;
    // We will restart scheduler once we connect and get profile list
  }

  // Connect to Server
  connectWebSocket();
})();

function connectWebSocket() {
  wsClient = new WebSocketClient(WS_URL, {
    onOpen: () => {
      wsClient.send('REGISTER_PROFILE', { profileId });
    },
    onMessage: handleServerMessage,
    onClose: () => {
      // Handle disconnect
      logger.warn('Disconnected from sync server');
      stopScheduler();
    }
  });
  wsClient.connect();
}

async function handleServerMessage(data) {
  switch (data.type) {
    case 'REGISTER_SUCCESS':
      logger.info('Registered with server');
      break;

    case 'ACTIVE_PROFILES':
      activeProfiles = data.profiles || [];
      myIndex = activeProfiles.indexOf(profileId);
      logger.info(`Active Profiles Updated: ${activeProfiles.length}, My Index: ${myIndex}`);
      if (isActive) restartScheduler();
      // Notify Popup
      sendMessageToPopup({ type: 'STATUS_UPDATE', activeProfiles, myIndex, isActive });
      break;

    case 'REFRESH_NOW':
      // Trigger immediate refresh on current tab
      logger.info('Received REFRESH_NOW broadcast');
      reloadCurrentTab();
      break;

    case 'STOP_ALL':
      logger.info('Received STOP_ALL broadcast');
      finderId = data.source;
      stopScheduler();
      sendMessageToPopup({ type: 'STATUS_UPDATE', status: 'TRIGGERED', finderId: data.source });
      break;

    case 'START_ALL':
      logger.info('Received START_ALL broadcast');
      finderId = null;
      if (data.gap) refreshGap = data.gap;

      // CRITICAL: Set scanning TRUE in storage so content script picks it up even without popup
      await storage.set({ isScanning: true, isActive: true, refreshGap });

      // Notify current tab content script immediately
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs[0] && tabs[0].id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'UPDATE_CONFIG', isScanning: true }).catch(() => { });
      }

      startScheduler();
      break;

    case 'SCHEDULE_UPDATE':
      if (data.gap) {
        refreshGap = data.gap;
        if (isActive) restartScheduler();
      }
      break;
    case 'PONG':
      logger.debug('Server pong');
      break;
  }
}

// Scheduler Logic
function startScheduler() {
  if (new Date() > new Date('2026-02-20')) return; // Expiration check
  if (myIndex === -1) {
    logger.warn('Cannot start scheduler: Profile not registered in active list');
    return;
  }
  isActive = true;
  storage.set({ isActive: true, refreshGap });
  runScheduleLoop();
  sendMessageToPopup({ type: 'STATUS_UPDATE', isActive: true });
}

function stopScheduler() {
  isActive = false;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
  sendMessageToPopup({ type: 'STATUS_UPDATE', isActive: false });
  // Updated to set isActive false as well
  storage.set({ isScanning: false, isActive: false });
}

function restartScheduler() {
  if (refreshTimer) clearTimeout(refreshTimer);
  if (isActive) runScheduleLoop();
}

function runScheduleLoop() {
  if (!isActive) return;

  // Simple logic: Wait myIndex * gap initially?
  // Or just wait loop interval?
  // "Profiles refresh in a loop... Profile 1 -> T+0, Profile 2 -> T+1"
  // This implies a global cycle.
  // We need to know "when was the last cycle start?" or just synchronize loosely.
  // For local sync, we can just use relative delays if we assume they start roughly together?
  // No, they might join late.
  // Better: Step 1: Wait (myIndex * gap). Step 2: Refresh. Step 3: Wait (totalProfiles * gap). Repeat.

  // Issue: This only works if everyone starts "counting" at the same T0.
  // Without global clock, we can just rely on the server to `REFRESH_NOW`?
  // But requirement says "Profiles refresh in a loop...".
  // Let's implement the relative loop. It might be out of phase but valid sequential locally.

  // Better Approach: Server sends a "Current Turn" or we just wait our turn.
  // But to keep it simple and robust as per "Sequential Refresh Scheduling":
  // We will calculate delay = (myIndex * gap).
  // But this is one-off.
  // Let's just Loop with interval = totalProfiles * gap.
  // Initial delay? We don't know global T0.
  // We will just start now.

  const cycleDuration = activeProfiles.length * refreshGap;
  // To properly sequence, we ideally need a centralized tick.
  // But let's assume we just want spaced refreshes.

  // Let's try to align to the nearest second or use Date.now() % cycleDuration?
  // T_start = Date.now() - (Date.now() % cycleDuration);
  // My_Time = T_start + (myIndex * refreshGap);
  // If My_Time < Date.now(), My_Time += cycleDuration;

  const now = Date.now();
  const cycleStart = now - (now % cycleDuration);
  let nextRun = cycleStart + (myIndex * refreshGap);

  if (nextRun <= now) {
    nextRun += cycleDuration;
  }

  const delay = nextRun - now;
  logger.info(`Scheduling refresh in ${delay}ms (Index: ${myIndex}, Gap: ${refreshGap})`);

  refreshTimer = setTimeout(() => {
    if (!isActive) return;
    reloadCurrentTab();
    runScheduleLoop(); // Schedule next
  }, delay);
}

// Tab Control
async function reloadCurrentTab() {
  if (new Date() > new Date('2026-02-20')) return; // Expiration check
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      logger.info(`Reloading tab: ${tab.id}`);
      chrome.tabs.reload(tab.id);
    }
  } catch (e) {
    logger.error('Error reloading tab:', e);
  }
}

// Popup Communication
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg.type) {
    case 'GET_STATUS':
      sendResponse({
        isActive,
        profileId,
        activeProfiles,
        myIndex,
        refreshGap,
        status: finderId ? 'TRIGGERED' : (isActive ? 'MONITORING' : 'CONNECTED'),
        finderId
      });
      break;

    case 'START_MONITORING':
      finderId = null;
      refreshGap = msg.gap || refreshGap;
      // Instead of just starting local, we tell server to start everyone
      if (wsClient) wsClient.send('START_ALL', { gap: refreshGap });
      // We also start locally immediately (optional, or wait for broadcast)
      // Waiting for broadcast is safer for sync
      sendResponse({ success: true });
      break;

    case 'STOP_MONITORING':
      stopScheduler();
      sendResponse({ success: true });
      break;

    case 'KEYWORD_FOUND':
      // Relay to server
      if (wsClient) wsClient.send('KEYWORD_FOUND', { url: sender.tab?.url });
      // We wait for STOP_ALL from server to stop scheduler and set finderId
      break;
  }
  return true; // Keep channel open
});

// Helper for sending to popup
function sendMessageToPopup(msg) {
  chrome.runtime.sendMessage(msg).catch(() => {
    // Popup might be closed, ignore
  });
}