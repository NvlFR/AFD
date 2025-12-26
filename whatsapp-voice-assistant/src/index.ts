import 'dotenv/config';
import { voiceAssistant } from './VoiceAssistant.js';
import logger from './utils/logger.js';

async function main() {
  logger.info('=================================');
  logger.info('  WhatsApp Voice Assistant');
  logger.info('  Hands-free Driver Mode');
  logger.info('=================================');

  process.on('SIGINT', async () => {
    logger.info('Shutting down...');
    await voiceAssistant.stop();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.info('Shutting down...');
    await voiceAssistant.stop();
    process.exit(0);
  });

  try {
    await voiceAssistant.start();
  } catch (error) {
    logger.error('Failed to start Voice Assistant:', error);
    process.exit(1);
  }
}

main();
