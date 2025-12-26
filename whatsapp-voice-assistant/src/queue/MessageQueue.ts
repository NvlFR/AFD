import { EventEmitter } from 'events';
import { QueueMessage, MessageStatus } from '../types/index.js';
import { generateId } from '../utils/id.js';
import logger from '../utils/logger.js';

export class MessageQueue extends EventEmitter {
  private queue: QueueMessage[] = [];
  private currentIndex: number = 0;

  add(from: string, pushName: string, text: string): QueueMessage {
    const message: QueueMessage = {
      id: generateId(),
      from,
      pushName,
      text,
      timestamp: Date.now(),
      status: MessageStatus.PENDING
    };
    this.queue.push(message);
    logger.info(`New message queued from ${pushName}: "${text.substring(0, 50)}..."`);
    this.emit('newMessage', message);
    return message;
  }

  getNext(): QueueMessage | null {
    const pending = this.queue.filter(m => m.status === MessageStatus.PENDING);
    return pending[0] || null;
  }

  getCurrent(): QueueMessage | null {
    return this.queue[this.currentIndex] || null;
  }

  markAsRead(id: string): void {
    const msg = this.queue.find(m => m.id === id);
    if (msg) {
      msg.status = MessageStatus.READ;
      logger.debug(`Message ${id} marked as read`);
    }
  }

  markAsReplied(id: string): void {
    const msg = this.queue.find(m => m.id === id);
    if (msg) {
      msg.status = MessageStatus.REPLIED;
      logger.debug(`Message ${id} marked as replied`);
    }
  }

  markAsSkipped(id: string): void {
    const msg = this.queue.find(m => m.id === id);
    if (msg) {
      msg.status = MessageStatus.SKIPPED;
      logger.debug(`Message ${id} marked as skipped`);
    }
  }

  skip(): QueueMessage | null {
    const current = this.getCurrent();
    if (current) {
      this.markAsSkipped(current.id);
    }
    return this.getNext();
  }

  getPendingCount(): number {
    return this.queue.filter(m => m.status === MessageStatus.PENDING).length;
  }

  getAll(): QueueMessage[] {
    return [...this.queue];
  }

  clear(): void {
    this.queue = [];
    this.currentIndex = 0;
    logger.info('Message queue cleared');
  }
}

export const messageQueue = new MessageQueue();
