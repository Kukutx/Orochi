'use client';

import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { CrmImportDuplicateMode, CrmImportPreviewDto, CrmImportResultDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { crmImportDuplicateMode, crmRecordPlural } from '@/lib/labels';

type ImportType = 'company' | 'contact';

const ACCEPTED = '.csv,.tsv,.txt,.xlsx,.xlsm';
const MAX_BYTES = 10 * 1024 * 1024;
const SKIP = '__skip__';

/** 从 CSV / Excel 导入客户或联系人：选文件 → 确认每列对应的字段 → 检查 → 导入。 */
export function ImportDialog({ open, recordType, onOpenChange }: { open: boolean; recordType: ImportType; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-3xl'>
        {open ? <Importer recordType={recordType} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Importer({ recordType, onClose }: { recordType: ImportType; onClose: () => void }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CrmImportPreviewDto | null>(null);
  const [mapping, setMapping] = useState<string[]>([]);
  const [duplicates, setDuplicates] = useState<CrmImportDuplicateMode>('skip');
  const [createMissingCompanies, setCreateMissingCompanies] = useState(false);
  const [result, setResult] = useState<CrmImportResultDto | null>(null);
  const label = crmRecordPlural[recordType];

  const read = useMutation({
    mutationFn: (picked: File) => api.crm.import.preview({ data: picked, fileName: picked.name }, recordType),
    onSuccess: (data, picked) => {
      setFile(picked);
      setPreview(data);
      setMapping(data.columns.map((c) => c.suggestedTarget ?? ''));
      setResult(null);
    },
  });
  const run = useMutation({
    mutationFn: (dryRun: boolean) =>
      api.crm.import.import({ data: file!, fileName: file!.name }, recordType, mapping, duplicates, createMissingCompanies, dryRun),
    onSuccess: async (data) => {
      setResult(data);
      if (!data.dryRun) {
        await queryClient.invalidateQueries({ queryKey: ['crm'] });
      }
    },
  });

  const pick = (picked: File | undefined) => {
    if (!picked) {
      return;
    }

    if (picked.size > MAX_BYTES) {
      read.reset();
      setPreview(null);
      toast.error(t('crm.importTooLarge'));
      return;
    }

    read.mutate(picked);
  };
  const choose = (index: number, target: string) => {
    // 每个字段只能对应一列：选到别的列已经用的字段时，那一列改为不导入。
    setMapping(mapping.map((current, i) => (i === index ? target : target && current === target ? '' : current)));
    setResult(null);
  };

  const missingRequired = preview?.targets.filter((t) => t.required && !mapping.includes(t.key)) ?? [];
  const nameTarget = preview?.targets.find((t) => t.key === 'name');
  const imported = result && !result.dryRun;

  return (
    <div className='grid gap-4'>
      <DialogHeader>
        <DialogTitle>{t('crm.importTitle', { label })}</DialogTitle>
        <DialogDescription>
          {t('crm.importFormats')}
          {recordType === 'company' ? t('crm.importMatchCompany') : t('crm.importMatchContact')}
        </DialogDescription>
      </DialogHeader>
      <input ref={input} type='file' accept={ACCEPTED} className='hidden' aria-label={t('crm.importPick')} onChange={(e) => pick(e.target.files?.[0])} />
      <div className='flex flex-wrap items-center gap-3'>
        <Button type='button' variant='outline' onClick={() => input.current?.click()} disabled={read.isPending || run.isPending}>
          {read.isPending ? <Spinner /> : <Icons.upload />}
          {read.isPending ? t('crm.importReading') : preview ? t('crm.importPickOther') : t('crm.importPickButton')}
        </Button>
        {preview ? (
          <span className='text-muted-foreground text-sm'>
            {t('crm.importFile', { file: preview.fileName, rows: preview.rowCount })}
          </span>
        ) : null}
      </div>

      {preview && !imported ? (
        <>
          <div className='rounded-md border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('crm.importColumn')}</TableHead>
                  <TableHead>{t('crm.importExample')}</TableHead>
                  <TableHead className='w-56'>{t('crm.importInto')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.columns.map((column, index) => {
                  const target = preview.targets.find((t) => t.key === mapping[index]);
                  return (
                    <TableRow key={column.index}>
                      <TableCell className='font-medium'>{column.header}</TableCell>
                      <TableCell className='text-muted-foreground max-w-56 truncate text-xs' title={column.samples.join('\n')}>
                        {column.samples.join(' / ') || t('common.emptyValue')}
                      </TableCell>
                      <TableCell>
                        <Select value={mapping[index] || SKIP} onValueChange={(v) => choose(index, v === SKIP ? '' : v)}>
                          <SelectTrigger className='w-full' aria-label={t('crm.importColumnInto', { header: column.header })}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={SKIP}>{t('crm.importSkipColumn')}</SelectItem>
                            {preview.targets.map((option) => (
                              <SelectItem key={option.key} value={option.key}>
                                {option.label}
                                {option.required ? <span className='text-destructive'>*</span> : null}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {target?.hint ? <p className='text-muted-foreground mt-1 text-xs'>{target.hint}</p> : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className='grid gap-4 sm:grid-cols-2'>
            <div className='grid gap-2'>
              <Label htmlFor='import-duplicates'>{t('crm.importExisting', { label })}</Label>
              <Select
                value={duplicates}
                onValueChange={(v) => {
                  setDuplicates(v as CrmImportDuplicateMode);
                  setResult(null);
                }}
              >
                <SelectTrigger id='import-duplicates' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(crmImportDuplicateMode) as CrmImportDuplicateMode[]).map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {crmImportDuplicateMode[mode].label}
                      <span className='text-muted-foreground text-xs'>{crmImportDuplicateMode[mode].hint}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {recordType === 'contact' ? (
              <div className='flex items-center justify-between gap-3 self-end rounded-md border px-3 py-2'>
                <Label htmlFor='import-create-companies'>{t('crm.importCreateCompanies')}</Label>
                <Switch
                  id='import-create-companies'
                  checked={createMissingCompanies}
                  onCheckedChange={(checked) => {
                    setCreateMissingCompanies(checked);
                    setResult(null);
                  }}
                />
              </div>
            ) : null}
          </div>
          {missingRequired.length ? (
            <p className='text-destructive text-sm'>
              {mapping.includes('name') ? '' : t('crm.importNameMissing', { label: nameTarget?.label ?? t('common.name') })}
              {missingRequired.some((target) => target.key !== 'name')
                ? t('crm.importRequiredMissing', { fields: missingRequired
                    .filter((target) => target.key !== 'name')
                    .map((target) => t('common.quoted', { value: target.label }))
                    .join(t('common.listSeparator')), label })
                : null}
            </p>
          ) : null}
        </>
      ) : null}

      {result ? <ImportSummary result={result} label={label} /> : null}

      <DialogFooter>
        {imported ? (
          <Button type='button' onClick={onClose}>
            {t('common.done')}
          </Button>
        ) : (
          <>
            <Button type='button' variant='outline' onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type='button' variant='outline' disabled={!preview || !mapping.includes('name') || run.isPending} onClick={() => run.mutate(true)}>
              {run.isPending && run.variables ? <Spinner /> : <Icons.checks />}
              {t('crm.importCheck')}
            </Button>
            <Button type='button' disabled={!preview || !mapping.includes('name') || run.isPending} onClick={() => run.mutate(false)}>
              {run.isPending && !run.variables ? <Spinner /> : <Icons.download />}
              {result?.dryRun && result.failed ? t('crm.importValidRows') : t('crm.import')}
            </Button>
          </>
        )}
      </DialogFooter>
    </div>
  );
}

function ImportSummary({ result, label }: { result: CrmImportResultDto; label: string }) {
  const parts = [
    t('crm.importCreated', { label, count: result.created }),
    result.updated ? t('crm.importUpdated', { count: result.updated }) : null,
    result.skipped ? t('crm.importSkipped', { count: result.skipped }) : null,
    result.companiesCreated ? t('crm.importCompaniesCreated', { count: result.companiesCreated }) : null,
    result.failed ? t('crm.importFailed', { count: result.failed }) : null,
  ].filter(Boolean);

  return (
    <Alert variant={result.failed ? 'destructive' : 'default'}>
      {result.failed ? <Icons.warning /> : <Icons.circleCheck />}
      <AlertTitle className='line-clamp-none'>
        {result.dryRun ? t('crm.importChecked', { total: result.total, result: parts.join(t('common.listSeparator')) }) : t('crm.importDone', { total: result.total, result: parts.join(t('common.listSeparator')) })}
      </AlertTitle>
      {result.errors.length ? (
        <AlertDescription>
          <ul className='mt-1 max-h-48 w-full space-y-1 overflow-y-auto text-xs'>
            {result.errors.map((e) => (
              <li key={e.row}>
                {t('crm.importRowError', { row: e.row, message: e.message })}
              </li>
            ))}
          </ul>
          {result.failed > result.errors.length ? <p className='text-xs'>{t('crm.importFirstErrors', { count: result.errors.length })}</p> : null}
          {result.dryRun ? <p className='text-xs'>{t('crm.importProblemHint')}</p> : null}
        </AlertDescription>
      ) : null}
    </Alert>
  );
}
