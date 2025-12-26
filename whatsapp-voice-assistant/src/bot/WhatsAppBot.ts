import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  WASocket,
  proto
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import { EventEmitter } from 'events';
import * as qrcode from 'qrcode-terminal';
import logger from '../utils/logger.js';
import { messageQueue } from '../queue/MessageQueue.js';

const silentLogger = {
  level: 'silent',
  info: () => {},
  error: () => {},
  warn: () => {},
  debug: () => {},
  trace: () => {},
  fatal: () => {},
  child: () => silentLogger
};

export class WhatsAppBot extends EventEmitter {
  private sock: WASocket | null = null;
  private isConnected: boolean = false;
  private phoneNumber: string;

  constructor() {
    super();
    this.phoneNumber = process.env.PHONE_NUMBER || '';
  }

  async connect(): Promise<void> {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    this.sock = makeWASocket({
      auth: state,
      printQRInTerminal: true,
      logger: silentLogger as any,
      browser: ['Ubuntu', 'Chrome', '120.0.6099.119'],
      syncFullHistory: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      retryRequestDelayMs: 2000
    });

    this.sock.ev.on('creds.update', saveCreds);

    let pairingCodeRequested = false;

    this.sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr && !pairingCodeRequested) {
        pairingCodeRequested = true;
        
        if (this.phoneNumber) {
          logger.info('Requesting pairing code...');
          setTimeout(async () => {
            try {
              const code = await this.sock!.requestPairingCode(this.phoneNumber);
              logger.info(`========================================`);
              logger.info(`PAIRING CODE: ${code}`);
              logger.info(`========================================`);
              logger.info(`Buka WhatsApp > Linked Devices > Link a Device`);
              logger.info(`Pilih "Link with phone number instead"`);
              logger.info(`Masukkan kode di atas`);
            } catch (err) {
              logger.error('Failed to get pairing code, showing QR instead');
              qrcode.generate(qr, { small: true });
            }
          }, 2000);
        } else {
          logger.info('Scan QR Code untuk login WhatsApp:');
          qrcode.generate(qr, { small: true });
        }
      }

      if (connection === 'close') {
        const reason = (lastDisconnect?.error as Boom)?.output?.statusCode;
        const shouldReconnect = reason !== DisconnectReason.loggedOut;
        
        if (reason && reason !== 401 && reason !== 515) {
          logger.warn(`Connection closed. Reason: ${reason}. Reconnecting: ${shouldReconnect}`);
        }
        this.isConnected = false;
        this.emit('disconnected', reason);

        if (shouldReconnect) {
          setTimeout(() => this.connect(), 5000);
        }
      } else if (connection === 'open') {
        logger.info('WhatsApp connected successfully!');
        this.isConnected = true;
        this.emit('connected');
      }
    });

    this.sock.ev.on('messages.upsert', async (m) => {
      const msg = m.messages[0];
      if (!msg.message || msg.key.fromMe) return;

      const from = msg.key.remoteJid;
      if (!from) return;

      // Filter: hanya terima pesan personal, abaikan grup
      if (from.endsWith('@g.us')) {
        logger.debug(`Ignored group message from ${from}`);
        return;
      }

      const pushName = msg.pushName || 'Unknown';
      const text = this.extractMessageText(msg.message);

      if (text) {
        const queuedMsg = messageQueue.add(from, pushName, text);
        this.emit('message', queuedMsg);
      }
    });
  }

  private extractMessageText(message: proto.IMessage): string | null {
    if (message.conversation) {
      return message.conversation;
    }
    if (message.extendedTextMessage?.text) {
      return message.extendedTextMessage.text;
    }
    if (message.imageMessage?.caption) {
      return `[Gambar] ${message.imageMessage.caption}`;
    }
    if (message.videoMessage?.caption) {
      return `[Video] ${message.videoMessage.caption}`;
    }
    if (message.documentMessage) {
      return `[Dokumen] ${message.documentMessage.fileName || 'file'}`;
    }
    if (message.audioMessage) {
      return '[Pesan Suara]';
    }
    if (message.stickerMessage) {
      return '[Sticker]';
    }
    if (message.locationMessage) {
      return '[Lokasi]';
    }
    return null;
  }

  async sendMessage(to: string, text: string): Promise<boolean> {
    if (!this.sock || !this.isConnected) {
      logger.error('WhatsApp not connected');
      return false;
    }

    try {
      await this.sock.sendMessage(to, { text });
      logger.info(`Message sent to ${to}: "${text.substring(0, 50)}..."`);
      return true;
    } catch (error) {
      logger.error('Failed to send message:', error);
      return false;
    }
  }

  isReady(): boolean {
    return this.isConnected && this.sock !== null;
  }

  async disconnect(): Promise<void> {
    if (this.sock) {
      await this.sock.logout();
      this.sock = null;
      this.isConnected = false;
    }
  }
}

export const whatsAppBot = new WhatsAppBot();
