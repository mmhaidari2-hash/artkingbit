// Must run before any module that reads process.env at import time (e.g. config/supabase).
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'fs';
import path from 'path';
import YAML from 'yamljs';
import swaggerUi from 'swagger-ui-express';
import { trustProxyHops } from './config/env';
import { buildCorsOptions } from './security/cors';
import { generalLimiter, aiLimiter } from './security/rateLimit';
import authRoutes from './routes/auth';
import artworksRoutes from './routes/artworks';
import boxesRoutes from './routes/mysteryBoxes';
import transactionsRoutes from './routes/transactions';
import paymentsRoutes from './routes/payments';
import web3Routes from './routes/web3';
import aiRoutes from './routes/ai';
import aiListRoutes from './routes/aiList';

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

// Rate limiting keys on the client IP, so Express must know how many proxies to
// look through. A hop count rather than `true`, which would let clients spoof it.
app.set('trust proxy', trustProxyHops());

app.use(helmet());
app.use(cors(buildCorsOptions()));

// Before the body parsers so throttled requests are rejected cheaply.
app.use(generalLimiter);

// Stripe signs the exact bytes it sent, so this route must not be JSON-parsed.
app.use('/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '100kb' }));

app.get('/', (_req, res) => {
  res.json({ name: 'ArtKingBit Backend', version: '0.1.0' });
});

/** Liveness probe for Docker and orchestrators. */
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.use('/auth', authRoutes);
app.use('/artworks', artworksRoutes);
app.use('/mystery-boxes', boxesRoutes);
app.use('/transactions', transactionsRoutes);
app.use('/payments', paymentsRoutes);
app.use('/web3', web3Routes);
app.use('/ai', aiLimiter, aiRoutes);
app.use('/ai', aiListRoutes);

// Serve OpenAPI docs at /docs when a spec is present.
const specPath = path.resolve(__dirname, '../docs/openapi.yaml');
if (fs.existsSync(specPath)) {
  app.use(
    '/docs',
    // Swagger UI ships inline styles that helmet's default CSP would block.
    helmet({ contentSecurityPolicy: false }),
    swaggerUi.serve,
    swaggerUi.setup(YAML.load(specPath))
  );
} else {
  console.warn(`OpenAPI spec not found at ${specPath} — /docs is disabled`);
}

app.use((_req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

export default app;

if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log(`ArtKingBit backend listening on port ${PORT}`);
  });

  // Containers stop with SIGTERM; let in-flight requests finish first.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      console.log(`Received ${signal}, closing server...`);
      server.close(() => process.exit(0));
    });
  }
}
