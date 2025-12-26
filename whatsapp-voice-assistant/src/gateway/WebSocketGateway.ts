import { WebSocketServer, WebSocket } from 'ws';
import { EventEmitter } from 'events';
import { ClientMessage, ServerMessage, State } from '../types/index.js';
import logger from '../utils/logger.js';

export class WebSocketGateway extends EventEmitter {
  private wss: WebSocketServer | null = null;
  private clients: Set<WebSocket> = new Set();
  private port: number;

  constructor() {
    super();
    this.port = parseInt(process.env.WS_PORT || '8080');
  }

  start(): void {
    this.wss = new WebSocketServer({ port: this.port });

    this.wss.on('connection', (ws) => {
      logger.info('Client connected');
      this.clients.add(ws);
      this.emit('clientConnected', ws);

      this.sendToClient(ws, {
        type: 'STATUS',
        text: 'Connected to Voice Assistant Server'
      });

      ws.on('message', (data) => {
        try {
          const message: ClientMessage = JSON.parse(data.toString());
          this.handleClientMessage(ws, message);
        } catch (error) {
          if (Buffer.isBuffer(data)) {
            this.emit('audioChunk', data);
          } else {
            logger.error('Failed to parse message:', error);
          }
        }
      });

      ws.on('close', () => {
        logger.info('Client disconnected');
        this.clients.delete(ws);
        this.emit('clientDisconnected', ws);
      });

      ws.on('error', (error) => {
        logger.error('WebSocket error:', error);
        this.clients.delete(ws);
      });
    });

    logger.info(`WebSocket server started on port ${this.port}`);
  }

  private handleClientMessage(ws: WebSocket, message: ClientMessage): void {
    switch (message.type) {
      case 'PTT_START':
        logger.info('PTT started');
        this.emit('pttStart');
        break;

      case 'PTT_END':
        logger.info('PTT ended');
        this.emit('pttEnd');
        break;

      case 'AUDIO_CHUNK':
        if (message.data) {
          const buffer = Buffer.from(message.data as string, 'base64');
          this.emit('audioChunk', buffer);
        }
        break;

      case 'COMMAND':
        if (message.command) {
          logger.info(`Command received: ${message.command}`);
          this.emit('command', message.command);
        }
        break;
    }
  }

  private sendToClient(ws: WebSocket, message: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  broadcast(message: ServerMessage): void {
    const data = JSON.stringify(message);
    this.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }

  sendStateChange(state: State): void {
    this.broadcast({ type: 'STATE_CHANGE', state });
  }

  sendAudio(audioBase64: string): void {
    this.broadcast({ type: 'TTS_AUDIO', audio: audioBase64 });
  }

  sendConfirmation(text: string): void {
    this.broadcast({ type: 'CONFIRMATION', text });
  }

  sendError(error: string): void {
    this.broadcast({ type: 'ERROR', error });
  }

  sendStatus(text: string): void {
    this.broadcast({ type: 'STATUS', text });
  }

  getClientCount(): number {
    return this.clients.size;
  }

  stop(): void {
    this.clients.forEach((client) => client.close());
    this.clients.clear();
    this.wss?.close();
    logger.info('WebSocket server stopped');
  }
}

export const wsGateway = new WebSocketGateway();
