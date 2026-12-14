'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Evidence } from '@/lib/dashboard/evidence';

const Ctx = createContext<Record<string, Evidence>>({});

export function EvidenceProvider({ evidence, children }: { evidence: Record<string, Evidence>; children: ReactNode }) {
  return <Ctx.Provider value={evidence}>{children}</Ctx.Provider>;
}

export const useEvidence = () => useContext(Ctx);
