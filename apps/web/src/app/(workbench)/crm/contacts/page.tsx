'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Pager } from '@/components/app/pager';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ContactFormDialog } from '@/features/crm/contact-form-dialog';
import { CrmNav } from '@/features/crm/crm-nav';
import { FieldSettingsDialog } from '@/features/crm/field-settings-dialog';
import { ImportDialog } from '@/features/crm/import-dialog';
import { useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const PAGE_SIZE = 50;

export default function CrmContactsPage() {
  return (
    <Suspense>
      <CrmContacts />
    </Suspense>
  );
}

function CrmContacts() {
  const { can } = useSession();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [{ q: term, page }, setFilters] = useUrlState({ q: '', page: 1 });
  const [search, setSearch] = useSearchText(term, (q) => setFilters({ q, page: 1 }));
  const contacts = useQuery({
    queryKey: queryKeys.crmContacts({ search: term, page }),
    queryFn: ({ signal }) => api.crm.contacts.list(term || undefined, undefined, undefined, undefined, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.customers')}
        documentTitle={t('nouns.contacts')}
        description={t('crm.contactsIntro')}
        actions={
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('crm.contactSearchHint')}
              aria-label={t('crm.searchContacts')}
              className='w-56'
            />
            {can('crm.configure') ? (
              <Button variant='outline' onClick={() => setConfiguring(true)}>
                <Icons.settings />
                {t('crm.fieldSettings')}
              </Button>
            ) : null}
            {can('crm.manage') ? (
              <>
                <Button variant='outline' onClick={() => setImporting(true)}>
                  <Icons.upload />
                  {t('crm.import')}
                </Button>
                <Button onClick={() => setCreating(true)}>
                  <Icons.add />
                  {t('crm.newContact')}
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <CrmNav />
      {contacts.isPending ? (
        <Skeleton className='h-48 w-full' />
      ) : contacts.isError && !contacts.data ? (
        <ErrorState query={contacts} />
      ) : contacts.data?.items.length ? (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('crm.personName')}</TableHead>
                  <TableHead>{t('nouns.customer')}</TableHead>
                  <TableHead>{t('crm.jobTitle')}</TableHead>
                  <TableHead>{t('common.email')}</TableHead>
                  <TableHead>{t('common.phone')}</TableHead>
                  <TableHead>{t('common.owner')}</TableHead>
                  <TableHead>{t('crm.lastContact')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.data.items.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link href={`/crm/contacts/view?id=${c.id}`} className='font-medium hover:underline'>
                        {c.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {c.companyId ? (
                        <Link href={`/crm/companies/view?id=${c.companyId}`} className='hover:underline'>
                          {c.companyName}
                        </Link>
                      ) : (
                        <span className='text-muted-foreground'>—</span>
                      )}
                    </TableCell>
                    <TableCell className='text-muted-foreground'>{c.title || '—'}</TableCell>
                    <TableCell>{c.email ? <a href={`mailto:${c.email}`} className='hover:underline'>{c.email}</a> : '—'}</TableCell>
                    <TableCell>{c.phone ? <a href={`tel:${c.phone}`} className='hover:underline'>{c.phone}</a> : '—'}</TableCell>
                    <TableCell className='text-muted-foreground'>{c.owner?.name ?? '—'}</TableCell>
                    <TableCell className='text-muted-foreground text-xs'>{formatTime(c.lastActivityAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={contacts.data.total} onChange={(next) => setFilters({ page: next })} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState title={term ? t('crm.noContactFound') : t('crm.noContacts')} description={term ? t('common.tryOtherWords') : t('crm.noContactsHint')} />
      )}
      <ImportDialog open={importing} recordType='contact' onOpenChange={setImporting} />
      <FieldSettingsDialog open={configuring} recordType='contact' onOpenChange={setConfiguring} />
      <ContactFormDialog open={creating} onOpenChange={setCreating} onSaved={(c) => router.push(`/crm/contacts/view?id=${c.id}`)} />
    </div>
  );
}
