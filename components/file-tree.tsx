'use client';
import {
  createContext,
  use,
  useId,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import './file-tree.css';

type TreeContext = {
  isOpen: (path: string) => boolean;
  toggle: (path: string) => void;
};

const Tree = createContext<TreeContext | null>(null);
// The path of the folder a node sits in; the tree's root is ''.
const Parent = createContext('');

const NONE_OPEN: readonly string[] = [];

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/'));

function useTree() {
  const tree = use(Tree);
  if (!tree) throw new Error('Folder and File must be inside a FileTree');
  return tree;
}

/**
 * A tree of folders and files, nested as deep as you like. Folders unfold
 * and fold smoothly, and everything below moves with them. With
 * `singleOpen`, opening a folder closes its open siblings.
 *
 * Folder paths join names (or `value`s) with `/`, such as `src/components`;
 * `defaultOpen` takes these paths.
 */
export function FileTree({
  label,
  singleOpen = false,
  defaultOpen = NONE_OPEN,
  children,
}: {
  /** Names the tree's navigation for screen readers. */
  label: string;
  /** Keep at most one folder open within each folder. */
  singleOpen?: boolean;
  /** Folder paths open at first. */
  defaultOpen?: readonly string[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set(defaultOpen.map((path) => `/${path}`)),
  );
  const toggle = (path: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(path)) {
        next.delete(path);
        return next;
      }
      if (singleOpen) {
        // Open siblings close, with everything inside them; the folder's own
        // open descendants stay open for when it is shown again.
        const siblings = `${parentOf(path)}/`;
        for (const other of current)
          if (
            other.startsWith(siblings) &&
            other !== path &&
            !other.startsWith(`${path}/`)
          )
            next.delete(other);
      }
      next.add(path);
      return next;
    });
  return (
    <Tree value={{ isOpen: (path) => open.has(path), toggle }}>
      <nav className="riff-tree" aria-label={label}>
        <ul className="riff-tree-list">{children}</ul>
      </nav>
    </Tree>
  );
}

function Chevron() {
  return (
    <svg
      aria-hidden="true"
      className="riff-tree-chevron"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="riff-tree-glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {open ? (
        <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
      ) : (
        <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
      )}
    </svg>
  );
}

function FileIcon() {
  return (
    <svg
      aria-hidden="true"
      className="riff-tree-glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    </svg>
  );
}

/**
 * A folder: a row that opens and closes its contents. Its icon turns into
 * the disclosure chevron on hover and focus.
 */
export function Folder({
  name,
  value,
  icon,
  meta,
  children,
}: {
  name: ReactNode;
  /** Its segment of the folder path; defaults to `name` when it is text. */
  value?: string;
  /** Replaces the folder glyph. */
  icon?: ReactNode;
  /** Text at the row's end, such as a count. */
  meta?: ReactNode;
  children?: ReactNode;
}) {
  const tree = useTree();
  const parent = use(Parent);
  const panel = useId();
  const segment = value ?? (typeof name === 'string' ? name : panel);
  const path = `${parent}/${segment}`;
  const open = tree.isOpen(path);
  return (
    <li className="riff-tree-item">
      <button
        type="button"
        className="riff-tree-row riff-tree-folder"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => tree.toggle(path)}
      >
        <span className="riff-tree-icon">
          <span className="riff-tree-folder-glyph">
            {icon ?? <FolderIcon open={open} />}
          </span>
          <Chevron />
        </span>
        <span className="riff-tree-label">{name}</span>
        {meta !== undefined && <span className="riff-tree-meta">{meta}</span>}
      </button>
      <div
        id={panel}
        className="riff-tree-panel"
        data-open={open ? '' : undefined}
      >
        <div className="riff-tree-panel-body">
          <ul className="riff-tree-list riff-tree-nested">
            <Parent value={path}>{children}</Parent>
          </ul>
        </div>
      </div>
    </li>
  );
}

/** A file: a link when it has `href`, otherwise a button or plain row. */
export function File({
  name,
  icon,
  meta,
  href,
  current = false,
  onClick,
}: {
  name: ReactNode;
  /** Replaces the file glyph. */
  icon?: ReactNode;
  meta?: ReactNode;
  href?: string;
  /** The open file; it is highlighted and gets `aria-current`. */
  current?: boolean;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}) {
  useTree();
  const content = (
    <>
      <span className="riff-tree-icon">{icon ?? <FileIcon />}</span>
      <span className="riff-tree-label">{name}</span>
      {meta !== undefined && <span className="riff-tree-meta">{meta}</span>}
    </>
  );
  let row = <span className="riff-tree-row">{content}</span>;
  if (href)
    row = (
      <a
        href={href}
        className="riff-tree-row"
        aria-current={current ? 'page' : undefined}
        onClick={onClick}
      >
        {content}
      </a>
    );
  else if (onClick)
    row = (
      <button
        type="button"
        className="riff-tree-row"
        aria-current={current ? 'true' : undefined}
        onClick={onClick}
      >
        {content}
      </button>
    );
  return (
    <li className="riff-tree-item" data-current={current ? '' : undefined}>
      {row}
    </li>
  );
}
