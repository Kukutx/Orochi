'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { useConfirm } from '@/components/app/confirm-provider';
import { EmptyState } from '@/components/app/empty-state';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { DocumentFormDialog, emptyDraft, type DocumentDraft } from './document-form-dialog';

// 与后端解析器支持的扩展名一致；老版 Office 格式（.doc 等）由后端提示另存为新格式。
const ACCEPTED = '.pdf,.docx,.xlsx,.pptx,.md,.markdown,.txt,.text,.csv,.tsv,.json,.log,.xml,.yaml,.yml,.html,.htm';
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** 页数在不同格式里的含义。 */
/** How the length of a file is told, by its format. */
const lengthOf: Record<string, (count: number) => string> = {
  PDF: (count) => t('knowledge.pages', { count }),
  Excel: (count) => t('knowledge.sheets', { count }),
  PowerPoint: (count) => t('knowledge.slides', { count }),
};

export function DocumentsTab() {
  const { can } = useSession();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const manage = can('knowledge.manage');
  const fileInput = useRef<HTMLInputElement>(null);
  // 筛选条件记在地址里（doc），从文档详情返回时保持不变。
  const [{ doc: term }, setFilters] = useUrlState({ doc: '' });
  const [filter, setFilter] = useSearchText(term, (doc) => setFilters({ doc }));
  const [draft, setDraft] = useState<DocumentDraft | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const documents = useQuery({
    queryKey: queryKeys.knowledgeDocuments(term),
    queryFn: ({ signal }) => api.knowledge.listDocuments(term || undefined, signal),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.knowledge.deleteDocument(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['knowledge'] }),
  });
  // 文件交给后端提取正文（PDF、Word、Excel、PowerPoint、网页、文本），确认后再保存成文档。
  const extract = useMutation({
    mutationFn: (file: File) => api.knowledge.extractFile({ data: file, fileName: file.name }),
    onSuccess: (result) => {
      const length = result.pages ? lengthOf[result.format]?.(result.pages) : undefined;
      setDraft({
        title: result.title,
        content: result.content,
        fileName: result.fileName,
        tags: [],
        source: t('knowledge.extracted', { file: result.fileName, format: [result.format, length].filter(Boolean).join(t('common.listSeparator')) }),
        warnings: result.warnings,
      });
    },
  });

  function upload(file: File) {
    setUploadError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(t('knowledge.tooLarge'));
      return;
    }

    extract.mutate(file);
  }

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('knowledge.filterHint')} className='w-56' aria-label={t('knowledge.filter')} />
        {manage ? (
          <div className='flex gap-2'>
            <input
              ref={fileInput}
              type='file'
              accept={ACCEPTED}
              className='hidden'
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  upload(file);
                }
              }}
            />
            <Button variant='outline' disabled={extract.isPending} onClick={() => fileInput.current?.click()}>
              {extract.isPending ? <Icons.spinner className='animate-spin' /> : <Icons.upload />}
              {extract.isPending ? t('crm.importReading') : t('knowledge.upload')}
            </Button>
            <Button onClick={() => setDraft(emptyDraft)}>
              <Icons.add />
              {t('knowledge.newDocument')}
            </Button>
          </div>
        ) : null}
      </div>
      {uploadError ? <p className='text-destructive text-sm'>{uploadError}</p> : null}
      {documents.isPending ? (
        <Skeleton className='h-40 w-full' />
      ) : documents.isError && !documents.data ? (
        <ErrorState query={documents} />
      ) : documents.data?.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('common.title')}</TableHead>
              <TableHead>{t('nouns.tag')}</TableHead>
              <TableHead>{t('knowledge.passagesColumn')}</TableHead>
              <TableHead>{t('common.createdByColumn')}</TableHead>
              <TableHead>{t('common.updatedAt')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {documents.data.map((d) => (
              <TableRow key={d.id}>
                <TableCell className='max-w-80'>
                  <Link href={`/knowledge/view?id=${d.id}`} className='font-medium hover:underline'>
                    {d.title}
                  </Link>
                  {d.fileName ? <div className='text-muted-foreground truncate text-xs'>{d.fileName}</div> : null}
                </TableCell>
                <TableCell className='space-x-1'>
                  {d.tags.map((t) => (
                    <Badge key={t} variant='secondary'>
                      {t}
                    </Badge>
                  ))}
                </TableCell>
                <TableCell className='text-muted-foreground text-sm'>
                  {d.chunkCount}
                  {d.embeddedChunkCount < d.chunkCount ? <span className='ml-1 text-xs'>{t('knowledge.indexingProgress', { done: d.embeddedChunkCount, total: d.chunkCount })}</span> : null}
                </TableCell>
                <TableCell className='text-sm'>{d.createdBy.name}</TableCell>
                <TableCell className='text-muted-foreground text-sm'>{formatTime(d.updatedAt)}</TableCell>
                <TableCell className='text-right'>
                  {manage ? (
                    <Button
                      size='sm'
                      variant='ghost'
                      disabled={remove.isPending}
                      aria-label={t('knowledge.deleteItem', { title: d.title })}
                      onClick={() => void confirm({ title: t('knowledge.deleteDocumentTitle', { title: d.title }), confirmLabel: t('common.delete') }).then((ok) => ok && remove.mutate(d.id))}
                    >
                      <Icons.trash />
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          title={term ? t('knowledge.noneMatch') : t('knowledge.empty')}
          description={t('knowledge.emptyHint')}
        />
      )}
      <DocumentFormDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
