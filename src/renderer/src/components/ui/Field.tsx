import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '../../lib/cn';

const CONTROL =
  'min-w-0 rounded-lg border border-line bg-canvas px-2.5 text-[13px] text-ink transition-colors placeholder:text-faint hover:border-line-strong aria-invalid:border-danger disabled:opacity-50';

/**
 * Applies the default width and height only when the caller has not chosen one. Two utilities for
 * the same property would otherwise be resolved by stylesheet order, not by the caller.
 */
function sized(className = '', height?: string) {
  const own = className.split(' ');
  return cn(
    CONTROL,
    !own.some((name) => name.startsWith('w-')) && 'w-full',
    height && !own.some((name) => name.startsWith('h-')) && height,
    className,
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input className={sized(className, 'h-8')} {...props} />;
}

export function TextArea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea className={cn(sized(className), 'resize-y py-2')} {...props} />;
}

export function Select({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> }) {
  return <select className={cn(sized(className, 'h-8'), 'pr-1')} {...props} />;
}

interface ControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

/** A labelled control with its validation message connected for assistive technology. */
export function Field({
  label,
  error,
  className,
  children,
}: {
  label: string;
  error?: string | undefined;
  className?: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {label}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error && errorId })}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
