'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@ainative/i18n';
import { DetailState } from '@/components/app/query-state';
import { useConfirm } from '@/components/app/confirm-provider';
import { useSession } from '@/components/app/session-provider';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ActivityTimeline } from '@/features/crm/activity-timeline';
import { ContactFormDialog } from '@/features/crm/contact-form-dialog';
import { CustomFieldValues } from '@/features/crm/custom-fields';
import { DealFormDialog } from '@/features/crm/deal-form-dialog';
import { InfoRow } from '@/components/app/info-row';
import { ListLimitNote } from '@/components/app/list-limit-note';
import { RelatedRecords } from '@/features/objects/related-records';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { api } from '@/lib/api';
import { crmDealStatus, formatAmount, formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';

function ContactDetail() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const { can } = useSession();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [addingDeal, setAddingDeal] = useState(false);
  const detail = useQuery({ queryKey: queryKeys.crmContact(id), queryFn: ({ signal }) => api.crm.contacts.get(id, signal), enabled: !!id });
  const remove = useMutation({
    mutationFn: () => api.crm.contacts.delete(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['crm'] });
      router.replace('/crm/contacts');
    },
  });

  useDocumentTitle(detail.data?.contact.name ?? t('nouns.contact'));

  if (!detail.data) {
    return <DetailState id={id} query={detail} subject={t('nouns.contact')} back={{ href: '/crm/contacts', label: t('nouns.contacts') }} />;
  }

  const { contact, deals, dealTotal } = detail.data;
  const manage = can('crm.manage');

  return (
    <div className='space-y-6 p-6'>
      <Link href='/crm/contacts' className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm'>
        <Icons.chevronLeft className='size-4' />
        {t('nouns.contacts')}
      </Link>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div className='space-y-2'>
          <h1 className='text-2xl font-semibold tracking-tight'>{contact.name}</h1>
          <div className='text-muted-foreground flex flex-wrap items-center gap-2 text-sm'>
            {contact.title ? <span>{contact.title}</span> : null}
            {contact.companyId ? (
              <Link href={`/crm/companies/view?id=${contact.companyId}`} className='text-foreground inline-flex items-center gap-1 hover:underline'>
                <Icons.building className='size-4' />
                {contact.companyName}
              </Link>
            ) : null}
            {contact.tags.map((tag) => (
              <Badge key={tag} variant='outline' className='font-normal'>
                {tag}
              </Badge>
            ))}
          </div>
        </div>
        {manage ? (
          <div className='flex gap-2'>
            <Button variant='outline' onClick={() => setEditing(true)}>
              <Icons.edit />
              {t('common.edit')}
            </Button>
            <Button variant='ghost' disabled={remove.isPending} onClick={() =>
                void confirm({ title: t('crm.deleteContact', { name: contact.name }), description: t('crm.deleteContactHint'), confirmLabel: t('common.delete') }).then((ok) => ok && remove.mutate())
              }>
              <Icons.trash />
              {t('common.delete')}
            </Button>
          </div>
        ) : null}
      </div>
      <div className='grid gap-6 lg:grid-cols-3'>
        <div className='min-w-0 space-y-6 lg:col-span-2'>
          <ActivityTimeline scope={{ contactId: contact.id }} />
        </div>
        <div className='space-y-6'>
          <Card>
            <CardHeader>
              <CardTitle>{t('crm.contactDetails')}</CardTitle>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <InfoRow icon={Icons.phone} label={t('common.phone')}>
                {contact.phone ? <a href={`tel:${contact.phone}`} className='hover:underline'>{contact.phone}</a> : null}
              </InfoRow>
              <InfoRow icon={Icons.mail} label={t('common.email')}>
                {contact.email ? <a href={`mailto:${contact.email}`} className='break-all hover:underline'>{contact.email}</a> : null}
              </InfoRow>
              <InfoRow icon={Icons.user} label={t('common.owner')}>
                {contact.owner?.name ?? null}
              </InfoRow>
              <CustomFieldValues recordType='contact' values={contact.customFields} />
              {contact.description ? <p className='text-muted-foreground border-t pt-3 whitespace-pre-wrap'>{contact.description}</p> : null}
              <p className='text-muted-foreground border-t pt-3 text-xs'>
                {t('common.createdBy', { name: contact.createdBy.name ?? t('common.system'), createdAt: formatTime(contact.createdAt) })}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between'>
              <CardTitle>{t('nouns.deals')} {dealTotal ? <span className='text-muted-foreground font-normal'>{dealTotal}</span> : null}</CardTitle>
              {manage ? (
                <Button size='sm' variant='outline' onClick={() => setAddingDeal(true)}>
                  <Icons.add />
                  {t('common.add')}
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {deals.length ? (
                <ul className='divide-y text-sm'>
                  {deals.map((d) => (
                    <li key={d.id} className='flex items-center gap-2 py-2'>
                      <div className='min-w-0 flex-1'>
                        <Link href={`/crm/deals/view?id=${d.id}`} className='block truncate font-medium hover:underline'>
                          {d.title}
                        </Link>
                        <p className='text-muted-foreground text-xs'>
                          {d.stageName} · {formatAmount(d.amount, d.currency)}
                        </p>
                      </div>
                      <StatusBadge meta={crmDealStatus[d.status]} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className='text-muted-foreground text-sm'>{t('crm.noDealsHere')}</p>
              )}
              <ListLimitNote shown={deals.length} total={dealTotal} />
            </CardContent>
          </Card>
          <RelatedRecords target='crm_contact' id={contact.id} name={contact.name} />
        </div>
      </div>
      <ContactFormDialog open={editing} contact={contact} onOpenChange={setEditing} />
      <DealFormDialog
        open={addingDeal}
        defaults={{
          contact: { id: contact.id, name: contact.name },
          company: contact.companyId ? { id: contact.companyId, name: contact.companyName ?? t('nouns.customer') } : null,
        }}
        onOpenChange={setAddingDeal}
      />
    </div>
  );
}

export default function ContactDetailPage() {
  return (
    <Suspense>
      <ContactDetail />
    </Suspense>
  );
}
