const getTimestamp = () => new Date().toLocaleTimeString('id-ID');

export const logger = {
  info: (msg: string) => console.log(`[${getTimestamp()}] INFO: ${msg}`),
  debug: (msg: string) => {
    if (process.env.DEBUG === 'true') {
      console.log(`[${getTimestamp()}] DEBUG: ${msg}`);
    }
  },
  warn: (msg: string) => console.warn(`[${getTimestamp()}] WARN: ${msg}`),
  error: (msg: string, err?: unknown) => {
    if (err instanceof Error) {
      console.error(`[${getTimestamp()}] ERROR: ${msg}`, err.message);
    } else if (err !== undefined) {
      console.error(`[${getTimestamp()}] ERROR: ${msg}`, err);
    } else {
      console.error(`[${getTimestamp()}] ERROR: ${msg}`);
    }
  }
};

export default logger;
