/**
 * Inserts a small catalog so the dashboard and API have something to show.
 * Requires a real backend/.env pointing at Supabase.
 *
 *   npm --prefix backend run seed
 */
import 'dotenv/config';
import { supabaseAdmin } from '../src/config/supabase';

const ARTWORKS = [
  {
    title: 'Demo Sunset',
    description: 'A warm impressionist study used for local development.',
    metadata: { style: 'impressionism', medium: 'oil' }
  },
  {
    title: 'Midnight Harbor',
    description: 'Quiet boats under a sodium-vapor sky.',
    metadata: { style: 'realism', medium: 'acrylic' }
  }
];

const BOXES = [
  {
    name: 'Starter Mystery Box',
    description: 'Two small works for first-time collectors.',
    price: 49.0,
    items: [{ title: 'Sketch A' }, { title: 'Sketch B' }]
  }
];

async function main() {
  const { data: artworks, error: artError } = await supabaseAdmin
    .from('artworks')
    .insert(ARTWORKS)
    .select('id, title');

  if (artError) throw new Error(`artworks: ${artError.message}`);

  const { data: boxes, error: boxError } = await supabaseAdmin
    .from('mystery_boxes')
    .insert(BOXES)
    .select('id, name');

  if (boxError) throw new Error(`mystery_boxes: ${boxError.message}`);

  console.log('Seeded artworks:', artworks);
  console.log('Seeded boxes:', boxes);
}

main().catch((err) => {
  console.error('Seed failed:', err.message || err);
  process.exit(1);
});
