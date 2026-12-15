import React, { useState } from 'react';
import { Send, X } from 'lucide-react';
import { COMPANION_BLUEPRINTS, generateLocalCompanionReply } from '../game/companions';
import { ActiveDialogue, CompanionId, DialogueChoice, HudSnapshot } from '../game/types';

interface DialogueModalProps {
  dialogue: ActiveDialogue;
  hud: HudSnapshot;
  aiChatMode: boolean;
  onSelectChoice: (choice: DialogueChoice) => { ok: boolean; reply: string };
  onClose: () => void;
}

export const DialogueModal: React.FC<DialogueModalProps> = ({
  dialogue,
  hud,
  aiChatMode,
  onSelectChoice,
  onClose,
}) => {
  const [messages, setMessages] = useState(dialogue.chatHistory);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(dialogue.liveAiNotice ?? null);

  const companion = hud.companions.find((c) => c.id === dialogue.companionId)!;
  const blueprint = COMPANION_BLUEPRINTS.find((b) => b.id === dialogue.companionId)!;

  const handleChoiceClick = (choice: DialogueChoice) => {
    const res = onSelectChoice(choice);
    setMessages((prev) => [
      ...prev,
      { sender: 'player', text: choice.label },
      { sender: 'npc', text: res.reply },
    ]);
    if (choice.action === 'close') {
      window.setTimeout(onClose, 550);
    }
  };

  const handleSendQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isSending) return;

    const nextHistory = [...messages, { sender: 'player' as const, text: trimmed }];
    setMessages(nextHistory);
    setInputText('');

    const ctx = {
      crystals: hud.crystals,
      crystalTarget: hud.crystalTarget,
      coins: hud.coins,
      beaconsLit: hud.beaconsLit,
      totalBeacons: hud.totalBeacons,
      firstTalkedId: hud.firstTalkedId,
      mostHelpedId: hud.mostHelpedId,
      superGadgetUnlocked: hud.superGadgetUnlocked,
      markersRevealed: hud.markersRevealed,
      gateOpened: hud.gateOpened,
      hasRuinKey: hud.hasRuinKey,
      raceActive: hud.race.active,
      raceCompleted: hud.race.completed,
      companionsHelpedCount: hud.companions.filter((c) => c.helpCount > 0).length,
    };

    if (!aiChatMode) {
      const localReply = generateLocalCompanionReply(
        {
          ...companion,
          shirtHex: 0,
          trimHex: 0,
          hatHex: 0,
          skinHex: 0,
          stateTimer: 0,
          homeX: 0,
          homeZ: 0,
          targetX: 0,
          targetZ: 0,
          facing: 0,
          speechText: '',
          speechTimer: 0,
          talkCount: 1,
        },
        trimmed,
        ctx,
      );
      setMessages((prev) => [...prev, { sender: 'npc', text: localReply }]);
      return;
    }

    setIsSending(true);
    setNotice(null);
    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companionId: companion.id,
          companionName: companion.name,
          role: companion.role,
          personality: blueprint.personality,
          friendship: companion.friendship,
          memoryTags: companion.memory,
          crystals: hud.crystals,
          beacons: hud.beaconsLit,
          message: trimmed,
          history: nextHistory.slice(-6),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.reply) {
        setNotice(data.error ?? 'Live Gemini chat unavailable right now.');
        const fallback = generateLocalCompanionReply(
          {
            ...companion,
            shirtHex: 0,
            trimHex: 0,
            hatHex: 0,
            skinHex: 0,
            stateTimer: 0,
            homeX: 0,
            homeZ: 0,
            targetX: 0,
            targetZ: 0,
            facing: 0,
            speechText: '',
            speechTimer: 0,
            talkCount: 1,
          },
          trimmed,
          ctx,
        );
        setMessages((prev) => [...prev, { sender: 'npc', text: fallback }]);
      } else {
        setMessages((prev) => [...prev, { sender: 'npc', text: data.reply }]);
      }
    } catch {
      setNotice('Could not reach live AI server — using local companion brain.');
    } finally {
      setIsSending(false);
    }
  };

  const memoryLabel = (id: CompanionId) => {
    const tags = hud.companions.find((c) => c.id === id)?.memory ?? [];
    if (tags.length === 0) return 'New acquaintance';
    return tags
      .map((t) =>
        t === 'talkedFirst'
          ? 'First friend greeted'
          : t === 'helpedMost'
            ? 'Most helped ally'
            : t.replace(/([A-Z])/g, ' $1').trim(),
      )
      .join(' · ');
  };

  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-4 bg-[#0b1520]/55">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Conversation with ${companion.name}`}
        className="w-full max-w-xl rounded-2xl bg-[#FAF6EE] text-[#1C2530] border-2 border-[#162534]/20 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 text-white"
          style={{ backgroundColor: companion.accentColor }}
        >
          <div>
            <h2 className="font-display text-xl font-bold leading-tight">{companion.name}</h2>
            <p className="text-xs font-medium text-white/90">
              {companion.role} · Friendship <span className="font-mono-num font-bold">{companion.friendship}/100</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialogue"
            className="w-9 h-9 rounded-lg bg-black/20 hover:bg-black/35 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Memory summary line */}
        <div className="px-5 py-2 bg-[#EFE8D8] border-b border-[#162534]/10 text-xs font-medium text-slate-700">
          Memory: {memoryLabel(companion.id)}
        </div>

        {/* Conversation history */}
        <div className="px-5 py-3.5 max-h-52 overflow-y-auto space-y-2.5 text-sm">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.sender === 'player' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2 rounded-xl leading-relaxed ${
                  m.sender === 'player'
                    ? 'bg-[#162534] text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
        </div>

        {notice && (
          <div className="px-5 py-1.5 bg-amber-100 text-amber-900 text-xs font-medium border-t border-amber-200">
            {notice}
          </div>
        )}

        {/* Branching Choice Buttons */}
        <div className="px-5 pt-2 pb-3 flex flex-wrap gap-2 border-t border-slate-200/80 bg-[#F4EFE4]">
          {dialogue.choices.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => handleChoiceClick(ch)}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-white hover:bg-amber-100 text-[#162534] border border-slate-300 shadow-xs transition-colors cursor-pointer"
            >
              {ch.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 cursor-pointer ml-auto"
          >
            See You Soon [Esc]
          </button>
        </div>

        {/* Free-text Question Bar */}
        <form
          onSubmit={handleSendQuestion}
          className="flex items-center gap-2 px-5 py-3 bg-[#EAE2D0] border-t border-slate-300/60"
        >
          <label htmlFor="companion-chat-input" className="sr-only">
            Ask {companion.name} a question
          </label>
          <input
            id="companion-chat-input"
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              aiChatMode
                ? `Ask ${companion.name} anything (Live Gemini AI)...`
                : `Ask ${companion.name} about crystals, beacons, or tips...`
            }
            className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={isSending || !inputText.trim()}
            aria-label="Send message"
            className="px-4 py-2 rounded-xl bg-[#162534] hover:bg-[#23384D] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{isSending ? '...' : 'Ask'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
