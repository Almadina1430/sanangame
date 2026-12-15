import { GoogleGenAI, ThinkingLevel } from '@google/genai';

type ChatRequestBody = {
  companionName?: string;
  role?: string;
  personality?: string;
  friendship?: number;
  memoryTags?: string[];
  crystals?: number;
  beacons?: number;
  message?: string;
  history?: Array<{ sender: 'player' | 'npc'; text: string }>;
};

const requestWindows = new Map<string, { start: number; count: number }>();

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return res.status(503).json({
      code: 'AI_UNAVAILABLE',
      error: 'Live AI is not configured. The built-in companion dialogue is still available.',
    });
  }

  const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? 'unknown')
    .split(',')[0]
    .trim();
  const now = Date.now();
  const windowState = requestWindows.get(ip);
  if (!windowState || now - windowState.start >= 60_000) {
    requestWindows.set(ip, { start: now, count: 1 });
  } else if (windowState.count >= 12) {
    return res.status(429).json({ error: 'Please wait a minute before sending more messages.' });
  } else {
    windowState.count += 1;
  }

  const body = (req.body ?? {}) as ChatRequestBody;
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';
  const companionName =
    typeof body.companionName === 'string' ? body.companionName.trim().slice(0, 40) : '';

  if (!message || !companionName) {
    return res.status(400).json({ error: 'companionName and message are required.' });
  }

  const memoryList = Array.isArray(body.memoryTags)
    ? body.memoryTags.slice(0, 12).join(', ')
    : 'none yet';
  const historyLines = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .map((item) => {
          const sender = item.sender === 'player' ? 'Player' : companionName;
          return `${sender}: ${String(item.text ?? '').slice(0, 500)}`;
        })
        .join('\n')
    : '';

  const systemInstruction = [
    `You are ${companionName}, the ${body.role ?? 'Companion'} in the bright 3D adventure game "Suncrown Valley".`,
    `Personality: ${body.personality ?? 'Warm, upbeat, helpful adventurer.'}`,
    `Current Friendship with player: ${typeof body.friendship === 'number' ? body.friendship : 20}/100.`,
    `World progress: ${body.crystals ?? 0}/10 Golden Crystals collected, ${body.beacons ?? 0}/3 Summit Beacons lit.`,
    `Shared memories: ${memoryList}.`,
    'Stay warmly in character. Reference the valley landmarks or shared memories naturally. Keep replies to 1 to 3 lively sentences in plain text without markdown.',
  ].join(' ');

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: historyLines
        ? `Recent conversation:\n${historyLines}\nPlayer: ${message}`
        : `Player: ${message}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const reply = response.text?.trim();
    if (!reply) return res.status(502).json({ error: 'The AI returned an empty response.' });
    return res.status(200).json({ reply });
  } catch (error) {
    console.error('Gemini companion request failed:', error);
    return res.status(502).json({ error: 'Live companion chat is temporarily unavailable.' });
  }
}
