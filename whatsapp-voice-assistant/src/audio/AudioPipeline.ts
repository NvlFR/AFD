import { EventEmitter } from 'events';
import logger from '../utils/logger.js';

export class AudioPipeline extends EventEmitter {
  private chunks: Buffer[] = [];
  private isRecording: boolean = false;
  private recordingTimeout: NodeJS.Timeout | null = null;
  private maxRecordingMs: number;
  private vadThreshold: number;

  constructor() {
    super();
    this.maxRecordingMs = (parseInt(process.env.MAX_RECORDING_SECONDS || '7')) * 1000;
    this.vadThreshold = parseFloat(process.env.VAD_THRESHOLD || '0.3');
  }

  startRecording(): void {
    if (this.isRecording) {
      logger.warn('Already recording');
      return;
    }

    this.chunks = [];
    this.isRecording = true;
    logger.info('Recording started');
    this.emit('recordingStart');

    this.recordingTimeout = setTimeout(() => {
      logger.info('Recording timeout reached');
      this.stopRecording();
    }, this.maxRecordingMs);
  }

  addChunk(chunk: Buffer): void {
    if (!this.isRecording) return;
    this.chunks.push(chunk);
  }

  stopRecording(): Buffer | null {
    if (!this.isRecording) {
      return null;
    }

    if (this.recordingTimeout) {
      clearTimeout(this.recordingTimeout);
      this.recordingTimeout = null;
    }

    this.isRecording = false;
    const combinedBuffer = Buffer.concat(this.chunks);
    this.chunks = [];

    logger.info(`Recording stopped. Total size: ${combinedBuffer.length} bytes`);
    this.emit('recordingStop', combinedBuffer);

    return combinedBuffer;
  }

  cancelRecording(): void {
    if (this.recordingTimeout) {
      clearTimeout(this.recordingTimeout);
      this.recordingTimeout = null;
    }
    this.isRecording = false;
    this.chunks = [];
    logger.info('Recording cancelled');
    this.emit('recordingCancel');
  }

  getIsRecording(): boolean {
    return this.isRecording;
  }

  processAudio(buffer: Buffer): Buffer {
    return buffer;
  }
}

export const audioPipeline = new AudioPipeline();
