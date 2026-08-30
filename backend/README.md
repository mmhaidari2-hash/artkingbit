# Supabase-backed Node.js/Express backend for ArtKingBit

This backend uses Supabase-managed Postgres and Supabase Auth for authentication. It provides simple CRUD endpoints for Artworks, Mystery Boxes and Transactions and authentication routes that proxy to Supabase Auth.

Required environment variables (see .env.example):
- SUPABASE_URL
- SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY
- PORT (optional, defaults to 4000)

Development
1. cd backend
2. npm install
3. npm run dev

Build
1. npm run build
2. npm start
