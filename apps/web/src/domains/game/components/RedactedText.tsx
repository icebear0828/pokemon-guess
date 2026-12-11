import { splitRedactedSegments } from '../model/stagePresentation';

interface RedactedTextProps {
  readonly text: string;
  readonly className?: string;
  readonly as?: 'p' | 'span';
}

export function RedactedText({ text, className = '', as = 'p' }: RedactedTextProps) {
  const segments = splitRedactedSegments(text);
  const content = segments.map((segment, index) => {
    if (segment.redacted) {
      return (
        <span
          key={`${index}-${segment.text.length}`}
          className="mx-0.5 inline-block rounded-[3px] px-1.5 py-0.5 font-mono text-[0.88em] font-black tracking-widest"
          style={{
            backgroundColor: 'var(--redacted-bg)',
            color: 'var(--redacted-fg)',
          }}
          title="档案已涂黑脱敏"
        >
          {segment.text}
        </span>
      );
    }
    return <span key={index}>{segment.text}</span>;
  });

  if (as === 'span') {
    return <span className={className}>{content}</span>;
  }

  return <p className={className}>{content}</p>;
}
