import express from 'express';
import cors from 'cors';
import { apiRouter } from './routes/api.js';
import { hospitalStore } from './services/hospitalStore.js';

const PORT = Number(process.env.PORT ?? 4000);
const app = express();

app.use(cors());
app.use(express.json());
app.use('/api', apiRouter);

app.listen(PORT, () => {
  const snap = hospitalStore.getSnapshot();
  console.log(
    `[CareFlow Server] Listening on http://localhost:${PORT} | ` +
      `Waiting: ${snap.kpis.waitingTotal} | Avg Wait: ${snap.kpis.avgWaitMinutes} min | ` +
      `Bottlenecks: ${snap.kpis.activeBottlenecks}`
  );
});
