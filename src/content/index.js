import { logger } from '../utils/logger.js';
import { storage } from '../utils/storage.js';

// Configuration
let keyword = ''; // Set via storage or message
let isScanning = false;
let observer = null;

// Initialize
(async () => {
    logger.info('Content script loaded');
    // Check initial settings
    const stored = await storage.get(['keyword', 'isScanning']);
    logger.info('Content script storage:', stored);
    if (stored.keyword) keyword = stored.keyword;

    // Always start scanning if flag is true
    if (stored.isScanning) {
        startScanning();
    }

    // Listen for updates from popup/background
    chrome.runtime.onMessage.addListener((msg) => {
        logger.info('Content received message:', msg);
        if (msg.type === 'UPDATE_CONFIG') {
            if (msg.keyword) keyword = msg.keyword;
            if (msg.isScanning !== undefined) {
                if (msg.isScanning) startScanning();
                else stopScanning();
            }
        }
    });
})();

function startScanning() {
    if (new Date() > new Date('2026-02-20')) return;
    if (isScanning) return;
    isScanning = true;
    logger.info('Started keyword scanning...');

    // Initial scan
    scanPage();

    // Observer for changes
    if (!observer) {
        observer = new MutationObserver(() => {
            scanPage();
        });
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }
}

function stopScanning() {
    isScanning = false;
    if (observer) {
        observer.disconnect();
        observer = null;
    }
    logger.info('Stopped scanning.');
}

function scanPage() {
    if (!keyword || !isScanning) return;

    const bodyText = document.body.innerText || "";
    if (bodyText.includes(keyword)) {
        logger.info(`KEYWORD FOUND: "${keyword}"`);
        stopScanning(); // Prevent multiple triggers
        chrome.runtime.sendMessage({ type: 'KEYWORD_FOUND', keyword });
    }
}