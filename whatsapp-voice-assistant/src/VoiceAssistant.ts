import { EventEmitter } from 'events';
import { State, QueueMessage } from './types/index.js';
import { stateMachine } from './state/StateMachine.js';
import { messageQueue } from './queue/MessageQueue.js';
import { whatsAppBot } from './bot/WhatsAppBot.js';
import { ttsService } from './tts/TTSService.js';
import { sttService } from './stt/STTService.js';
import { textPolisher } from './polisher/TextPolisher.js';
import { audioPipeline } from './audio/AudioPipeline.js';
import { commandParser } from './state/CommandParser.js';
import { wsGateway } from './gateway/WebSocketGateway.js';
import logger from './utils/logger.js';

export class VoiceAssistant extends EventEmitter {
  private isRunning: boolean = false;

  async start(): Promise<void> {
    logger.info('Starting Voice Assistant...');

    wsGateway.start();
    this.setupWebSocketHandlers();

    await whatsAppBot.connect();
    this.setupWhatsAppHandlers();

    this.setupStateMachineHandlers();
    this.setupMessageQueueHandlers();
    this.setupAudioHandlers();

    this.isRunning = true;
    logger.info('Voice Assistant started successfully!');
  }

  private setupWebSocketHandlers(): void {
    wsGateway.on('pttStart', () => {
      const state = stateMachine.getState();
      if (state === State.IDLE) {
        stateMachine.toReplyArmed();
        stateMachine.toRecording();
        audioPipeline.startRecording();
      } else if (state === State.REPLY_ARMED) {
        stateMachine.toRecording();
        audioPipeline.startRecording();
      } else if (state === State.CONFIRM) {
        // Allow re-recording in CONFIRM state
        stateMachine.toRecording();
        audioPipeline.startRecording();
        logger.info('Re-recording from CONFIRM state');
      }
    });

    wsGateway.on('pttEnd', async () => {
      if (stateMachine.getState() === State.RECORDING) {
        const audioBuffer = audioPipeline.stopRecording();
        if (audioBuffer && audioBuffer.length > 0) {
          await this.processRecording(audioBuffer);
        } else {
          logger.warn('No audio recorded');
          stateMachine.toIdle();
        }
      }
    });

    wsGateway.on('audioChunk', (chunk: Buffer) => {
      audioPipeline.addChunk(chunk);
    });

    wsGateway.on('command', async (command: string) => {
      await this.handleVoiceCommand(command);
    });
  }

  private setupWhatsAppHandlers(): void {
    whatsAppBot.on('message', async (message: QueueMessage) => {
      logger.info(`New message from ${message.pushName}`);
      
      if (stateMachine.getState() === State.IDLE) {
        await this.readMessage(message);
      }
    });
  }

  private setupStateMachineHandlers(): void {
    stateMachine.on('stateChange', (newState: State) => {
      wsGateway.sendStateChange(newState);
    });

    stateMachine.on('muted', () => {
      wsGateway.sendStatus('Mode diam aktif');
    });
  }

  private setupMessageQueueHandlers(): void {
    messageQueue.on('newMessage', async (message: QueueMessage) => {
      if (stateMachine.getState() === State.IDLE && wsGateway.getClientCount() > 0) {
        await this.readMessage(message);
      }
    });
  }

  private setupAudioHandlers(): void {
    // Recording dihandle langsung di pttEnd, tidak perlu listener tambahan
  }

  private async readMessage(message: QueueMessage): Promise<void> {
    if (!stateMachine.toReading(message)) return;

    try {
      const ttsResult = await ttsService.speakMessage(message.pushName, message.text);
      wsGateway.sendAudio(ttsResult.audioBuffer.toString('base64'));
      messageQueue.markAsRead(message.id);

      await this.delay(ttsResult.duration * 1000);
      // Keep currentMessage so user can reply
      stateMachine.toIdle(false);
    } catch (error) {
      logger.error('Failed to read message:', error);
      stateMachine.toIdle(false);
    }
  }

  private async processRecording(audioBuffer: Buffer): Promise<void> {
    try {
      wsGateway.sendStatus('Memproses suara...');

      const sttResult = await sttService.transcribe(audioBuffer);
      
      const command = commandParser.parse(sttResult.text);
      if (command) {
        await this.handleVoiceCommand(sttResult.text);
        return;
      }

      const polishedText = await textPolisher.polish(sttResult.text);
      
      stateMachine.toConfirm(sttResult.text, polishedText);

      const confirmTTS = await ttsService.speakConfirmation(polishedText);
      wsGateway.sendAudio(confirmTTS.audioBuffer.toString('base64'));
      wsGateway.sendConfirmation(polishedText);
    } catch (error) {
      logger.error('Failed to process recording:', error);
      wsGateway.sendError('Gagal memproses suara. Coba lagi.');
      stateMachine.toIdle();
    }
  }

  private async handleVoiceCommand(text: string): Promise<void> {
    const command = commandParser.parse(text);
    if (!command) return;

    const currentState = stateMachine.getState();

    switch (command.type) {
      case 'TRIGGER_REPLY':
        if (currentState === State.IDLE) {
          stateMachine.toReplyArmed();
          const tts = await ttsService.speakStatus('Siap rekam. Silakan bicara.');
          wsGateway.sendAudio(tts.audioBuffer.toString('base64'));
        }
        break;

      case 'SEND':
        if (currentState === State.CONFIRM) {
          await this.sendReply();
        }
        break;

      case 'CANCEL':
        if (currentState === State.CONFIRM || currentState === State.RECORDING) {
          const tts = await ttsService.speakStatus('Dibatalkan.');
          wsGateway.sendAudio(tts.audioBuffer.toString('base64'));
          stateMachine.toIdle();
        }
        break;

      case 'REPEAT':
        if (currentState === State.CONFIRM) {
          stateMachine.toRecording();
          audioPipeline.startRecording();
          const tts = await ttsService.speakStatus('Silakan ulangi.');
          wsGateway.sendAudio(tts.audioBuffer.toString('base64'));
        }
        break;

      case 'SKIP':
      case 'NEXT':
        if (currentState === State.IDLE || currentState === State.READING) {
          const currentMsg = stateMachine.getCurrentMessage();
          if (currentMsg) {
            messageQueue.markAsSkipped(currentMsg.id);
          }
          const nextMsg = messageQueue.getNext();
          if (nextMsg) {
            await this.readMessage(nextMsg);
          } else {
            const tts = await ttsService.speakStatus('Tidak ada pesan lagi.');
            wsGateway.sendAudio(tts.audioBuffer.toString('base64'));
          }
        }
        break;
    }
  }

  private async sendReply(): Promise<void> {
    const message = stateMachine.getCurrentMessage();
    const polishedText = stateMachine.getPolishedText();

    if (!message) {
      logger.error('No message to reply to - tunggu pesan WhatsApp masuk dulu');
      wsGateway.sendError('Tidak ada pesan untuk dibalas. Tunggu pesan WhatsApp masuk.');
      stateMachine.toIdle();
      return;
    }

    if (!polishedText) {
      logger.error('No text to send');
      wsGateway.sendError('Tidak ada teks untuk dikirim. Coba rekam ulang.');
      stateMachine.toIdle();
      return;
    }

    try {
      const success = await whatsAppBot.sendMessage(message.from, polishedText);
      
      if (success) {
        messageQueue.markAsReplied(message.id);
        stateMachine.toSent();
        
        const tts = await ttsService.speakStatus('Pesan terkirim. Mode diam.');
        wsGateway.sendAudio(tts.audioBuffer.toString('base64'));
      } else {
        wsGateway.sendError('Gagal mengirim pesan');
        stateMachine.toIdle();
      }
    } catch (error) {
      logger.error('Failed to send reply:', error);
      wsGateway.sendError('Gagal mengirim pesan');
      stateMachine.toIdle();
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async stop(): Promise<void> {
    logger.info('Stopping Voice Assistant...');
    this.isRunning = false;
    wsGateway.stop();
    await whatsAppBot.disconnect();
    logger.info('Voice Assistant stopped');
  }
}

export const voiceAssistant = new VoiceAssistant();
