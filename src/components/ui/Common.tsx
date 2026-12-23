import React, { useState } from 'react';
import { Scissors, X } from 'lucide-react';
import { OrderStage } from '../../types/atelier';

export const Avatar: React.FC<{
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ src, name, size = 'sm', className = '' }) => {
  const [errored, setErrored] = useState(false);

  const dims: Record<string, string> = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-16 h-16 text-lg',
  };

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase())
    .slice(0, 2)
    .join('');

  if (!src || errored) {
    return (
      <div
        className={`${dims[size]} rounded-full bg-primary-container text-white flex items-center justify-center font-semibold shrink-0 select-none ${className}`}
        aria-label={name}
      >
        {initials || 'SP'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={`${dims[size]} rounded-full object-cover shrink-0 bg-surface-container ${className}`}
    />
  );
};

export const DesignImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`w-full h-full bg-surface-container-low flex flex-col items-center justify-center gap-1.5 text-on-surface-variant p-3 text-center ${className}`}
      >
        <Scissors className="w-5 h-5 opacity-60" />
        <span className="text-xs font-medium truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};

export const StageLabel: React.FC<{ stage: OrderStage | 'Delayed' }> = ({ stage }) => {
  const styles: Record<string, string> = {
    Measured: 'bg-primary-fixed text-on-primary-fixed',
    Cutting: 'bg-tertiary-fixed text-on-tertiary-fixed',
    Stitching: 'bg-secondary-container text-on-secondary-container',
    'Fitting & Alteration': 'bg-secondary-container text-on-secondary-container',
    'Quality Check': 'bg-tertiary-fixed text-on-tertiary-fixed',
    Ready: 'bg-tertiary-fixed-dim/30 text-tertiary dark:text-tertiary-fixed',
    Delivered: 'bg-surface-container-high text-on-surface-variant',
    Cancelled: 'bg-error-container text-on-error-container',
    Delayed: 'bg-error-container text-on-error-container',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap ${
        styles[stage] || 'bg-surface-container text-on-surface-variant'
      }`}
    >
      {stage}
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', children }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-surface-container-lowest border border-outline-variant rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]`}
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-outline-variant bg-surface-container-low">
          <div>
            <h3 className="text-lg font-semibold text-on-surface">{title}</h3>
            {subtitle && <p className="text-xs text-on-surface-variant mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
};
