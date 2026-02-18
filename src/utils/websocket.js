import { logger } from './logger.js';

export class WebSocketClient {
    constructor(url, handlers = {}) {
        this.url = url;
        this.handlers = handlers; // Map of message type -> handler function
        this.ws = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.reconnectTimer = null;
        this.shouldReconnect = true;
    }

    connect() {
        if (this.ws) {
            this.disconnect();
        }

        logger.info(`Connecting to WebSocket: ${this.url}`);

        try {
            this.ws = new WebSocket(this.url);

            this.ws.onopen = () => {
                logger.info('WebSocket Connected');
                this.isConnected = true;
                this.reconnectAttempts = 0;
                if (this.handlers.onOpen) this.handlers.onOpen();
            };

            this.ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    logger.debug('Received:', data);

                    if (this.handlers[data.type]) {
                        this.handlers[data.type](data);
                    } else if (this.handlers.onMessage) {
                        this.handlers.onMessage(data);
                    }
                } catch (e) {
                    logger.error('Error parsing message:', e);
                }
            };

            this.ws.onclose = () => {
                logger.warn('WebSocket Disconnected');
                this.isConnected = false;
                if (this.handlers.onClose) this.handlers.onClose();
                if (this.shouldReconnect) this.scheduleReconnect();
            };

            this.ws.onerror = (error) => {
                logger.error('WebSocket Error:', error);
                this.ws.close();
            };

        } catch (e) {
            logger.error('Connection failed:', e);
            this.scheduleReconnect();
        }
    }

    scheduleReconnect() {
        const delay = Math.min(1000 * (2 ** this.reconnectAttempts), 30000); // Backoff up to 30s
        logger.info(`Reconnecting in ${delay}ms...`);

        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);

        this.reconnectTimer = setTimeout(() => {
            this.reconnectAttempts++;
            this.connect();
        }, delay);
    }

    send(type, payload = {}) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            const message = JSON.stringify({ type, ...payload });
            this.ws.send(message);
            return true;
        } else {
            logger.warn('Cannot send: WebSocket not connected');
            return false;
        }
    }

    disconnect() {
        this.shouldReconnect = false;
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
    }
}
