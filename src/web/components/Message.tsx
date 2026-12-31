import { useEffect, useRef } from "react";

// The button that caused the message is often gone once the list reloads, so keyboard
// focus moves here instead of being lost.
export function Message({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  useEffect(() => paragraph.current?.focus({ preventScroll: true }), [text]);

  return (
    <div className="message" role="status">
      {text && (
        <>
          <p ref={paragraph} tabIndex={-1}>
            {text}
          </p>
          <button type="button" onClick={onDismiss}>
            Dismiss
          </button>
        </>
      )}
    </div>
  );
}
