"use client";
import { useState } from "react";

export default function CopyButton({ text, label, done, failed, name }: { text: string; label: string; done: string; failed: string; name?: string }) {
  const [says, setSays] = useState(label);
  return (
    <button
      type="button"
      className="btn"
      aria-label={name && says === label ? `${label}: ${name}` : undefined}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setSays(done);
        } catch {
          setSays(failed);
        }
        setTimeout(() => setSays(label), 1800);
      }}
    >
      <span aria-live="polite">{says}</span>
    </button>
  );
}
