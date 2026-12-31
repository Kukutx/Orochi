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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CompanyFormDialog } from '@/features/crm/company-form-dialog';
import { CrmNav } from '@/features/crm/crm-nav';
import { FieldSettingsDialog } from '@/features/crm/field-settings-dialog';
import { ImportDialog } from '@/features/crm/import-dialog';
import { useSearchText, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

const PAGE_SIZE = 50;

export default function CrmCompaniesPage() {
  return (
    <Suspense>
      <CrmCompanies />
    </Suspense>
  );
}

function CrmCompanies() {
  const { can } = useSession();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [{ q: term, page }, setFilters] = useUrlState({ q: '', page: 1 });
  const [search, setSearch] = useSearchText(term, (q) => setFilters({ q, page: 1 }));
  const companies = useQuery({
    queryKey: queryKeys.crmCompanies({ search: term, page }),
    queryFn: ({ signal }) => api.crm.companies.list(term || undefined, undefined, undefined, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <div className='space-y-6 p-6'>
      <PageHeader
        title={t('nouns.customers')}
        description={t('crm.companiesIntro')}
        actions={
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('crm.companySearchHint')}
              aria-label={t('crm.searchCompanies')}
              className='w-72'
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
                  {t('crm.newCompany')}
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <CrmNav />
      {companies.isPending ? (
        <Skeleton className='h-48 w-full' />
      ) : companies.isError && !companies.data ? (
        <ErrorState query={companies} />
      ) : companies.data?.items.length ? (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('common.name')}</TableHead>
                  <TableHead>{t('crm.industry')}</TableHead>
                  <TableHead className='text-right'>{t('nouns.contacts')}</TableHead>
                  <TableHead className='text-right'>{t('crm.openDeals')}</TableHead>
                  <TableHead>{t('common.owner')}</TableHead>
                  <TableHead>{t('crm.lastContact')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.data.items.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className='max-w-xs'>
                      <Link href={`/crm/companies/view?id=${c.id}`} className='font-medium hover:underline'>
                        {c.name}
                      </Link>
                      {c.tags.length ? (
                        <div className='mt-1 flex flex-wrap gap-1'>
                          {c.tags.map((tag) => (
                            <Badge key={tag} variant='outline' className='text-xs font-normal'>
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className='text-muted-foreground'>{c.industry || '—'}</TableCell>
                    <TableCell className='text-right tabular-nums'>{c.contactCount}</TableCell>
                    <TableCell className='text-right tabular-nums'>{c.openDealCount}</TableCell>
                    <TableCell className='text-muted-foreground'>{c.owner?.name ?? '—'}</TableCell>
                    <TableCell className='text-muted-foreground text-xs'>{formatTime(c.lastActivityAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={companies.data.total} onChange={(next) => setFilters({ page: next })} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState title={term ? t('crm.noCompanyFound') : t('crm.noCompanies')} description={term ? t('common.tryOtherWords') : t('crm.noCompaniesHint')} />
      )}
      <ImportDialog open={importing} recordType='company' onOpenChange={setImporting} />
      <FieldSettingsDialog open={configuring} recordType='company' onOpenChange={setConfiguring} />
      <CompanyFormDialog open={creating} onOpenChange={setCreating} onSaved={(c) => router.push(`/crm/companies/view?id=${c.id}`)} />
    </div>
  );
}
