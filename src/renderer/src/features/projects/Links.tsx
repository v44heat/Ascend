import { ExternalLink, FileText, FolderOpen, Globe, Plus, X } from 'lucide-react';
import { useState } from 'react';
import {
  PROJECT_LIMITS,
  linkTargetProblem,
  type Link,
  type LinkInput,
  type LinkKind,
} from '../../../../shared/projects';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Field';
import { IconButton } from '../../components/ui/IconButton';
import { errorMessage, unwrap } from '../../lib/api';
import { useToasts } from '../../stores/toasts';

/** What to show for a link: its label, or the address when it has none. */
export const linkTitle = (link: Pick<LinkInput, 'label' | 'target'>) => link.label || link.target;

/** Saved links on a project or milestone. A web link opens in the browser, a file in its folder. */
export function LinkList({ links }: { links: Link[] }) {
  const open = async (link: Link) => {
    try {
      await unwrap(window.ascend.links.open(link.id));
    } catch (error) {
      useToasts.getState().push({
        tone: 'error',
        title: link.kind === 'web' ? 'Link not opened' : 'File not shown',
        detail: errorMessage(error),
      });
    }
  };
  if (links.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {links.map((link) => {
        const Icon = link.kind === 'web' ? Globe : FileText;
        const Action = link.kind === 'web' ? ExternalLink : FolderOpen;
        return (
          <li key={link.id}>
            <button
              type="button"
              onClick={() => void open(link)}
              title={link.target}
              aria-label={`${link.kind === 'web' ? 'Open' : 'Show in folder'}: ${linkTitle(link)}`}
              className="group flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-left text-[13px] hover:bg-raised"
            >
              <Icon size={14} className="shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{linkTitle(link)}</span>
              <Action size={13} className="shrink-0 text-faint group-hover:text-ink" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Edits a list of links: web addresses and references to files on this computer. */
export function LinksEditor({
  links,
  onChange,
}: {
  links: LinkInput[];
  onChange: (links: LinkInput[]) => void;
}) {
  const [kind, setKind] = useState<LinkKind>('web');
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const add = () => {
    const value = target.trim();
    if (!value) return setProblem('Enter an address or path.');
    const reason = linkTargetProblem(kind, value);
    if (reason) return setProblem(reason);
    if (links.length >= PROJECT_LIMITS.links) {
      return setProblem(`Up to ${PROJECT_LIMITS.links} links are allowed.`);
    }
    onChange([...links, { kind, label: label.trim(), target: value }]);
    setLabel('');
    setTarget('');
    setProblem(null);
  };

  const browse = async () => {
    try {
      const path = await unwrap(window.ascend.links.chooseFile());
      if (path) {
        setTarget(path);
        setProblem(null);
      }
    } catch (error) {
      setProblem(errorMessage(error));
    }
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-xs font-medium text-muted">Links and files</legend>
      {links.length > 0 && (
        <ul className="flex flex-col gap-1">
          {links.map((link, index) => (
            <li
              key={link.id ?? `${link.kind}:${link.target}:${index}`}
              className="flex items-center gap-2 rounded-lg bg-raised px-2.5 py-1 text-[13px]"
            >
              {link.kind === 'web' ? (
                <Globe size={13} className="shrink-0 text-muted" aria-hidden />
              ) : (
                <FileText size={13} className="shrink-0 text-muted" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate" title={link.target}>
                {linkTitle(link)}
              </span>
              <IconButton
                label={`Remove link ${linkTitle(link)}`}
                icon={X}
                onClick={() => onChange(links.filter((_, position) => position !== index))}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <Select
          aria-label="Link type"
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as LinkKind);
            setProblem(null);
          }}
          className="w-28 shrink-0"
        >
          <option value="web">Web</option>
          <option value="file">File</option>
        </Select>
        <Input
          aria-label="Link label"
          placeholder="Label (optional)"
          value={label}
          maxLength={PROJECT_LIMITS.label}
          onChange={(event) => setLabel(event.target.value)}
          className="w-40 shrink-0"
        />
        <Input
          aria-label="Link address or path"
          placeholder={kind === 'web' ? 'https://example.com' : 'C:\\Documents\\plan.docx'}
          value={target}
          maxLength={PROJECT_LIMITS.target}
          onChange={(event) => setTarget(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.ctrlKey) return;
            event.preventDefault();
            add();
          }}
          className="min-w-40 flex-1"
        />
        {kind === 'file' && <Button onClick={() => void browse()}>Browse</Button>}
        <Button onClick={add}>
          <Plus size={14} aria-hidden />
          Add link
        </Button>
      </div>
      {problem && (
        <p role="alert" className="text-xs text-danger">
          {problem}
        </p>
      )}
    </fieldset>
  );
}
