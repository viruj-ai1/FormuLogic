import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_MAP: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export const Card: React.FC<CardProps> = ({
  interactive = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}) => (
  <div
    className={`card-surface ${
      interactive ? 'card-interactive cursor-pointer hover:border-[var(--color-primary)]' : ''
    } ${PADDING_MAP[padding]} ${className}`}
    {...rest}
  >
    {children}
  </div>
);
