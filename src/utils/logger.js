/**
 * Logger utility with timestamps and log levels
 */

const IS_DEV = true; // Set to true for debug logs

const formatTime = () => new Date().toISOString().split('T')[1].split('.')[0];

export const logger = {
    info: (...args) => {
        if (IS_DEV) console.log(`[INF ${formatTime()}]`, ...args);
    },
    warn: (...args) => {
        console.warn(`[WRN ${formatTime()}]`, ...args);
    },
    error: (...args) => {
        console.error(`[ERR ${formatTime()}]`, ...args);
    },
    debug: (...args) => {
        if (IS_DEV) console.debug(`[DBG ${formatTime()}]`, ...args);
    }
};
