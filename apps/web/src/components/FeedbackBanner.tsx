'use client';

export interface FeedbackMessage {
  kind: 'ok' | 'err';
  text: string;
}

export function FeedbackBanner({ feedback }: { feedback: FeedbackMessage | null }) {
  if (!feedback) return null;

  return (
    <div
      className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
        feedback.kind === 'ok'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-red-200 bg-red-50 text-red-700'
      }`}
    >
      {feedback.text}
    </div>
  );
}
