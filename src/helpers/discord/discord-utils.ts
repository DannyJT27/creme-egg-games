export interface DiscordPlayer {
    userId: string;
    username: string;
    displayName: string;
}

export interface IncomingDM {
    userId: string;
    username: string;
    content: string;
    attachments: string[];
    timestamp: number;
}

export const DISCORD_SECTION_LINE_BREAK = "-------------------------------------------\n"

type DMHandler = (msg: IncomingDM) => void | Promise<void>;
const listeners = new Set<DMHandler>();

if (import.meta.hot) {
    import.meta.hot.on('discord:incoming-dm', (msg: IncomingDM) => {
        for (const handler of listeners) {
            void handler(msg);
        }
    });
}

/** Look up a player by their Discord username or server nickname */
export function resolveDiscordPlayer(query: string): Promise<DiscordPlayer | null> {
    return new Promise((resolve) => {
        if (!import.meta.hot) return resolve(null);

        const requestId = crypto.randomUUID();
        const onResolved = (res: { requestId: string; player: DiscordPlayer | null }) => {
            if (res.requestId !== requestId) return;
            import.meta.hot?.off('discord:player-resolved', onResolved);
            resolve(res.player);
        };

        import.meta.hot.on('discord:player-resolved', onResolved);
        import.meta.hot.send('discord:resolve-player', { requestId, query });
    });
}

// Subscribe an async handler to all incoming DMs; returns an unsubscribe function
export function onDiscordDM(handler: DMHandler): () => void {
    listeners.add(handler);
    return () => listeners.delete(handler);
}

export interface DiscordAttachmentInput {
    name: string;
    /** Data URL or raw base64 string (e.g., from canvas.toDataURL('image/png')) */
    base64?: string;
    /** Local path on your PC relative to project root (e.g., './assets/cards/dragon.png') */
    filePath?: string;
}

export interface DiscordMessageSummary {
    id: string;
    content: string;
    attachments: string[];
    timestamp: number;
}

// Generic request/response wrapper over Vite HMR
function sendBotRequest<T = void>(event: string, payload: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!import.meta.hot) {
        return reject(new Error('Vite HMR is unavailable (not running in dev mode).'));
    }

    const requestId = crypto.randomUUID();
    const handler = (res: { requestId: string; ok: boolean; data?: T; error?: string }) => {
        if (res.requestId !== requestId) return;
        import.meta.hot?.off('discord:response', handler);

        if (res.ok) resolve(res.data as T);
        else reject(new Error(res.error ?? 'Unknown Discord bot error'));
    };

    import.meta.hot.on('discord:response', handler);
    import.meta.hot.send(event, { requestId, ...payload });
  });
}

/** 1. Send a message (and optional files) to a server channel by ID or name */
export function sendChannelMessage(
    channelIdOrName: string,
    text?: string,
    files?: DiscordAttachmentInput[]
): Promise<void> {
    return sendBotRequest('discord:send-channel', { channelIdOrName, text, files });
}

/** 2 & 3. Send a DM (and optional files) to a server member by their Discord User ID */
export function sendUserMessage(
    userId: string,
    text?: string,
    files?: DiscordAttachmentInput[]
): Promise<void> {
    return sendBotRequest('discord:send-user', { userId, text, files });
}

/** Fetch up to `count` DMs from a user (newest first), optionally filtered to messages at or after `since` (Unix ms) */
export function getRecentUserMessages(
    userId: string,
    count = 25,
    since?: number
): Promise<DiscordMessageSummary[]> {
    return sendBotRequest<DiscordMessageSummary[]>('discord:get-recent-dms', {
        userId,
        count,
        since,
    });
}

/** Fetch all DMs sent by a user within the last `windowMs` milliseconds */
export function getUserMessagesInWindow(
    userId: string,
    windowMs: number
): Promise<DiscordMessageSummary[]> {
    return getRecentUserMessages(userId, 50, Date.now() - windowMs);
}