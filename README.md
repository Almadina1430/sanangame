# Suncrown Valley

A browser-based 3D exploration and companion game built with React, Three.js, and Vite.

## Features

- Single-player exploration works without any external API key.
- Seven local companions, dialogue choices, quests, collectibles, and mini-games.
- Optional live AI companion chat through a server-side Gemini API route.
- Online multiplayer rooms, player presence, movement, room chat, emotes, crystal progress, and beacon progress through Supabase Realtime.

## Deploy to Vercel

Import `Almadina1430/sanangame` into Vercel. Use the repository root as the Root Directory. The included `vercel.json` sets the Vite build and output folder. The install command uses npm so the existing Bun lockfile does not interfere with the added Supabase dependency.

Add these environment variables to the Vercel project for Production, Preview, and Development:

| Name | Value | Required |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase project URL | For online multiplayer |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key | For online multiplayer |
| `GEMINI_API_KEY` | Your Gemini API key | Optional, for live AI chat |

The Supabase URL and publishable key are public browser credentials. Never put a Supabase secret or service-role key in a `VITE_` variable.

After setting or changing environment variables, redeploy the Vercel project. When the GitHub repository is connected to Vercel, new commits to the production branch trigger deployments automatically.

## Supabase setup

Create or select a Supabase project, then copy its Project URL and publishable key from the Connect dialog into the Vercel environment variables above.

The current multiplayer implementation uses public Supabase Realtime Broadcast and Presence channels. It does not read or write database tables, so no SQL migration is needed. Make sure Realtime and public channel access are enabled in the Supabase project's Realtime settings.

Players join the same room by entering the same room code. Room codes are public, not passwords. Anyone who knows a room code can join that room. Room membership and shared quest progress exist while players are connected. They are not a permanent save system.

## Local development

1. Copy `.env.example` to `.env`.
2. Add your Supabase project URL and publishable key to enable online multiplayer.
3. Add a Gemini API key only if you want live AI companion chat.
4. Run `npm install` and `npm run dev`.

Without the Supabase variables, single-player remains playable. Without the Gemini key, the built-in companion dialogue remains available.
