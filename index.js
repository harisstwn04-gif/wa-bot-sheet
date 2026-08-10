const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');

// URL dari Google Apps Script kamu nanti
const SCRIPT_URL = 'MASUKKAN_URL_WEB_APP_GOOGLE_APPS_SCRIPT_DISINI';

async function getCommandsFromSheet() {
    try {
        const response = await fetch(SCRIPT_URL);
        const data = await response.json();
        return data;
    } catch (error) {
        console.error('Gagal mengambil data dari spreadsheet:', error);
        return [];
    }
}

async function startBot() {
    if (!fs.existsSync('./sessions')) {
        fs.mkdirSync('./sessions');
    }

    const { state, saveCreds } = await useMultiFileAuthState('./sessions');

    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true,
        auth: state
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('✅ Bot WhatsApp Berhasil Terhubung di Koyeb!');
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const m = messages[0];
        if (!m.message || m.key.fromMe) return;

        const messageType = Object.keys(m.message)[0];
        const body = (messageType === 'conversation') ? m.message.conversation :
                     (messageType === 'extendedTextMessage') ? m.message.extendedTextMessage.text : '';

        const sender = m.key.remoteJid;
        const userText = body.toLowerCase().trim();

        console.log(`Pesan masuk dari ${sender}: ${body}`);

        const commands = await getCommandsFromSheet();
        const matchedCommand = commands.find(cmd => cmd.keyword === userText);

        if (matchedCommand) {
            await sock.sendMessage(sender, { text: matchedCommand.response }, { quoted: m });
        }
    });
}

startBot();
