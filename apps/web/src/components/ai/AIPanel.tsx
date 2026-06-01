'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { X, Send, Loader2, Bot, User, ChevronDown, Sparkles, Wrench } from 'lucide-react';
import { useAIStore } from '@/lib/store/useAIStore';
import { streamChat } from '@/lib/api/ai';
import { AIStreamChunk, ChatMessage } from '@fin/shared';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/components/ui/Button';
import { formatRelativeTime } from '@/lib/utils/format';

const QUICK_PROMPTS = [
  { label: 'Review my portfolio', prompt: 'Review my current portfolio positions and give me actionable insights.' },
  { label: "What's moving today?", prompt: "What are the top market movers today and what's driving them?" },
  { label: 'Risk assessment', prompt: 'Analyze the risk profile of my current portfolio.' },
  { label: 'Best opportunities', prompt: 'What are the best trading opportunities right now based on technicals?' },
];

interface ToolCallIndicatorProps {
  toolName: string;
}

function ToolCallIndicator({ toolName }: ToolCallIndicatorProps) {
  const labels: Record<string, string> = {
    get_portfolio: 'Checking portfolio...',
    get_positions: 'Reading positions...',
    get_quote: 'Fetching price data...',
    get_market_data: 'Getting market data...',
    get_indicators: 'Computing indicators...',
    get_news: 'Reading news...',
    get_orders: 'Reviewing orders...',
    analyze_symbol: 'Analyzing symbol...',
  };

  return (
    <div className="flex items-center gap-2 py-1.5 px-3 bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-xs text-indigo-300">
      <Wrench className="h-3 w-3 animate-pulse" />
      <span>{labels[toolName] ?? `Using ${toolName}...`}</span>
    </div>
  );
}

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
}

function MessageBubble({ message, isStreaming }: MessageBubbleProps) {
  const isUser = message.role === 'user';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('flex gap-3', isUser && 'flex-row-reverse')}
    >
      <div
        className={cn(
          'w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5',
          isUser ? 'bg-indigo-500/20' : 'bg-emerald-500/20'
        )}
      >
        {isUser ? (
          <User className="h-3.5 w-3.5 text-indigo-400" />
        ) : (
          <Bot className="h-3.5 w-3.5 text-emerald-400" />
        )}
      </div>

      <div className={cn('flex flex-col gap-1 max-w-[85%]', isUser && 'items-end')}>
        {/* Tool calls */}
        {message.toolCalls?.map((tc, i) => (
          <ToolCallIndicator key={i} toolName={tc.name} />
        ))}

        {/* Content */}
        {message.content && (
          <div
            className={cn(
              'rounded-2xl px-3.5 py-2.5 text-sm',
              isUser
                ? 'bg-indigo-500/20 text-gray-100 rounded-tr-sm'
                : 'bg-gray-800 text-gray-200 rounded-tl-sm'
            )}
          >
            {isUser ? (
              <p>{message.content}</p>
            ) : (
              <div className="prose prose-invert prose-sm max-w-none">
                <ReactMarkdown
                  components={{
                    p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                    ul: ({ children }) => <ul className="list-disc pl-4 mb-2 space-y-1">{children}</ul>,
                    ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 space-y-1">{children}</ol>,
                    li: ({ children }) => <li className="text-gray-300">{children}</li>,
                    strong: ({ children }) => <strong className="text-gray-100 font-semibold">{children}</strong>,
                    code: ({ children }) => (
                      <code className="bg-gray-700 px-1 py-0.5 rounded text-emerald-300 text-xs font-mono">
                        {children}
                      </code>
                    ),
                    h3: ({ children }) => <h3 className="text-sm font-semibold text-gray-100 mt-3 mb-1">{children}</h3>,
                  }}
                >
                  {message.content}
                </ReactMarkdown>
                {isStreaming && (
                  <span className="inline-block w-1.5 h-4 bg-emerald-400 ml-0.5 animate-pulse rounded-sm" />
                )}
              </div>
            )}
          </div>
        )}

        <span className="text-[10px] text-gray-600 px-1">
          {formatRelativeTime(message.timestamp)}
        </span>
      </div>
    </motion.div>
  );
}

export function AIPanel() {
  const {
    isOpen,
    close,
    messages,
    isStreaming,
    currentSymbol,
    sessionId,
    setSessionId,
    addMessage,
    appendToLastMessage,
    setStreaming,
    markRead,
  } = useAIStore();

  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) {
      markRead();
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isOpen, markRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isStreaming) return;

      const userMessage: ChatMessage = {
        id: Date.now().toString(),
        role: 'user',
        content: text.trim(),
        timestamp: new Date().toISOString(),
      };

      addMessage(userMessage);
      setInput('');
      setStreaming(true);

      // Add placeholder assistant message
      const assistantPlaceholder: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
      };
      addMessage(assistantPlaceholder);

      try {
        await streamChat({
          sessionId: sessionId ?? undefined,
          message: text.trim(),
          context: { symbol: currentSymbol ?? undefined },
          onChunk: (chunk: AIStreamChunk) => {
            if (chunk.type === 'text' && chunk.content) {
              appendToLastMessage(chunk.content);
            }
          },
          onDone: (newSessionId: string) => {
            setSessionId(newSessionId);
            setStreaming(false);
          },
          onError: (error: string) => {
            appendToLastMessage(`\n\n*Error: ${error}*`);
            setStreaming(false);
          },
        });
      } catch (err) {
        appendToLastMessage('\n\n*Connection error. Please try again.*');
        setStreaming(false);
      }
    },
    [isStreaming, sessionId, currentSymbol, addMessage, appendToLastMessage, setSessionId, setStreaming]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    const fullPrompt = currentSymbol
      ? prompt.replace('[symbol]', currentSymbol).replace('[indicator]', 'RSI')
      : prompt;
    sendMessage(fullPrompt);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 bg-black/20 z-40 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
          />

          {/* Panel */}
          <motion.div
            className="fixed right-0 top-0 bottom-0 w-full max-w-sm bg-gray-950 border-l border-gray-800 z-50 flex flex-col shadow-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          >
            {/* Header */}
            <div className="ai-gradient px-4 py-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                </div>
                <div>
                  <span className="text-sm font-semibold gradient-text">Fin AI</span>
                  {currentSymbol && (
                    <span className="ml-2 text-xs bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full">
                      {currentSymbol}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={close}
                className="p-1.5 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-gray-800 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center">
                    <Bot className="h-6 w-6 text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-300">Fin AI Analyst</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Ask me about your portfolio, market analysis, or trading strategies.
                    </p>
                  </div>

                  {/* Quick prompts */}
                  <div className="w-full space-y-2">
                    {QUICK_PROMPTS.map((qp, i) => (
                      <button
                        key={i}
                        onClick={() => handleQuickPrompt(qp.prompt)}
                        className="w-full text-left px-3 py-2 bg-gray-900 border border-gray-800 rounded-lg text-xs text-gray-400 hover:text-gray-200 hover:border-gray-700 transition-colors"
                      >
                        {qp.label}
                      </button>
                    ))}
                    {currentSymbol && (
                      <button
                        onClick={() => sendMessage(`Analyze ${currentSymbol} - give me technical analysis, key levels, and your outlook.`)}
                        className="w-full text-left px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                      >
                        Analyze {currentSymbol}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((msg, i) => (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      isStreaming={isStreaming && i === messages.length - 1 && msg.role === 'assistant'}
                    />
                  ))}
                  {isStreaming && messages[messages.length - 1]?.content === '' && (
                    <div className="flex gap-3">
                      <div className="w-7 h-7 rounded-full bg-emerald-500/20 flex items-center justify-center">
                        <Bot className="h-3.5 w-3.5 text-emerald-400" />
                      </div>
                      <div className="flex items-center gap-1 px-3.5 py-2.5 bg-gray-800 rounded-2xl rounded-tl-sm">
                        <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Quick prompts when messages exist */}
            {messages.length > 0 && !isStreaming && (
              <div className="px-4 pb-2 flex gap-2 overflow-x-auto scrollbar-hide">
                {currentSymbol && (
                  <button
                    onClick={() => sendMessage(`Analyze ${currentSymbol}`)}
                    className="shrink-0 text-xs px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                  >
                    Analyze {currentSymbol}
                  </button>
                )}
                <button
                  onClick={() => sendMessage("What's the market doing today?")}
                  className="shrink-0 text-xs px-3 py-1.5 bg-gray-800 border border-gray-700 rounded-full text-gray-400 hover:text-gray-200 transition-colors"
                >
                  Market today
                </button>
                <button
                  onClick={() => sendMessage('Review my portfolio risk')}
                  className="shrink-0 text-xs px-3 py-1.5 bg-gray-800 border border-gray-700 rounded-full text-gray-400 hover:text-gray-200 transition-colors"
                >
                  Portfolio risk
                </button>
              </div>
            )}

            {/* Input */}
            <div className="px-4 pb-4 shrink-0 border-t border-gray-800 pt-3">
              <div className="flex gap-2 items-end">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about markets, portfolio, strategies..."
                  rows={2}
                  disabled={isStreaming}
                  className={cn(
                    'flex-1 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5',
                    'text-sm text-gray-100 placeholder-gray-500 resize-none',
                    'focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40',
                    'disabled:opacity-50 transition-colors'
                  )}
                />
                <Button
                  size="md"
                  variant="primary"
                  disabled={!input.trim() || isStreaming}
                  loading={isStreaming}
                  onClick={() => sendMessage(input)}
                  icon={<Send className="h-4 w-4" />}
                  className="shrink-0 mb-0.5"
                />
              </div>
              <p className="text-[10px] text-gray-600 text-center mt-2">
                AI may be inaccurate. Not financial advice.
              </p>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
