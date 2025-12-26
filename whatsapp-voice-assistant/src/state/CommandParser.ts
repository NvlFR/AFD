import { VoiceCommand } from '../types/index.js';
import logger from '../utils/logger.js';

const TRIGGER_PATTERNS = [
  /^bot[,\s]+balas$/i,
  /^balas$/i,
  /^reply$/i
];

const SEND_PATTERNS = [
  /^kirim$/i,
  /^send$/i,
  /^oke$/i,
  /^ok$/i,
  /^yes$/i,
  /^ya$/i
];

const CANCEL_PATTERNS = [
  /^batal$/i,
  /^cancel$/i,
  /^tidak$/i,
  /^no$/i,
  /^jangan$/i
];

const REPEAT_PATTERNS = [
  /^ulang$/i,
  /^repeat$/i,
  /^ulangi$/i
];

const SKIP_PATTERNS = [
  /^skip$/i,
  /^lewat$/i,
  /^lewati$/i
];

const NEXT_PATTERNS = [
  /^next$/i,
  /^selanjutnya$/i,
  /^lanjut$/i
];

export class CommandParser {
  parse(text: string): VoiceCommand | null {
    const normalized = text.trim().toLowerCase();

    if (TRIGGER_PATTERNS.some(p => p.test(normalized))) {
      logger.debug(`Command parsed: TRIGGER_REPLY from "${text}"`);
      return { type: 'TRIGGER_REPLY', raw: text };
    }

    if (SEND_PATTERNS.some(p => p.test(normalized))) {
      logger.debug(`Command parsed: SEND from "${text}"`);
      return { type: 'SEND', raw: text };
    }

    if (CANCEL_PATTERNS.some(p => p.test(normalized))) {
      logger.debug(`Command parsed: CANCEL from "${text}"`);
      return { type: 'CANCEL', raw: text };
    }

    if (REPEAT_PATTERNS.some(p => p.test(normalized))) {
      logger.debug(`Command parsed: REPEAT from "${text}"`);
      return { type: 'REPEAT', raw: text };
    }

    if (SKIP_PATTERNS.some(p => p.test(normalized))) {
      logger.debug(`Command parsed: SKIP from "${text}"`);
      return { type: 'SKIP', raw: text };
    }

    if (NEXT_PATTERNS.some(p => p.test(normalized))) {
      logger.debug(`Command parsed: NEXT from "${text}"`);
      return { type: 'NEXT', raw: text };
    }

    return null;
  }

  isCommand(text: string): boolean {
    return this.parse(text) !== null;
  }
}

export const commandParser = new CommandParser();
