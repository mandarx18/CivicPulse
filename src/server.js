import { app } from './app.js';
import { config } from './config.js';
import { startOverdueCronJob } from './jobs/overdueIssuesJob.js';

const server = app.listen(config.PORT, () => {
  console.log(`CivicPulse API listening on http://localhost:${config.PORT}`);
});

startOverdueCronJob();

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`Port ${config.PORT} is already in use. Change PORT and VITE_API_BASE_URL together.`);
  else console.error(error);
  process.exit(1);
});

