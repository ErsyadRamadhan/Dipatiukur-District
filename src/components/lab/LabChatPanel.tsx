import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { ArrowDown, CornerUpLeft, MessageSquare, Reply, Send, X } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import { multiplayerService } from '../../multiplayer/multiplayerService';
import type { ChatReplyReference, SharedChatMessage } from '../../multiplayer/types';
import {
  MAX_CHAT_MESSAGE_LENGTH,
  useMultiplayerStore,
} from '../../multiplayer/useMultiplayerStore';
import { useLabStore } from '../../store';
import { Button, Kbd } from '../ui';

const QUICK_STARTERS = [
  'Halo semua!',
  'Ada yang bisa bantu setting BIOS?',
  'Lagi nongkrong di Betuah',
] as const;

const PREVIEW_TTL_MS = 10000;

function formatChatTime(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  } catch {
    return '--:--';
  }
}

export interface LabChatPanelProps {
  onBeforeOpen?: () => void;
}

export function LabChatPanel({ onBeforeOpen }: LabChatPanelProps = {}) {
  const { showTouchControls } = useMobileLayout();
  const interactionMode = useLabStore((s) => s.interactionMode);
  const chatOpen = useLabStore((s) => s.chatOpen);
  const setChatOpen = useLabStore((s) => s.setChatOpen);
  const activeLocation = useLabStore((s) => s.activeLocation);
  const focusedWorkstationId = useLabStore((s) => s.focusedWorkstationId);
  const locatorOpen = useLabStore((s) => s.locatorOpen);
  const hardwareModalOpen = useLabStore((s) => s.hardwareModalOpen);
  const projectorModalOpen = useLabStore((s) => s.projectorModalOpen);
  const acModalOpen = useLabStore((s) => s.acModalOpen);
  const betuahDjModalOpen = useLabStore((s) => s.betuahDjModalOpen);
  const lecturerModal = useLabStore((s) => s.lecturerModal);

  const playerId = useMultiplayerStore((s) => s.playerId);
  const mpConn = useMultiplayerStore((s) => s.connectionState);
  const mpPlayers = useMultiplayerStore((s) => s.players);
  const mpRemoteStates = useMultiplayerStore((s) => s.remoteStates);
  const chatMessages = useMultiplayerStore((s) => s.chatMessages);
  const clearUnreadChat = useMultiplayerStore((s) => s.clearUnreadChat);

  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<ChatReplyReference | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [hasNewWhileScrolledUp, setHasNewWhileScrolledUp] = useState(false);
  const [previewTick, setPreviewTick] = useState(() => Date.now());

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  const prevMsgCountRef = useRef(chatMessages.length);

  const canRenderPanel = interactionMode !== 'START' && interactionMode !== 'PAUSED';

  const onlineCount = useMemo(() => {
    const ids = new Set<string>();
    for (const p of mpPlayers) {
      if (p.connection_status === 'online') ids.add(p.player_id);
    }
    for (const r of Object.values(mpRemoteStates)) {
      if (r.player_id) ids.add(r.player_id);
    }
    return ids.size > 0 ? ids.size : mpConn === 'connected' ? 1 : 0;
  }, [mpConn, mpPlayers, mpRemoteStates]);

  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setIsNearBottom(true);
    setHasNewWhileScrolledUp(false);
  }, []);

  // Clear unread count and focus input whenever chat opens
  useEffect(() => {
    if (!chatOpen || !canRenderPanel) return;
    onBeforeOpen?.();
    clearUnreadChat();
    setErrorText(null);
    inputRef.current?.focus();
    const frameId = window.requestAnimationFrame(() => {
      scrollToBottom();
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [canRenderPanel, chatOpen, clearUnreadChat, onBeforeOpen, scrollToBottom]);

  // Smart auto-scroll when new messages arrive
  useEffect(() => {
    const prevCount = prevMsgCountRef.current;
    prevMsgCountRef.current = chatMessages.length;
    if (!chatOpen || chatMessages.length <= prevCount) return;

    const latest = chatMessages[chatMessages.length - 1];
    if (isNearBottom || latest?.sender_id === playerId) {
      window.requestAnimationFrame(scrollToBottom);
    } else {
      setHasNewWhileScrolledUp(true);
    }
  }, [chatMessages, chatOpen, isNearBottom, playerId, scrollToBottom]);

  // Periodically expire closed-chat floating preview lines
  useEffect(() => {
    if (chatOpen || chatMessages.length === 0) return;
    setPreviewTick(Date.now());
    const id = window.setInterval(() => {
      setPreviewTick(Date.now());
    }, 1500);
    return () => window.clearInterval(id);
  }, [chatMessages.length, chatOpen]);

  // Clear unread automatically when messages arrive while chat is open
  useEffect(() => {
    if (chatOpen && canRenderPanel) {
      clearUnreadChat();
    }
  }, [canRenderPanel, chatMessages.length, chatOpen, clearUnreadChat]);

  const handleListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom <= 36;
    setIsNearBottom(near);
    if (near) {
      setHasNewWhileScrolledUp(false);
    }
  };

  const handleStartReply = useCallback((msg: SharedChatMessage) => {
    setReplyTarget({
      id: msg.id,
      username: msg.username,
      text: msg.text.slice(0, 120),
    });
    setErrorText(null);
    inputRef.current?.focus();
  }, []);

  const handleJumpToMessage = useCallback((targetId: string) => {
    const listEl = listRef.current;
    if (!listEl) return;
    const el = listEl.querySelector<HTMLElement>(`[data-chat-msg-id="${CSS.escape ? CSS.escape(targetId) : targetId}"]`);
    if (el) {
      el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      setHighlightedMsgId(targetId);
      window.setTimeout(() => {
        setHighlightedMsgId((cur) => (cur === targetId ? null : cur));
      }, 1400);
    }
  }, []);

  const submitMessage = (rawText: string) => {
    const res = multiplayerService.sendChatMessage(rawText, {
      location: activeLocation,
      seatedPcId: interactionMode === 'WORKSTATION' ? focusedWorkstationId : null,
      replyTo: replyTarget,
    });
    if (!res.ok) {
      if (res.error === 'RATE_LIMITED') {
        const secs = Math.max(1, Math.ceil((res.retryAfterMs ?? 1000) / 1000));
        setErrorText(`Terlalu cepat mengirim pesan. Tunggu ${secs} detik.`);
      } else {
        setErrorText('Tulis pesan terlebih dahulu sebelum mengirim.');
      }
      return;
    }
    soundEngine.playChatSend();
    setDraft('');
    setReplyTarget(null);
    setErrorText(null);
    window.requestAnimationFrame(() => {
      scrollToBottom();
      inputRef.current?.focus();
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitMessage(draft);
  };

  const handlePanelKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (replyTarget) {
        setReplyTarget(null);
        inputRef.current?.focus();
        return;
      }
      setChatOpen(false);
      return;
    }
    // Prevent typing/navigation inside chat from triggering 3D room, BIOS, or Windows Setup keys
    e.stopPropagation();
  };

  if (!canRenderPanel) {
    return null;
  }

  // Closed mode: compact non-blocking live preview feed for fresh messages during roaming
  if (!chatOpen) {
    const otherModalOpen =
      locatorOpen ||
      hardwareModalOpen ||
      projectorModalOpen ||
      acModalOpen ||
      betuahDjModalOpen ||
      lecturerModal !== null;

    if (
      otherModalOpen ||
      (interactionMode !== 'ROAMING' &&
        interactionMode !== 'BETUAH_SEAT' &&
        interactionMode !== 'KOST_SLEEP')
    ) {
      return null;
    }

    const recentMessages = chatMessages
      .filter((m) => previewTick - m.sent_at <= PREVIEW_TTL_MS)
      .slice(-3);

    if (recentMessages.length === 0) {
      return null;
    }

    return (
      <div
        data-testid="chat-live-preview"
        aria-live="polite"
        className={`pointer-events-none fixed z-10 w-[min(320px,calc(100vw-1.5rem))] space-y-1 app-ui ${
          showTouchControls ? 'top-14 left-2.5' : 'bottom-[184px] left-4'
        }`}
      >
        {recentMessages.map((msg) => (
          <div
            key={msg.id}
            className="rounded-[2px] bg-district/92 border-l-2 border-wayfinding px-2.5 py-1.5 text-[11.5px] text-white shadow-[var(--shadow-sm)] leading-snug break-words"
          >
            {msg.kind === 'system' ? (
              <span className="app-mono text-[10.5px] text-[#BAE6FD]">{msg.text}</span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 font-semibold mr-1.5">
                  <span
                    className="size-2 rounded-[1px] shrink-0 inline-block"
                    style={{ backgroundColor: msg.avatar_color }}
                    aria-hidden="true"
                  />
                  <span>{msg.username}:</span>
                </span>
                <span className="text-newsprint">{msg.text}</span>
              </>
            )}
          </div>
        ))}
      </div>
    );
  }

  const connStatusLabel =
    mpConn === 'connected'
      ? `Online · ${onlineCount}`
      : mpConn === 'connecting' || mpConn === 'reconnecting'
        ? 'Menyambung...'
        : 'Mode Lokal';

  const connDotClass =
    mpConn === 'connected'
      ? 'bg-[#34D399]'
      : mpConn === 'connecting' || mpConn === 'reconnecting'
        ? 'bg-traffic'
        : 'bg-[#93C5FD]';

  const showCharCounter = draft.length >= 160;
  const trimmedEmpty = draft.trim().length === 0;

  return (
    <section
      data-testid="lab-chat-panel"
      data-chat-panel="true"
      role="dialog"
      aria-label="Obrolan Dipatiukur District"
      onKeyDown={handlePanelKeyDown}
        className="du-chat app-ui"
    >
      {/* Header */}
        <div className="du-sheet-title">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-traffic shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="app-display text-[13.5px] font-bold leading-tight truncate">
              Obrolan Distrik
            </h2>
            <div className="flex items-center gap-1.5 app-mono text-[10px] text-[#cbd5e1]">
              <span className={`size-1.5 rounded-full shrink-0 ${connDotClass}`} aria-hidden="true" />
              <span>{connStatusLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Kbd className="hidden sm:inline-flex !bg-[#161d29] !border-white/20 !border-b-traffic !text-[#e2e8f0] !shadow-none">
            ESC
          </Kbd>
          <Button
            variant="icon"
            size="sm"
            onClick={() => setChatOpen(false)}
            data-testid="chat-close-btn"
            aria-label="Tutup obrolan"
            className="text-white hover:bg-white/15 hover:text-white border-transparent hover:border-white/30 size-9 sm:size-7"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Message Feed */}
      <div className="relative flex-1 min-h-0 bg-newsprint flex flex-col">
        <ol
          ref={listRef}
          onScroll={handleListScroll}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          aria-label="Daftar pesan obrolan"
          data-testid="chat-message-list"
          className="flex-1 min-h-0 overflow-y-auto app-scroll p-3 space-y-2 list-none m-0"
        >
          {chatMessages.length === 0 ? (
            <li
              data-testid="chat-empty-state"
                className="du-greetings"
            >
              <p className="text-sm text-copy leading-relaxed">
                Belum ada pesan. Sapa pemain lain di distrik.
              </p>
                <div>
                {QUICK_STARTERS.map((starter, idx) => (
                  <button
                    key={starter}
                    type="button"
                    data-testid={`chat-quick-starter-${idx}`}
                    onClick={() => submitMessage(starter)}
                      className="du-starter"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </li>
          ) : (
            chatMessages.map((msg) => (
              <ChatMessageRow
                key={msg.id}
                msg={msg}
                isSelf={msg.sender_id === playerId}
                isHighlighted={highlightedMsgId === msg.id}
                onReply={handleStartReply}
                onJumpToMessage={handleJumpToMessage}
              />
            ))
          )}
        </ol>

        {hasNewWhileScrolledUp && (
          <button
            type="button"
            onClick={scrollToBottom}
            data-testid="chat-jump-bottom-btn"
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-[2px] bg-wayfinding hover:bg-pressed text-white border border-[#93C5FD] px-2.5 py-1 text-[11px] font-semibold shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding"
          >
            <ArrowDown className="w-3 h-3" aria-hidden="true" />
            <span>Pesan baru</span>
          </button>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 bg-white border-t border-rule space-y-1.5 shrink-0"
      >
        {replyTarget && (
          <div
            data-testid="chat-reply-banner"
            className="flex items-start justify-between gap-2 rounded-[2px] bg-mist border border-[#9BBCE8] border-l-[3px] border-l-wayfinding px-2.5 py-1.5 text-[11px]"
          >
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1 font-semibold text-wayfinding">
                <CornerUpLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">Membalas {replyTarget.username}</span>
              </div>
              <div className="text-copy truncate">{replyTarget.text}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setReplyTarget(null);
                inputRef.current?.focus();
              }}
              data-testid="chat-cancel-reply-btn"
              aria-label="Batalkan balasan"
              className="p-1 rounded-[2px] text-copy hover:text-wayfinding hover:bg-white/70 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <label htmlFor="lab-chat-input" className="sr-only">
            Tulis pesan obrolan
          </label>
          <input
            ref={inputRef}
            id="lab-chat-input"
            data-testid="chat-message-input"
            type="text"
            value={draft}
            maxLength={MAX_CHAT_MESSAGE_LENGTH}
            autoComplete="off"
            aria-invalid={errorText ? 'true' : undefined}
            aria-describedby={errorText ? 'lab-chat-error' : undefined}
            onChange={(e) => {
              setDraft(e.target.value);
              if (errorText) setErrorText(null);
            }}
            placeholder="Tulis pesan…"
            className="flex-1 min-w-0 rounded-[2px] border border-[#9BBCE8] bg-newsprint px-2.5 py-2 sm:py-1.5 text-[16px] sm:text-[12.5px] text-print placeholder:text-note focus:bg-white focus:border-wayfinding focus:ring-2 focus:ring-wayfinding/30 focus:outline-none"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={trimmedEmpty}
            data-testid="chat-send-btn"
            aria-label="Kirim pesan"
            title={trimmedEmpty ? 'Ketik pesan terlebih dahulu' : 'Kirim pesan (Enter)'}
            className="min-h-[40px] sm:min-h-[34px] px-3"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden min-[380px]:inline">Kirim</span>
          </Button>
        </div>

        {(errorText || showCharCounter) && (
          <div className="flex items-center justify-between gap-2 px-0.5 text-[11px]">
            {errorText ? (
              <span
                id="lab-chat-error"
                role="alert"
                data-testid="chat-error-msg"
                className="font-medium text-[#B91C1C]"
              >
                {errorText}
              </span>
            ) : (
              <span />
            )}
            {showCharCounter && (
              <span className="app-mono text-[10.5px] text-note tabular-nums shrink-0">
                {draft.length}/{MAX_CHAT_MESSAGE_LENGTH}
              </span>
            )}
          </div>
        )}
      </form>
    </section>
  );
}

function ChatMessageRow({
  msg,
  isSelf,
  isHighlighted,
  onReply,
  onJumpToMessage,
}: {
  msg: SharedChatMessage;
  isSelf: boolean;
  isHighlighted: boolean;
  onReply: (msg: SharedChatMessage) => void;
  onJumpToMessage: (id: string) => void;
}) {
  if (msg.kind === 'system') {
    return (
      <li
        data-testid={`chat-msg-${msg.id}`}
        data-chat-msg-id={msg.id}
        className="text-center py-0.5"
      >
        <span className="inline-block rounded-[2px] bg-mist border border-rule px-2 py-0.5 app-mono text-[10.5px] text-copy">
          {msg.text}
        </span>
      </li>
    );
  }

  const contextTag = msg.seated_pc_id
    ? msg.seated_pc_id
    : msg.location === 'BETUAH'
      ? 'Betuah'
      : null;

  return (
    <li
      data-testid={`chat-msg-${msg.id}`}
      data-chat-msg-id={msg.id}
      className={`rounded-[3px] border px-2.5 py-2 space-y-1 transition-colors duration-150 ${
        isHighlighted
          ? 'bg-mist border-wayfinding ring-2 ring-wayfinding/35'
          : isSelf
            ? 'bg-mist border-[#9BBCE8]'
            : 'bg-white border-rule'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="size-2 rounded-[1px] shrink-0"
            style={{ backgroundColor: msg.avatar_color }}
            aria-hidden="true"
          />
          <span className="text-[11.5px] font-semibold text-print truncate">
            {msg.username}
            {isSelf && <span className="font-normal text-copy"> (Anda)</span>}
          </span>
          {contextTag && (
            <span className="rounded-[2px] bg-newsprint border border-rule px-1 py-0.25 app-mono text-[9.5px] font-semibold text-wayfinding shrink-0">
              {contextTag}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <time className="app-mono text-[10px] text-note tabular-nums">
            {formatChatTime(msg.sent_at)}
          </time>
          <button
            type="button"
            onClick={() => onReply(msg)}
            data-testid={`chat-reply-btn-${msg.id}`}
            aria-label={`Balas pesan dari ${msg.username}`}
            title="Balas pesan ini"
            className="inline-flex items-center gap-0.5 rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium text-copy hover:text-wayfinding hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding"
          >
            <Reply className="w-3 h-3" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Balas</span>
          </button>
        </div>
      </div>

      {msg.reply_to && (
        <button
          type="button"
          onClick={() => onJumpToMessage(msg.reply_to!.id)}
          data-testid={`chat-reply-quote-${msg.id}`}
          className="w-full text-left rounded-[2px] bg-newsprint hover:bg-mist/70 border border-rule border-l-2 border-l-wayfinding px-2 py-1 space-y-0.5 transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding"
        >
          <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-wayfinding">
            <CornerUpLeft className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{msg.reply_to.username}</span>
          </div>
          <div className="text-[11px] text-copy truncate">{msg.reply_to.text}</div>
        </button>
      )}

      <p className="text-[12.5px] text-print leading-snug break-words whitespace-pre-wrap select-text">
        {msg.text}
      </p>
    </li>
  );
}
