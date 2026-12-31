'use client';

import { t } from '@ainative/i18n';
import { PageHeader } from '@/components/app/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { McpServersTab } from '@/features/integrations/mcp-servers-tab';
import { SecretsTab } from '@/features/integrations/secrets-tab';

export default function IntegrationsPage() {
  return (
    <div className='space-y-6 p-6'>
      <PageHeader title={t('common.integrations')} description={t('integrations.intro')} />
      <Tabs defaultValue='mcp'>
        <TabsList>
          <TabsTrigger value='mcp'>{t('nouns.externalServices')}</TabsTrigger>
          <TabsTrigger value='secrets'>{t('nouns.keys')}</TabsTrigger>
        </TabsList>
        <TabsContent value='mcp' className='pt-4'>
          <McpServersTab />
        </TabsContent>
        <TabsContent value='secrets' className='pt-4'>
          <SecretsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
