'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { useAIStore } from '@/lib/store/useAIStore';
import { cn } from '@/lib/utils/cn';

export function AIButton() {
  const { isOpen, toggle, hasUnread } = useAIStore();

  return (
    <motion.button
      onClick={toggle}
      className={cn(
        'fixed bottom-6 right-6 z-40',
        'w-12 h-12 rounded-full shadow-lg',
        'flex items-center justify-center',
        'transition-colors duration-200',
        isOpen
          ? 'bg-gray-700 hover:bg-gray-600'
          : 'bg-emerald-500 hover:bg-emerald-400'
      )}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      aria-label="Toggle AI Assistant"
    >
      <AnimatePresence mode="wait">
        {isOpen ? (
          <motion.div
            key="close"
            initial={{ rotate: -90, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            exit={{ rotate: 90, opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <X className="h-5 w-5 text-gray-200" />
          </motion.div>
        ) : (
          <motion.div
            key="open"
            initial={{ rotate: 90, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            exit={{ rotate: -90, opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <Sparkles className="h-5 w-5 text-white" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unread indicator */}
      <AnimatePresence>
        {hasUnread && !isOpen && (
          <motion.span
            className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-red-500 rounded-full border-2 border-gray-950"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
          />
        )}
      </AnimatePresence>
    </motion.button>
  );
}
