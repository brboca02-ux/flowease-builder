import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';

export interface LocalDraft {
  id: string;
  setup: any;
  created_at: string;
  is_local: boolean;
}

const STORAGE_KEY = 'autoflow_visitor_drafts';

export function useLocalDrafts() {
  const { isAnonymous, user } = useAuth();
  const [localDrafts, setLocalDrafts] = useState<LocalDraft[]>([]);

  // Load from localStorage on init
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        setLocalDrafts(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse local drafts", e);
      }
    }
  }, []);

  // Persist to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(localDrafts));
  }, [localDrafts]);

  const saveLocalDraft = (setup: any) => {
    if (!isAnonymous) return null;
    
    const newDraft: LocalDraft = {
      id: `local-${crypto.randomUUID()}`,
      setup,
      created_at: new Date().toISOString(),
      is_local: true
    };
    
    setLocalDrafts(prev => [newDraft, ...prev]);
    return newDraft;
  };

  const removeLocalDraft = (id: string) => {
    setLocalDrafts(prev => prev.filter(d => d.id !== id));
  };

  const clearLocalDrafts = () => {
    setLocalDrafts([]);
    localStorage.removeItem(STORAGE_KEY);
  };

  return {
    localDrafts,
    saveLocalDraft,
    removeLocalDraft,
    clearLocalDrafts,
    isVisitor: isAnonymous
  };
}
