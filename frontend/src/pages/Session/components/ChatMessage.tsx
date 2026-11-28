export interface ChatMessageData {
  id: string;
  type: 'user' | 'ai';
  text: string;
}

export default function ChatMessage({ message }: { message: ChatMessageData }) {
  const isUser = message.type === 'user';
  return (
    <div className={isUser ? 'flex justify-end' : 'flex'}>
      <div
        className={[
          'max-w-md rounded-2xl border border-neutral-300 px-4 py-3 text-neutral-700',
          isUser ? 'rounded-tr-sm bg-neutral-100' : 'rounded-tl-sm bg-white',
        ].join(' ')}
      >
        <p className="text-sm leading-relaxed">{message.text}</p>
      </div>
    </div>
  );
}
