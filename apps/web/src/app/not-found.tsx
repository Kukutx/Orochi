'use client';

import Link from 'next/link';
import { t } from '@ainative/i18n';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { useDocumentTitle } from '@/hooks/use-document-title';

export default function NotFound() {
  useDocumentTitle(t('app.pageNotFound'));
  return (
    <main className='flex min-h-svh items-center justify-center p-6'>
      <Empty className='max-w-md'>
        <EmptyHeader>
          <EmptyTitle>{t('app.pageNotFound')}</EmptyTitle>
          <EmptyDescription>{t('app.pageNotFoundHint')}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href='/'>{t('app.backToWorkbench')}</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
