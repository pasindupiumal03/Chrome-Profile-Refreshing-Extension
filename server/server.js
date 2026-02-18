const WebSocket = require('ws');

const PORT = process.env.PORT || 9696;
const wss = new WebSocket.Server({ port: PORT });

// Store connected clients
const clients = new Map(); // ws -> { id, lastPing }

// Configuration
const HEARTBEAT_INTERVAL = 30000;
const REFRESH_GAP_MS = 1000; // Default gap between refreshes

console.log(`🚀 Local Sync Server running on ws://localhost:${PORT}`);

wss.on('connection', (ws) => {
    console.log('New client connected');

    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            handleMessage(ws, data);
        } catch (e) {
            console.error('Error parsing message:', e);
        }
    });

    ws.on('close', () => {
        const clientInfo = clients.get(ws);
        if (clientInfo) {
            console.log(`Client disconnected: ${clientInfo.id}`);
            clients.delete(ws);
            broadcastProfileList();
        }
    });

    // Send initial connection ack
    send(ws, { type: 'CONNECTED', message: 'Welcome to Sync Server' });
});

// Message Handler
function handleMessage(ws, data) {
    switch (data.type) {
        case 'REGISTER_PROFILE':
            const profileId = data.profileId || generateProfileId();
            clients.set(ws, { id: profileId, lastPing: Date.now() });
            console.log(`Registered profile: ${profileId}`);
            send(ws, { type: 'REGISTER_SUCCESS', profileId });
            broadcastProfileList();
            break;

        case 'START_ALL':
            console.log('Received START_ALL. Broadcasting to all profiles...');
            broadcast({ type: 'START_ALL', gap: data.gap });
            break;

        case 'KEYWORD_FOUND':
            const finderId = clients.get(ws)?.id;
            console.log(`🚨 KEYWORD FOUND by ${finderId}! Broadcasting STOP_ALL to everyone and REFRESH_NOW to others.`);

            // Stop everyone (including finder)
            broadcast({ type: 'STOP_ALL', source: finderId });

            // Refresh ONLY others (finder stays on page)
            broadcastExcludingSender(ws, { type: 'REFRESH_NOW', source: finderId });
            break;

        case 'PROFILE_PING':
            if (clients.has(ws)) {
                clients.get(ws).lastPing = Date.now();
                send(ws, { type: 'PONG' });
            }
            break;

        case 'UPDATE_SCHEDULE':
            // Logic to sync schedule if needed
            // For now, valid loop logic is handled client-side with offsets,
            // or we could coordinate here.
            // Let's broadcast the active schedule parameters.
            broadcast({ type: 'SCHEDULE_UPDATE', gap: data.gap || REFRESH_GAP_MS });
            break;

        default:
            console.log('Unknown message type:', data.type);
    }
}

// Helpers
function send(ws, payload) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
    }
}

function broadcast(payload) {
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(payload));
        }
    });
}

function broadcastProfileList() {
    const activeProfiles = Array.from(clients.values()).map(c => c.id);
    broadcast({ type: 'ACTIVE_PROFILES', profiles: activeProfiles });
}

function broadcastExcludingSender(senderWs, payload) {
    wss.clients.forEach(client => {
        if (client !== senderWs && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(payload));
        }
    });
}

function generateProfileId() {
    return 'profile_' + Math.random().toString(36).substr(2, 9);
}

// Heartbeat Loop
const interval = setInterval(() => {
    wss.clients.forEach(ws => {
        if (ws.isAlive === false) return ws.terminate();

        ws.isAlive = false;
        ws.ping();
    });
}, HEARTBEAT_INTERVAL);

wss.on('close', () => {
    clearInterval(interval);
});
