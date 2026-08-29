import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import artworksRoutes from './routes/artworks';
import boxesRoutes from './routes/mysteryBoxes';
import transactionsRoutes from './routes/transactions';

dotenv.config();

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

app.use(cors());
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ name: 'ArtKingBit Backend', version: '0.1.0' });
});

app.use('/auth', authRoutes);
app.use('/artworks', artworksRoutes);
app.use('/mystery-boxes', boxesRoutes);
app.use('/transactions', transactionsRoutes);

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`ArtKingBit backend listening on port ${PORT}`);
});
