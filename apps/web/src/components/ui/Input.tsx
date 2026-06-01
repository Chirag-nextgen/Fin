'use client';

import React from 'react';
import { cn } from '@/lib/utils/cn';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  inputPrefix?: React.ReactNode;
  suffix?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, inputPrefix, suffix, containerClassName, className, id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');

    return (
      <div className={cn('flex flex-col gap-1.5', containerClassName)}>
        {label && (
          <label htmlFor={inputId} className="text-sm font-medium text-gray-300">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {inputPrefix && (
            <div className="absolute left-3 text-gray-500 flex items-center">{inputPrefix}</div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              'w-full bg-gray-800 border rounded-lg px-3 py-2.5 text-sm text-gray-100',
              'placeholder-gray-500 transition-colors duration-150',
              'focus:outline-none focus:ring-2 focus:ring-emerald-500/40',
              error
                ? 'border-red-500 focus:border-red-500'
                : 'border-gray-700 focus:border-emerald-500',
              inputPrefix && 'pl-9',
              suffix && 'pr-9',
              className
            )}
            {...props}
          />
          {suffix && (
            <div className="absolute right-3 text-gray-500 flex items-center">{suffix}</div>
          )}
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}
        {hint && !error && <p className="text-xs text-gray-500">{hint}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
