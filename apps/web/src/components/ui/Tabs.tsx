'use client';

import React from 'react';
import * as RadixTabs from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils/cn';

interface TabItem {
  value: string;
  label: React.ReactNode;
  content: React.ReactNode;
  disabled?: boolean;
}

interface TabsProps {
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  tabs: TabItem[];
  className?: string;
  listClassName?: string;
  variant?: 'underline' | 'pills';
}

export function Tabs({
  defaultValue,
  value,
  onValueChange,
  tabs,
  className,
  listClassName,
  variant = 'underline',
}: TabsProps) {
  return (
    <RadixTabs.Root
      defaultValue={defaultValue ?? tabs[0]?.value}
      value={value}
      onValueChange={onValueChange}
      className={cn('flex flex-col', className)}
    >
      <RadixTabs.List
        className={cn(
          variant === 'underline' &&
            'flex border-b border-gray-800 gap-1',
          variant === 'pills' &&
            'flex bg-gray-800 rounded-lg p-1 gap-1',
          listClassName
        )}
      >
        {tabs.map((tab) => (
          <RadixTabs.Trigger
            key={tab.value}
            value={tab.value}
            disabled={tab.disabled}
            className={cn(
              'text-sm font-medium transition-all duration-150 disabled:opacity-50',
              variant === 'underline' &&
                'px-4 py-2.5 text-gray-400 hover:text-gray-200 border-b-2 border-transparent -mb-px data-[state=active]:border-emerald-400 data-[state=active]:text-emerald-400',
              variant === 'pills' &&
                'flex-1 px-3 py-1.5 text-gray-400 rounded-md data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 hover:text-gray-200',
              'focus:outline-none'
            )}
          >
            {tab.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {tabs.map((tab) => (
        <RadixTabs.Content key={tab.value} value={tab.value} className="flex-1 focus:outline-none">
          {tab.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}

// Simple tab list for use without content
export function TabList({
  tabs,
  value,
  onValueChange,
  className,
  variant = 'underline',
}: {
  tabs: { value: string; label: React.ReactNode }[];
  value?: string;
  onValueChange?: (v: string) => void;
  className?: string;
  variant?: 'underline' | 'pills';
}) {
  return (
    <div
      className={cn(
        variant === 'underline' && 'flex border-b border-gray-800',
        variant === 'pills' && 'flex bg-gray-800 rounded-lg p-1 gap-1',
        className
      )}
    >
      {tabs.map((tab) => (
        <button
          key={tab.value}
          onClick={() => onValueChange?.(tab.value)}
          className={cn(
            'text-sm font-medium transition-all duration-150',
            variant === 'underline' &&
              cn(
                'px-4 py-2.5 border-b-2 -mb-px',
                value === tab.value
                  ? 'border-emerald-400 text-emerald-400'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              ),
            variant === 'pills' &&
              cn(
                'flex-1 px-3 py-1.5 rounded-md',
                value === tab.value
                  ? 'bg-gray-700 text-gray-100'
                  : 'text-gray-400 hover:text-gray-200'
              )
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
