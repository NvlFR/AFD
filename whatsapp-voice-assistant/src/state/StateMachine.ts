import { EventEmitter } from 'events';
import { State, VoiceSession, QueueMessage } from '../types/index.js';
import { generateId } from '../utils/id.js';
import logger from '../utils/logger.js';

export class StateMachine extends EventEmitter {
  private session: VoiceSession;

  constructor() {
    super();
    this.session = this.createNewSession();
  }

  private createNewSession(): VoiceSession {
    return {
      sessionId: generateId(),
      state: State.IDLE,
      currentMessage: null,
      recordingStartTime: null,
      audioBuffer: null,
      transcribedText: null,
      polishedText: null
    };
  }

  getState(): State {
    return this.session.state;
  }

  getSession(): VoiceSession {
    return { ...this.session };
  }

  getCurrentMessage(): QueueMessage | null {
    return this.session.currentMessage;
  }

  private setState(newState: State): void {
    const oldState = this.session.state;
    this.session.state = newState;
    logger.info(`State: ${oldState} -> ${newState}`);
    this.emit('stateChange', newState, oldState);
  }

  canTransition(targetState: State): boolean {
    const { state } = this.session;
    const validTransitions: Record<State, State[]> = {
      [State.IDLE]: [State.READING, State.REPLY_ARMED],
      [State.READING]: [State.IDLE],
      [State.REPLY_ARMED]: [State.RECORDING, State.IDLE],
      [State.RECORDING]: [State.CONFIRM, State.IDLE],
      [State.CONFIRM]: [State.SENT, State.RECORDING, State.IDLE],
      [State.SENT]: [State.IDLE]
    };
    return validTransitions[state]?.includes(targetState) ?? false;
  }

  toReading(message: QueueMessage): boolean {
    if (!this.canTransition(State.READING)) {
      logger.warn(`Cannot transition to READING from ${this.session.state}`);
      return false;
    }
    this.session.currentMessage = message;
    this.setState(State.READING);
    return true;
  }

  toIdle(clearMessage: boolean = true): boolean {
    if (clearMessage) {
      this.session = {
        ...this.createNewSession(),
        sessionId: this.session.sessionId
      };
    } else {
      // Keep currentMessage for reply
      this.session.state = State.IDLE;
      this.session.recordingStartTime = null;
      this.session.audioBuffer = null;
      this.session.transcribedText = null;
      this.session.polishedText = null;
    }
    this.setState(State.IDLE);
    this.emit('muted');
    return true;
  }

  toReplyArmed(): boolean {
    if (!this.canTransition(State.REPLY_ARMED)) {
      logger.warn(`Cannot transition to REPLY_ARMED from ${this.session.state}`);
      return false;
    }
    this.setState(State.REPLY_ARMED);
    return true;
  }

  toRecording(): boolean {
    if (!this.canTransition(State.RECORDING)) {
      logger.warn(`Cannot transition to RECORDING from ${this.session.state}`);
      return false;
    }
    this.session.recordingStartTime = Date.now();
    this.session.audioBuffer = null;
    this.setState(State.RECORDING);
    return true;
  }

  toConfirm(transcribedText: string, polishedText: string): boolean {
    if (!this.canTransition(State.CONFIRM)) {
      logger.warn(`Cannot transition to CONFIRM from ${this.session.state}`);
      return false;
    }
    this.session.transcribedText = transcribedText;
    this.session.polishedText = polishedText;
    this.setState(State.CONFIRM);
    return true;
  }

  toSent(): boolean {
    if (!this.canTransition(State.SENT)) {
      logger.warn(`Cannot transition to SENT from ${this.session.state}`);
      return false;
    }
    this.setState(State.SENT);
    setTimeout(() => this.toIdle(), 500);
    return true;
  }

  setAudioBuffer(buffer: Buffer): void {
    this.session.audioBuffer = buffer;
  }

  getAudioBuffer(): Buffer | null {
    return this.session.audioBuffer;
  }

  getPolishedText(): string | null {
    return this.session.polishedText;
  }
}

export const stateMachine = new StateMachine();
