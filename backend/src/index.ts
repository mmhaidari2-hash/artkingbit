import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import artworksRoutes from './routes/artworks';
import boxesRoutes from './routes/mysteryBoxes';
import transactionsRoutes from './routes/transactions';
import paymentsRoutes from './routes/payments';
import web3Routes from './routes/web3';
import aiRoutes from './routes/ai';
import aiListRoutes from './routes/aiList';
import YAML from 'yamljs';
import swaggerUi from 'swagger-ui-express';
import path from 'path';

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
app.use('/payments', paymentsRoutes);
app.use('/web3', web3Routes);
app.use('/ai', aiRoutes);
app.use('/ai', aiListRoutes);

// Serve OpenAPI docs at /docs if available
try {
  const spec = YAML.load(path.resolve(__dirname, '../docs/openapi.yaml'));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));
} catch (err) {
  console.warn('OpenAPI docs unavailable:', err);
}

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

export default app;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`ArtKingBit backend listening on port ${PORT}`);
  });
}
