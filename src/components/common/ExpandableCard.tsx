import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface ExpandableCardProps {
  header: React.ReactNode;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  defaultExpanded?: boolean;
  className?: string;
  contentClassName?: string;
  ariaLabel?: string;
}

export const ExpandableCard: React.FC<ExpandableCardProps> = ({
  header,
  headerActions,
  children,
  defaultExpanded = false,
  className = '',
  contentClassName = '',
  ariaLabel,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div
      className={`bg-surface border rounded-xl overflow-hidden transition-colors ${
        expanded ? 'border-brand-secondary-border shadow-xs' : 'border-line'
      } ${className}`}
    >
      <div className="w-full p-3.5 sm:p-4 flex items-start justify-between gap-2.5 hover:bg-app-bg transition-colors">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={ariaLabel}
          className="min-w-0 flex-1 text-left flex items-start justify-between gap-2.5 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-primary/35 rounded-lg"
        >
          <div className="min-w-0 flex-1">{header}</div>
          {!headerActions && (
            <span
              aria-hidden="true"
              className={`mt-0.5 p-1 rounded-lg text-ink-muted shrink-0 transition-transform duration-200 ${
                expanded ? 'rotate-180 text-brand-secondary bg-brand-secondary-soft' : ''
              }`}
            >
              <ChevronDown className="w-4 h-4" />
            </span>
          )}
        </button>

        {headerActions && (
          <div
            className="flex items-center gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {headerActions}
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              aria-label={ariaLabel}
              className={`p-1.5 rounded-lg text-ink-muted hover:bg-app-bg shrink-0 transition-transform duration-200 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-primary/35 ${
                expanded ? 'rotate-180 text-brand-secondary bg-brand-secondary-soft' : ''
              }`}
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div
            onClick={(e) => e.stopPropagation()}
            className={`px-4 pb-4 pt-3 border-t border-line/70 space-y-3.5 text-xs ${contentClassName}`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
