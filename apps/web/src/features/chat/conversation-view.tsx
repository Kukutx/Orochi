'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AgentDto, ChatMessageDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Markdown } from '@/components/app/markdown';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { api, streamChat } from '@/lib/api';
import { catalogQueries } from '@/lib/catalogs';
import { errorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { ToolCallChip } from './tool-call-chip';
import { ToolCallConfirm } from './tool-call-confirm';

interface Draft {
  user: string;
  text: string;
  tools: { callId: string; actionKey: string; status?: string }[];
}

function lastUserMessageIs(messages: ChatMessageDto[] | undefined, text: string) {
  return [...(messages ?? [])].reverse().find((m) => m.role === 'user')?.text === text;
}

/**
 * 对话视图。conversationId 为空时是"新对话"：发送第一条消息时才创建会话（agent 为对话对象，不传就是默认助理），
 * 完成后通过 onCreated 切换地址。
 */
export function ConversationView({
  conversationId,
  agent,
  onCreated,
}: {
  conversationId: string | null;
  agent?: AgentDto;
  onCreated?: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const { can } = useSession();
  const [activeId, setActiveId] = useState(conversationId);
  const models = useQuery({ ...catalogQueries.models(), enabled: can('agents.view') });
  const provider = agent?.modelProvider ?? models.data?.defaultProvider;
  const demo = models.data?.providers.find((p) => p.name === provider)?.kind === 'demo';
  const messages = useQuery({
    queryKey: queryKeys.messages(activeId ?? 'new'),
    queryFn: ({ signal }) => api.conversations.messages(activeId!, signal),
    enabled: !!activeId,
  });
  const [input, setInput] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.data, draft]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  async function send() {
    const text = input.trim();
    if (!text || draft) {
      return;
    }

    setInput('');
    setDraft({ user: text, text: '', tools: [] });
    const controller = new AbortController();
    abortRef.current = controller;
    let id = activeId;
    let failed = false;
    try {
      if (!id) {
        id = (await api.conversations.create({ title: text.slice(0, 40), agentId: agent?.id }, controller.signal)).id;
        setActiveId(id);
      }

      for await (const event of streamChat(id, text, controller.signal)) {
        if (event.type === 'text_delta') {
          setDraft((d) => d && { ...d, text: d.text + (event.text ?? '') });
        } else if (event.type === 'tool_call') {
          setDraft((d) => d && { ...d, tools: [...d.tools, { callId: event.callId!, actionKey: event.actionKey! }] });
        } else if (event.type === 'tool_result') {
          const status = (event.data as { status?: string } | undefined)?.status;
          setDraft((d) => d && { ...d, tools: d.tools.map((t) => (t.callId === event.callId ? { ...t, status } : t)) });
        } else if (event.type === 'error') {
          failed = true;
          toast.error(event.text ?? t('chat.failed'));
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        failed = true;
        toast.error(t('chat.interrupted', { error: errorMessage(error) }));
      }
    } finally {
      if (id) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.messages(id) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.conversations });
      }

      setDraft(null);
      // 消息没能保存（例如在别处发送的上一条还在回复中）时放回输入框，用户不用重新输入。
      if (failed && !lastUserMessageIs(id ? queryClient.getQueryData<ChatMessageDto[]>(queryKeys.messages(id)) : undefined, text)) {
        setInput((current) => current || text);
      }
      // 已经离开（例如切换了空间）时不再跳回这个对话。
      if (id && !conversationId && mountedRef.current) {
        onCreated?.(id);
      }
    }
  }

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div className='flex-1 overflow-y-auto'>
        <div className='mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6'>
          {messages.isLoading ? <Skeleton className='h-20 w-full' /> : null}
          {!messages.data?.length && !messages.isLoading && !draft ? (
            <div className='text-muted-foreground py-16 text-center text-sm'>
              <p className='text-foreground mb-2 text-base font-medium'>{agent ? t('chat.greetingWith', { name: agent.name }) : t('chat.greeting')}</p>
              {agent ? <p className='mb-2'>{agent.title ? t('chat.agentTitle', { title: agent.title }) : null}{t('chat.agentHint')}</p> : null}
              {demo ? (
                <>{t('chat.demoModel')}</>
              ) : (
                <>{t('chat.tryThis')}</>
              )}
            </div>
          ) : null}
          {messages.data?.map((message) => <MessageBubble key={message.id} message={message} conversationId={activeId!} busy={!!draft} />)}
          {draft ? (
            <>
              <Bubble role='user'>{draft.user}</Bubble>
              <Bubble role='assistant'>
                {draft.tools.length ? (
                  <div className='mb-2 flex flex-wrap gap-1'>
                    {draft.tools.map((t) => (
                      <ToolCallChip key={t.callId} actionKey={t.actionKey} status={t.status} />
                    ))}
                  </div>
                ) : null}
                {draft.text ? <Markdown>{draft.text}</Markdown> : <Icons.dots className='text-muted-foreground size-4 animate-pulse' aria-label={t('chat.replying')} />}
              </Bubble>
            </>
          ) : null}
          <div ref={bottomRef} />
        </div>
      </div>
      <div className='border-t p-4'>
        <form
          className='mx-auto flex max-w-3xl items-end gap-2'
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder={t('chat.inputHint')}
            className='max-h-48 min-h-11 resize-none'
            rows={1}
          />
          {draft ? (
            <Button type='button' variant='outline' size='icon' onClick={() => abortRef.current?.abort()} aria-label={t('chat.stop')}>
              <Icons.close />
            </Button>
          ) : (
            <Button type='submit' size='icon' disabled={!input.trim()} aria-label={t('common.send')}>
              <Icons.send />
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}

function MessageBubble({ message, conversationId, busy }: { message: ChatMessageDto; conversationId: string; busy: boolean }) {
  const role = message.role === 'user' ? 'user' : 'assistant';
  return (
    <Bubble role={role}>
      {message.toolCalls.length ? (
        <div className='mb-2 flex flex-wrap gap-1'>
          {message.toolCalls.map((call) => (
            <ToolCallChip key={call.callId} actionKey={call.actionKey} status={call.status} />
          ))}
        </div>
      ) : null}
      {/* 模型的回复按 Markdown 显示；用户自己输入的内容照原样显示。 */}
      {role === 'user' ? message.text : <Markdown>{message.text}</Markdown>}
      {message.toolCalls
        .filter((call) => call.status === 'needs_confirmation')
        .map((call) => (
          <ToolCallConfirm key={call.callId} conversationId={conversationId} messageId={message.id} call={call} disabled={busy} />
        ))}
    </Bubble>
  );
}

function Bubble({ role, children }: { role: 'user' | 'assistant'; children: React.ReactNode }) {
  return (
    <div className={cn('flex', role === 'user' ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] min-w-0 rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
          role === 'user' ? 'bg-primary text-primary-foreground whitespace-pre-wrap' : 'bg-muted',
        )}
      >
        {children}
      </div>
    </div>
  );
}
