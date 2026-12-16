'use client';
/** Archive filters live in the timeline so they survive closing and reopening the archive; a reload resets them. */
import { useRef, useState } from 'react';
import type { RecordKind } from '@/lib/btc-history/types';

export type KindFilter = 'all' | RecordKind;

export function useArchiveFilters() {
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const [topic, setTopic] = useState('');
  const [pathId, setPathId] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const scrollTopRef = useRef(0);
  const reset = () => {
    setQuery('');
    setYear('');
    setTopic('');
    setPathId('');
    setKind('all');
  };
  return {
    query,
    setQuery,
    year,
    setYear,
    topic,
    setTopic,
    pathId,
    setPathId,
    kind,
    setKind,
    scrollTopRef,
    reset,
  };
}

export type ArchiveFilters = ReturnType<typeof useArchiveFilters>;
