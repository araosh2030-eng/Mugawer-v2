import React, { useEffect, useState } from 'react';
import { MapPin, MessageSquare, QrCode, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../CitizenAuthContext';
import { getCitizenCopy } from '../citizenI18n';
import {
  citizenApi,
  getFriendlyApiError,
  type ChatMessage,
  type StoreChat,
} from '../api';
import { formatEgp } from '../../lib/money';
import { BuyerQrDealModal } from '../components/QrCodeModal';
import { LoadMoreButton } from '../components/LoadMoreButton';
import { RetryBanner } from '../components/RetryBanner';

export function StoreChatPage() {
  const { lang, searchParams, navigate } = useApp();
  const { user, setUnreadChatsCount } = useCitizenAuth();
  const c = getCitizenCopy(lang);

  const [chats, setChats] = useState<StoreChat[]>([]);
  const [chatsNextCursor, setChatsNextCursor] = useState<string | null>(null);
  const [loadingMoreChats, setLoadingMoreChats] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('chatId') || '');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesNextCursor, setMessagesNextCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const loadChats = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await citizenApi.getChats({ limit: 20 });
      setChats(res.chats);
      setChatsNextCursor(res.nextCursor);
      setUnreadChatsCount(res.totalUnread);
      if (res.chats.length > 0) {
        const paramId = searchParams.get('chatId');
        const match = res.chats.find((ch) => ch.id === (paramId || selectedId));
        setSelectedId(match ? match.id : res.chats[0].id);
      }
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const loadMoreChats = async () => {
    if (!chatsNextCursor || loadingMoreChats) return;
    setLoadingMoreChats(true);
    try {
      const res = await citizenApi.getChats({ limit: 20, cursor: chatsNextCursor });
      setChats((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...res.chats.filter((item) => !seen.has(item.id))];
      });
      setChatsNextCursor(res.nextCursor);
      setUnreadChatsCount(res.totalUnread);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMoreChats(false);
    }
  };

  const loadMessagesForChat = async (chatId: string) => {
    if (!chatId) {
      setMessages([]);
      setMessagesNextCursor(null);
      return;
    }
    setLoadingMessages(true);
    setMessagesError(null);
    try {
      const res = await citizenApi.getChatMessages(chatId, { limit: 20 });
      setMessages(res.messages);
      setMessagesNextCursor(res.nextCursor);
      setUnreadChatsCount(res.totalUnread);
      setChats((prev) =>
        prev.map((ch) => (ch.id === chatId ? { ...ch, unreadCount: 0 } : ch))
      );
    } catch (err: unknown) {
      setMessagesError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMessages(false);
    }
  };

  const loadOlderMessages = async () => {
    if (!selectedId || !messagesNextCursor || loadingOlderMessages) return;
    setLoadingOlderMessages(true);
    setMessagesError(null);
    try {
      const res = await citizenApi.getChatMessages(selectedId, {
        limit: 20,
        cursor: messagesNextCursor,
      });
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const older = res.messages.filter((m) => !seen.has(m.id));
        return [...older, ...prev];
      });
      setMessagesNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setMessagesError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingOlderMessages(false);
    }
  };

  useEffect(() => {
    void loadChats();
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadMessagesForChat(selectedId);
    }
  }, [selectedId]);

  const activeChat = chats.find((ch) => ch.id === selectedId) ?? null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat || !draft.trim()) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await citizenApi.sendChatMessage(activeChat.id, draft.trim());
      setMessages((prev) => [...prev, res.message]);
      setChats((prev) =>
        prev.map((ch) =>
          ch.id === activeChat.id
            ? {
                ...ch,
                lastMessage: res.message,
                updatedAt: res.message.createdAt,
                unreadCount: 0,
              }
            : ch
        )
      );
      setDraft('');
    } catch (err: unknown) {
      setSendError(getFriendlyApiError(err, lang));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4 text-start">
      <h2 className="text-2xl font-extrabold flex items-center gap-2">
        <MessageSquare className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
        <span>{c.store.chatTitle}</span>
      </h2>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadChats()}
          retrying={loading}
        />
      )}

      {loading ? (
        <p className="text-sm opacity-75">{c.loading}</p>
      ) : chats.length === 0 ? (
        <div className="rounded-[14px] p-8 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 text-center space-y-3">
          <p className="text-sm opacity-80">{c.store.chatEmpty}</p>
          <button
            type="button"
            onClick={() => navigate('/b/store')}
            className="px-5 h-10 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold cursor-pointer"
          >
            {c.nav.store}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[480px]">
          {/* Conversations List */}
          <div className="lg:col-span-4 rounded-[14px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 p-3 space-y-2 overflow-y-auto max-h-[560px]">
            {chats.map((ch) => {
              const isSelected = ch.id === selectedId;
              const otherName = ch.buyerId === user?.id ? ch.sellerName : ch.buyerName;
              const lastMsg = ch.lastMessage;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedId(ch.id)}
                  className={`w-full p-3 rounded-[10px] text-start transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                      : 'bg-[#F3EAD8]/50 dark:bg-[#0A4237] hover:bg-[#F3EAD8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold truncate">{ch.listingTitle}</p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ch.unreadCount > 0 && (
                        <span
                          data-testid={`chat-unread-${ch.id}`}
                          className="num-ltr min-w-[20px] h-5 px-1.5 rounded-full bg-[#FFD60A] text-[#12352C] text-[11px] font-extrabold inline-flex items-center justify-center"
                        >
                          {ch.unreadCount > 99 ? '99+' : ch.unreadCount}
                        </span>
                      )}
                      <span
                        className={`num-ltr text-xs font-extrabold ${
                          isSelected ? 'text-[#FFD60A]' : 'text-[#0F5B4A] dark:text-[#FFD60A]'
                        }`}
                      >
                        {formatEgp(ch.listingPricePiasters)} {c.currency}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs opacity-80 truncate mt-0.5">{otherName}</p>
                  {lastMsg && <p className="text-xs opacity-70 truncate mt-1">{lastMsg.body}</p>}
                </button>
              );
            })}

            <LoadMoreButton
              lang={lang}
              hasMore={Boolean(chatsNextCursor)}
              loading={loadingMoreChats}
              onLoadMore={() => void loadMoreChats()}
            />
          </div>

          {/* Active Thread */}
          <div className="lg:col-span-8 rounded-[14px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex flex-col overflow-hidden">
            {activeChat && (
              <>
                <div className="p-4 border-b border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex flex-wrap items-center justify-between gap-3 bg-[#F3EAD8]/50 dark:bg-[#0A4237]">
                  <div>
                    <h3 className="text-sm font-extrabold">{activeChat.listingTitle}</h3>
                    <p className="text-xs opacity-80 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                      <span>{activeChat.meetingPlace}</span>
                    </p>
                  </div>
                  {activeChat.listingStatus === 'active' && activeChat.buyerId === user?.id && (
                    <button
                      type="button"
                      onClick={() => setQrOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>{c.store.confirmViaQr}</span>
                    </button>
                  )}
                </div>

                <div className="flex-1 p-4 space-y-2.5 overflow-y-auto max-h-[380px]">
                  {messagesError && (
                    <RetryBanner
                      lang={lang}
                      message={messagesError}
                      onRetry={() => void loadMessagesForChat(activeChat.id)}
                      retrying={loadingMessages}
                    />
                  )}

                  <LoadMoreButton
                    lang={lang}
                    hasMore={Boolean(messagesNextCursor)}
                    loading={loadingOlderMessages}
                    onLoadMore={() => void loadOlderMessages()}
                    labelAr="عرض رسائل أقدم"
                    labelEn="Load older messages"
                  />

                  {loadingMessages ? (
                    <p className="text-xs opacity-75 text-center py-4">{c.loading}</p>
                  ) : (
                    messages.map((m) => {
                      const isMe = m.senderId === user?.id;
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[82%] rounded-[12px] px-3.5 py-2.5 text-sm ${
                              isMe
                                ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                                : 'bg-[#F3EAD8] dark:bg-[#0A4237] text-[#12352C] dark:text-[#F3EAD8]'
                            }`}
                          >
                            <p className="leading-relaxed">{m.body}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {sendError && (
                  <div className="px-3 pt-2">
                    <p role="alert" className="text-xs font-bold text-red-700 dark:text-[#FFD60A]">
                      {sendError}
                    </p>
                  </div>
                )}

                <form
                  onSubmit={handleSend}
                  className="p-3 border-t border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex gap-2"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={c.store.chatPlaceholder}
                    className="flex-1 h-10 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="px-4 h-10 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5 text-[#FFD60A]" />
                    <span>{c.store.send}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      <BuyerQrDealModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onConfirmed={() => {
          void loadChats();
        }}
      />
    </div>
  );
}
