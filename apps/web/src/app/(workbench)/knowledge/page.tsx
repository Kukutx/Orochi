'use client';

import { Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { PageHeader } from '@/components/app/page-header';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DocumentsTab } from '@/features/knowledge/documents-tab';
import { MemoriesTab } from '@/features/knowledge/memories-tab';
import { SearchResults } from '@/features/knowledge/search-results';
import { useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function KnowledgePage() {
  return (
    <Suspense>
      <Knowledge />
    </Suspense>
  );
}

function Knowledge() {
  const { can } = useSession();
  const [filters, setFilters] = useUrlState({ q: '', tab: 'documents' });
  const query = filters.q;
  const tab = filters.tab === 'memories' && can('memory.use') ? 'memories' : 'documents';
  const [search, setSearch] = useSearchText(query, (q) => setFilters({ q }));
  const status = useQuery({ queryKey: queryKeys.knowledgeStatus, queryFn: ({ signal }) => api.knowledge.status(signal) });

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.knowledgeBase')}
        description={t('knowledge.intro')}
        actions={
          status.data ? (
            <span className='text-muted-foreground text-xs'>
              {t('knowledge.embeddingModel', { model: status.data.embeddingModel })}
              {status.data.isDemoEmbedding ? t('knowledge.offlineDemo') : null}
              {status.data.pendingEmbeddings > 0 ? t('knowledge.pendingEmbeddings', { count: status.data.pendingEmbeddings }) : null}
            </span>
          ) : null
        }
      />
      <div className='relative max-w-2xl'>
        <Icons.search className='text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2' />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('knowledge.searchHint')}
          aria-label={t('knowledge.search')}
          className='h-11 pl-9'
        />
      </div>
      {query ? (
        <SearchResults query={query} />
      ) : (
        <Tabs value={tab} onValueChange={(next) => setFilters({ tab: next })}>
          <TabsList>
            <TabsTrigger value='documents'>{t('nouns.documents')}{status.data ? ` ${status.data.documents}` : ''}</TabsTrigger>
            {can('memory.use') ? <TabsTrigger value='memories'>{t('nouns.memories')}{status.data ? ` ${status.data.memories}` : ''}</TabsTrigger> : null}
          </TabsList>
          <TabsContent value='documents' className='pt-4'>
            <DocumentsTab />
          </TabsContent>
          {can('memory.use') ? (
            <TabsContent value='memories' className='pt-4'>
              <MemoriesTab />
            </TabsContent>
          ) : null}
        </Tabs>
      )}
    </div>
  );
}
