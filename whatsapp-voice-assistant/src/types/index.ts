export enum State {
  IDLE = 'IDLE',
  READING = 'READING',
  REPLY_ARMED = 'REPLY_ARMED',
  RECORDING = 'RECORDING',
  CONFIRM = 'CONFIRM',
  SENT = 'SENT'
}

export enum MessageStatus {
  PENDING = 'pending',
  READ = 'read',
  REPLIED = 'replied',
  SKIPPED = 'skipped'
}

export interface QueueMessage {
  id: string;
  from: string;
  pushName: string;
  text: string;
  timestamp: number;
  status: MessageStatus;
}

export interface VoiceSession {
  sessionId: string;
  state: State;
  currentMessage: QueueMessage | null;
  recordingStartTime: number | null;
  audioBuffer: Buffer | null;
  transcribedText: string | null;
  polishedText: string | null;
}

export interface VoiceCommand {
  type: 'TRIGGER_REPLY' | 'SEND' | 'CANCEL' | 'REPEAT' | 'SKIP' | 'NEXT';
  raw: string;
}

export interface TTSResult {
  audioBuffer: Buffer;
  duration: number;
}

export interface STTResult {
  text: string;
  confidence: number;
}

export type StateTransitionHandler = (session: VoiceSession) => Promise<VoiceSession>;

export interface ClientMessage {
  type: 'AUDIO_CHUNK' | 'PTT_START' | 'PTT_END' | 'COMMAND';
  data?: string | Buffer;
  command?: string;
}

export interface ServerMessage {
  type: 'STATE_CHANGE' | 'TTS_AUDIO' | 'MESSAGE_INFO' | 'CONFIRMATION' | 'ERROR' | 'STATUS';
  state?: State;
  audio?: string;
  text?: string;
  message?: QueueMessage;
  error?: string;
}
