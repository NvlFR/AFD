import { getAllAudioBase64 } from 'google-tts-api';
import { TTSResult } from '../types/index.js';
import logger from '../utils/logger.js';

export class TTSService {
  private lang: string;
  private speed: number;

  constructor() {
    this.lang = process.env.TTS_LANG || 'id';
    this.speed = parseFloat(process.env.TTS_SPEED || '1.0');
  }

  async synthesize(text: string): Promise<TTSResult> {
    try {
      logger.info(`TTS synthesizing: "${text.substring(0, 30)}..."`);
      
      const results = await getAllAudioBase64(text, {
        lang: this.lang,
        slow: this.speed < 1,
        host: 'https://translate.google.com'
      });

      const audioBuffers = results.map((r) => Buffer.from(r.base64, 'base64'));
      const combinedBuffer = Buffer.concat(audioBuffers);
      
      const estimatedDuration = text.length * 0.06;

      logger.info(`TTS success: ${combinedBuffer.length} bytes`);

      return {
        audioBuffer: combinedBuffer,
        duration: estimatedDuration
      };
    } catch (error) {
      logger.error('TTS synthesis failed:', error);
      throw error;
    }
  }

  async speakMessage(pushName: string, text: string): Promise<TTSResult> {
    const formatted = `Bro, WhatsApp dari ${pushName}. Isinya: "${text}"`;
    return this.synthesize(formatted);
  }

  async speakConfirmation(text: string): Promise<TTSResult> {
    const formatted = `Gue denger: "${text}". Kirim?`;
    return this.synthesize(formatted);
  }

  async speakStatus(status: string): Promise<TTSResult> {
    return this.synthesize(status);
  }
}

export const ttsService = new TTSService();
