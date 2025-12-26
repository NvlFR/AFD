import Groq from 'groq-sdk';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { STTResult } from '../types/index.js';
import logger from '../utils/logger.js';

export class STTService {
  private groq: Groq;

  constructor() {
    this.groq = new Groq({
      apiKey: process.env.GROQ_API_KEY || ''
    });
  }

  async transcribe(audioBuffer: Buffer): Promise<STTResult> {
    const tempFile = path.join(os.tmpdir(), `audio_${Date.now()}.webm`);

    try {
      fs.writeFileSync(tempFile, audioBuffer);

      const transcription = await this.groq.audio.transcriptions.create({
        file: fs.createReadStream(tempFile),
        model: 'whisper-large-v3',
        language: 'id',
        response_format: 'json'
      });

      const text = transcription.text.trim();
      logger.info(`STT result: "${text}"`);

      return {
        text,
        confidence: 0.9
      };
    } catch (error) {
      logger.error('STT transcription failed:', error);
      throw error;
    } finally {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    }
  }
}

export const sttService = new STTService();
