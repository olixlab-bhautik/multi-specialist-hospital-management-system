"use client";

import { CircleCheck, X } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const FeedbackContext = createContext<(text: string) => void>(() => {});
export const useFeedback = () => useContext(FeedbackContext);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ text: string }>();
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(undefined), 4000);
    return () => clearTimeout(timeout);
  }, [notice]);

  return (
    <FeedbackContext value={(text) => setNotice({ text })}>
      {children}
      {notice && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-[90vw] items-center gap-3 rounded-xl border bg-card p-4 text-sm shadow-lg"
        >
          <CircleCheck className="size-5 text-primary" />
          {notice.text}
          <button aria-label="Dismiss" onClick={() => setNotice(undefined)}>
            <X className="size-4" />
          </button>
        </div>
      )}
    </FeedbackContext>
  );
}
