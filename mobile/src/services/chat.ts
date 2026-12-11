import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getAccessToken } from '@/api/client';
import { keys, useChatHistory } from '@/api/hooks';
import type { ChatMessage, ChatSendResult } from '@/api/types';
import { config } from '@/config';
import { useAuth } from '@/stores/auth';

export function useChat() {
  const queryClient = useQueryClient();
  const history = useChatHistory();
  const signedIn = useAuth((s) => s.session !== null);
  const connectionRef = useRef<HubConnection | null>(null);
  const [state, setState] = useState<HubConnectionState>(HubConnectionState.Connecting);

  useEffect(() => {
    const connection = new HubConnectionBuilder()
      .withUrl(`${config.apiUrl}/hubs/chat`, { accessTokenFactory: async () => (await getAccessToken()) ?? '' })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.None)
      .build();
    connectionRef.current = connection;

    const append = (message: ChatMessage) =>
      queryClient.setQueryData<ChatMessage[]>(keys.chat, (items = []) =>
        items.some((m) => m.id === message.id) ? items : [...items, message].slice(-200),
      );
    connection.on('message', append);
    connection.on('messageHidden', (id: string) =>
      queryClient.setQueryData<ChatMessage[]>(keys.chat, (items = []) => items.filter((m) => m.id !== id)),
    );
    connection.onreconnecting(() => setState(HubConnectionState.Reconnecting));
    connection.onreconnected(() => {
      setState(HubConnectionState.Connected);
      void queryClient.invalidateQueries({ queryKey: keys.chat });
    });
    connection.onclose(() => setState(HubConnectionState.Disconnected));

    connection
      .start()
      .then(() => setState(HubConnectionState.Connected))
      .catch(() => setState(HubConnectionState.Disconnected));

    return () => {
      connectionRef.current = null;
      void connection.stop();
    };
    // Reconnect with the new identity after signing in or out.
  }, [queryClient, signedIn]);

  const send = useCallback(async (text: string): Promise<ChatSendResult> => {
    const connection = connectionRef.current;
    if (!connection || connection.state !== HubConnectionState.Connected) return { ok: false, error: 'disconnected', message: null };
    const result = await connection.invoke<ChatSendResult>('Send', text);
    if (result.ok && result.message) {
      const message = result.message;
      queryClient.setQueryData<ChatMessage[]>(keys.chat, (items = []) =>
        items.some((m) => m.id === message.id) ? items : [...items, message],
      );
    }
    return result;
  }, [queryClient]);

  return { messages: history.data ?? [], isLoading: history.isLoading, state, send };
}
