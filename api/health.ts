export default function handler(_req: any, res: any) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGeminiKey = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
  const hasSupabaseConfig = Boolean(
    process.env.VITE_SUPABASE_URL?.trim() &&
      (process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
        process.env.VITE_SUPABASE_ANON_KEY?.trim()),
  );

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    ok: true,
    liveAiAvailable: hasGeminiKey,
    multiplayer: hasSupabaseConfig,
    multiplayerAvailable: hasSupabaseConfig,
  });
}
