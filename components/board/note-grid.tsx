'use client';

import { AnimatePresence, LayoutGroup } from 'motion/react';
import { useState } from 'react';
import type { Note } from '@/lib/dashboard/notes';
import { NoteDrawer } from './note-drawer';
import { StickyNote } from './sticky-note';

/** a loose wall of sticky notes that zoom open on click */
export function NoteGrid({ notes }: { notes: Note[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = notes.find((n) => n.id === openId) ?? null;
  return (
    <LayoutGroup>
      <div className="grid gap-6 pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <AnimatePresence mode="popLayout">
          {notes.map((n) =>
            n.id === openId ? (
              <div key={n.id} className="h-40 rounded-[3px] border-2 border-dashed border-black/10" />
            ) : (
              <StickyNote key={n.id} note={n} onOpen={() => setOpenId(n.id)} />
            ),
          )}
        </AnimatePresence>
      </div>
      <NoteDrawer note={open} onClose={() => setOpenId(null)} />
    </LayoutGroup>
  );
}
