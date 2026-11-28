export interface ChatMessageData {
  id: string;
  type: 'user' | 'ai';
  text: string;
  /** Still being spoken: the transcript so far, not a finished turn. */
  live?: boolean;
}

interface ChatMessageProps {
  message: ChatMessageData;
  /** Label above the patient's bubbles. */
  patientName: string;
}

export default function ChatMessage({ message, patientName }: ChatMessageProps) {
  if (message.type === 'user') {
    return (
      <div className="flex justify-end">
        <p
          className={`bg-vip-blue max-w-lg rounded-lg px-4 py-3 text-base leading-relaxed ${message.live ? 'opacity-70' : ''}`}
        >
          {message.text}
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className={`mb-1 ml-1 text-xs ${message.live ? 'text-vip-mint' : 'text-vip-muted'}`}>
        {patientName}
        {message.live && ' · speaking'}
      </p>
      <p
        className={`bg-vip-lilac text-vip-ink inline-block max-w-lg rounded-lg px-4 py-3 text-base leading-relaxed ${message.live ? 'ring-vip-mint ring-2' : ''}`}
      >
        {message.text}
      </p>
    </div>
  );
}
