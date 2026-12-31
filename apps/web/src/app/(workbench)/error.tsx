'use client';

import { t } from '@ainative/i18n';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

/** 页面显示时出错：只替换内容区，侧边栏还在，可以重试或去别的页面，不会整个应用变成空白。 */
export default function WorkbenchError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className='flex flex-1 items-center justify-center p-6'>
      <Empty className='max-w-md'>
        <EmptyHeader>
          <EmptyTitle>{t('app.pageError')}</EmptyTitle>
          <EmptyDescription>{t('app.pageErrorHint')}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={reset}>{t('app.retry')}</Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
