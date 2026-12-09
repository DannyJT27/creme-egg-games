import type { Plugin, ViteDevServer } from 'vite';
import { AttachmentBuilder, Client, Events, GatewayIntentBits, Partials, type Guild, } from 'discord.js';

interface BotOptions {
    token: string;
    guildId: string;
}

interface AttachmentPayload {
    name: string;
    base64?: string;
    filePath?: string;
}

declare global {
    // Prevents duplicate bot logins if vite.config.ts reloads
    var __discordClient: Client | undefined;
}

function buildAttachments(files?: AttachmentPayload[]): AttachmentBuilder[] {
    if (!files?.length) return [];

    return files.map((file) => {
        if (file.base64) {
            const raw = file.base64.replace(/^data:[^;]+;base64,/, '');
            return new AttachmentBuilder(Buffer.from(raw, 'base64'), { name: file.name });
        }
        if (file.filePath) {
            return new AttachmentBuilder(file.filePath, { name: file.name });
        }
        throw new Error(`Attachment "${file.name}" must include either base64 or filePath.`);
    });
}

export function discordBotPlugin(options: BotOptions): Plugin {
    return {
        name: 'vite-plugin-discord-bot',
        apply: 'serve', // Only runs during local `vite dev`

        async configureServer(server: ViteDevServer) {
        if (!options.token || !options.guildId) {
            console.warn('[Discord Bot] Missing DISCORD_BOT_TOKEN or DISCORD_GUILD_ID in .env');
            return;
        }

        let client = globalThis.__discordClient;

        if (!client) {
            client = new Client({
            intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildMembers,
                GatewayIntentBits.DirectMessages,
                GatewayIntentBits.MessageContent,
            ],
            // Partials.Channel is required in discord.js v14 to receive DMs
            partials: [Partials.Channel],
            });

            await client.login(options.token);
            globalThis.__discordClient = client;
            console.log(`[Discord Bot] Logged in as ${client.user?.tag}`);
        }

        const guild: Guild = await client.guilds.fetch(options.guildId);
        // Pre-cache all server members and channels so lookups are instant
        await guild.members.fetch();
        await guild.channels.fetch();

        // 1. Resolve a typed Discord username or server nickname to a User ID
        server.hot.on('discord:resolve-player', async (data: { requestId: string; query: string }) => {
            const needle = data.query.trim().toLowerCase();
            await guild.members.fetch();

            const match = guild.members.cache.find(
            (m) =>
                !m.user.bot &&
                (m.user.username.toLowerCase() === needle ||
                m.user.globalName?.toLowerCase() === needle ||
                m.displayName.toLowerCase() === needle)
            );

            server.hot.send('discord:player-resolved', {
            requestId: data.requestId,
            player: match
                ? {
                    userId: match.user.id,
                    username: match.user.username,
                    displayName: match.displayName,
                }
                : null,
            });
        });

        // 2. Fire-and-forget DM helper (kept for compatibility with initial bridge)
        server.hot.on(
            'discord:send-dm',
            async (data: { userId: string; text?: string; imageBase64?: string; fileName?: string }) => {
            try {
                const user = await client!.users.fetch(data.userId);
                const files: AttachmentBuilder[] = [];

                if (data.imageBase64) {
                    const rawBase64 = data.imageBase64.replace(/^data:image\/\w+;base64,/, '');
                    const buffer = Buffer.from(rawBase64, 'base64');
                    files.push(new AttachmentBuilder(buffer, { name: data.fileName ?? 'board.png' }));
                }

                await user.send({
                    content: data.text || undefined,
                    files,
                });
                } catch (err) {
                    console.error(`[Discord Bot] Failed to DM ${data.userId}:`, err);
                }
            }
        );

        // 3. Message a specific channel in the server (by Channel ID or channel name)
        server.hot.on(
            'discord:send-channel',
            async (data: {
                requestId: string;
                channelIdOrName: string;
                text?: string;
                files?: AttachmentPayload[];
            }) => {
            try {
                const needle = data.channelIdOrName.trim().toLowerCase();
                const channel =
                guild.channels.cache.get(data.channelIdOrName) ??
                guild.channels.cache.find((c) => c.name.toLowerCase() === needle);

                if (!channel || !channel.isTextBased()) {
                    throw new Error(`Text channel "${data.channelIdOrName}" not found.`);
                }

                await channel.send({
                    content: data.text || undefined,
                    files: buildAttachments(data.files),
                });

                server.hot.send('discord:response', { requestId: data.requestId, ok: true });
            } catch (err) {
                server.hot.send('discord:response', {
                    requestId: data.requestId,
                    ok: false,
                    error: String(err),
                });
            }
            }
        );

        // 4. Message a specific server member (with optional file attachments)
        server.hot.on(
            'discord:send-user',
            async (data: {
                requestId: string;
                userId: string;
                text?: string;
                files?: AttachmentPayload[];
            }) => {
            try {
                // Fetching via guild.members ensures the user is actually in your server
                const member = await guild.members.fetch(data.userId);

                await member.send({
                    content: data.text || undefined,
                    files: buildAttachments(data.files),
                });

                server.hot.send('discord:response', { requestId: data.requestId, ok: true });
            } catch (err) {
                server.hot.send('discord:response', {
                    requestId: data.requestId,
                    ok: false,
                    error: String(err),
                });
            }
            }
        );

        // 5. Read recent messages sent FROM a user TO the bot (optionally after a Unix ms timestamp)
        server.hot.on(
            'discord:get-recent-dms',
            async (data: { requestId: string; userId: string; count?: number; since?: number }) => {
            try {
                const user = await client!.users.fetch(data.userId);
                const dmChannel = await user.createDM();

                const targetCount = data.count ?? 25;
                const fetchLimit = Math.min(100, Math.max(targetCount * 4, 50));
                const history = await dmChannel.messages.fetch({ limit: fetchLimit });

                const userMessages = history
                .filter(
                    (msg) =>
                    msg.author.id === data.userId &&
                    (data.since === undefined || msg.createdTimestamp >= data.since)
                )
                .first(targetCount)
                .map((msg) => ({
                    id: msg.id,
                    content: msg.content,
                    attachments: msg.attachments.map((a) => a.url),
                    timestamp: msg.createdTimestamp,
                }));

                server.hot.send('discord:response', {
                requestId: data.requestId,
                ok: true,
                data: userMessages,
                });
            } catch (err) {
                server.hot.send('discord:response', {
                requestId: data.requestId,
                ok: false,
                error: String(err),
                });
            }
            }
        );

            // 6. Forward incoming DMs to the Svelte app
            client.removeAllListeners(Events.MessageCreate);
            client.on(Events.MessageCreate, (message) => {
                if (message.author.bot || message.guildId !== null) return;

                server.hot.send('discord:incoming-dm', {
                userId: message.author.id,
                username: message.author.username,
                content: message.content,
                attachments: message.attachments.map((a) => a.url),
                timestamp: message.createdTimestamp,
                });
            });
        },
    };
}