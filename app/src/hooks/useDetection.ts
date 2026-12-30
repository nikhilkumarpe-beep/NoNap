import { useCallback, useEffect, useRef, useState } from 'react';

type Result = {
  state: 'UNKNOWN' | 'ALERT' | 'CAUTION' | 'DROWSY';
  ear: number;
  mar: number;
  alarm_latched: boolean;
  error?: string;
};
const empty: Result = { state: 'UNKNOWN', ear: 0, mar: 0, alarm_latched: false };
const host = process.env.EXPO_PUBLIC_BACKEND_HOST || 'localhost';
const url = process.env.EXPO_PUBLIC_DETECTION_URL || `ws://${host}:8765/detection`;

export function useDetection(active: boolean) {
  const [result, setResult] = useState<Result>(empty);
  const [isConnected, connected] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const pending = useRef(false);
  const sent = useRef(0);
  const canSend = useCallback(() => !pending.current && socket.current?.readyState === WebSocket.OPEN, []);
  const sendFrame = useCallback((frame: string) => {
    if (!canSend()) return;
    socket.current?.send(JSON.stringify({frame}));
    sent.current = Date.now();
    pending.current = true;
  }, [canSend]);

  useEffect(() => {
    if (!active) {
      connected(false);
      setResult(empty);
      return;
    }
    let disposed = false;
    let retry: ReturnType<typeof setTimeout>;
    let delay = 1000;
    function connect() {
      if (disposed) return;
      const ws = new WebSocket(url);
      socket.current = ws;
      let last = Date.now();
      const current = () => !disposed && socket.current === ws;
      ws.onopen = () => {
        if (!current()) return;
        last = Date.now();
        connected(true);
      };
      ws.onmessage = event => {
        if (!current() || !pending.current) return;
        try {
          const data = JSON.parse(event.data);
          if (!['ALERT','DROWSY','CAUTION','UNKNOWN'].includes(data.state) ||
              !Number.isFinite(data.ear) || !Number.isFinite(data.mar)) throw Error();
          last = Date.now();
          delay = 1000;
          pending.current = false;
          setResult(data);
        } catch {
          ws.close();
        }
      };
      ws.onerror = () => ws.close();
      ws.onclose = () => {
        if (!current()) return;
        socket.current = null;
        pending.current = false;
        connected(false);
        setResult(empty);
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      };
      const timer = setInterval(() => {
        if (!current()) { clearInterval(timer); return; }
        if (Date.now() - last > 2000) setResult(empty);
        if ((pending.current && Date.now() - sent.current > 2000) ||
            Date.now() - last > 10000) ws.close();
      }, 500);
    }
    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      socket.current?.close();
      socket.current = null;
      pending.current = false;
    };
  }, [active]);
  return { ...result, isConnected, sendFrame, canSend };
}
