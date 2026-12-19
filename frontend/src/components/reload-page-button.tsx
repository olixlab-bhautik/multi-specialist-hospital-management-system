"use client";

import { LoaderCircle, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";

const ReloadContext = createContext<{
  registerRetry: (retry: () => void) => () => void;
  retryCurrentError: () => boolean;
  blocked: boolean;
  setBlocked: (blocked: boolean) => void;
} | null>(null);

export function PageReloadProvider({ children }: { children: ReactNode }) {
  const currentRetry = useRef<(() => void) | null>(null);
  const [blocked, setBlocked] = useState(false);
  const registerRetry = useCallback((retry: () => void) => {
    currentRetry.current = retry;
    return () => {
      if (currentRetry.current === retry) currentRetry.current = null;
    };
  }, []);

  function retryCurrentError() {
    if (!currentRetry.current) return false;
    currentRetry.current();
    return true;
  }

  return (
    <ReloadContext
      value={{ registerRetry, retryCurrentError, blocked, setBlocked }}
    >
      {children}
    </ReloadContext>
  );
}

export function useSetPageReloadBlocked() {
  return useContext(ReloadContext)?.setBlocked;
}

// A caught route error needs Next's retry callback to reset its boundary.
export function usePageReloadRetry(retry: () => void) {
  const registerRetry = useContext(ReloadContext)?.registerRetry;
  useEffect(() => registerRetry?.(retry), [registerRetry, retry]);
}

export function ReloadPageButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const context = useContext(ReloadContext);
  const [pending, startTransition] = useTransition();
  const unavailable = disabled || pending || context?.blocked;

  function reload() {
    if (unavailable) return;
    startTransition(() => {
      if (!context?.retryCurrentError()) router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={unavailable}
        aria-label="Reload page"
        aria-busy={pending}
        onClick={reload}
      >
        {pending ? (
          <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
        ) : (
          <RotateCw aria-hidden />
        )}
        Reload
      </Button>
      <span role="status" className="sr-only">
        {pending ? "Reloading page…" : ""}
      </span>
    </>
  );
}
