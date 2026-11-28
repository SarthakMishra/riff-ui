import type { ReactNode } from 'react';
import './steps.css';

/** Numbered steps joined by a rail, for setup guides and walkthroughs. */
export function Steps({ children }: { children: ReactNode }) {
  return <ol className="riff-steps">{children}</ol>;
}

/** One step: its title beside the number, then any content. */
export function Step({
  title,
  children,
}: {
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="riff-step">
      <p className="riff-step-title">{title}</p>
      {children && <div className="riff-step-body">{children}</div>}
    </li>
  );
}
