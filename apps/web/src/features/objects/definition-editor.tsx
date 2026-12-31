'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { CustomFieldType, ObjectDefinitionDto, ObjectLinkTargetDto, SaveObjectDefinitionRequest } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { useConfirm } from '@/components/app/confirm-provider';
import { EditConflictAlert, isEditConflict, useEditVersion } from '@/components/app/edit-conflict';
import { fieldError, FieldMessage, fieldErrorsOf, type FieldErrors } from '@/components/app/field-errors';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes';
import { api } from '@/lib/api';
import { customFieldType } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { objectPaths, targetOf } from './data';
import { ObjectIcon, objectIcons } from './icons';
import type { ObjectTemplate } from './templates';

const MAX_FIELDS = 60;

interface DraftField {
  /** 只用于界面里区分各行。 */
  uid: string;
  /** 已经保存过的字段：标识、类型和关联目标不能再改。 */
  saved: boolean;
  key: string;
  label: string;
  type: CustomFieldType;
  options: string;
  required: boolean;
  description: string;
  linkTarget: string;
  showInList: boolean;
}

interface Draft {
  key: string;
  name: string;
  description: string;
  icon: string;
  titleLabel: string;
  numberPrefix: string;
  restricted: boolean;
  fields: DraftField[];
}

const uid = () => crypto.randomUUID();
const hasOptions = (type: CustomFieldType) => type === 'select' || type === 'multi_select';
const lines = (text: string) => [...new Set(text.split('\n').map((line) => line.trim()).filter(Boolean))];

function toDraft(source: ObjectTemplate | ObjectDefinitionDto | null | undefined, saved: boolean): Draft {
  return {
    key: source?.key ?? '',
    name: source?.name ?? '',
    description: source?.description ?? '',
    icon: source?.icon || 'table',
    titleLabel: source?.titleLabel ?? t('common.name'),
    numberPrefix: source?.numberPrefix ?? '',
    restricted: source && 'restricted' in source ? source.restricted : false,
    fields: (source?.fields ?? []).map((f) => ({
      uid: uid(),
      saved,
      key: f.key,
      label: f.label,
      type: f.type ?? 'text',
      options: (f.options ?? []).join('\n'),
      required: f.required ?? false,
      description: f.description ?? '',
      linkTarget: f.linkTarget ?? '',
      showInList: f.showInList ?? true,
    })),
  };
}

/** 模板里关联的模块没有启用时，那个字段选不到目标，直接不带。 */
function fromTemplate(template: ObjectTemplate | null | undefined, targets: ObjectLinkTargetDto[], objectKeys: readonly string[]) {
  const draft = toDraft(template, false);
  return { ...draft, key: draft.key && suggestKey(draft.key, 'object', objectKeys), fields: draft.fields.filter((f) => f.type !== 'link' || targets.some((t) => t.key === f.linkTarget)) };
}

/** 没被占用的标识：名称是英文时取名称，否则按序号。 */
function suggestKey(name: string, prefix: string, taken: readonly string[]) {
  const base = name
    .trim()
    .toLowerCase()
    // “Disponibilità” becomes disponibilita, not disponibilit.
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+|_+$/g, '')
    .slice(0, 36);
  if (base && !taken.includes(base)) {
    return base;
  }

  for (let n = base ? 2 : 1; ; n++) {
    const key = `${base || prefix}_${n}`;
    if (!taken.includes(key)) {
      return key;
    }
  }
}

const RESERVED = ['id', 'title', 'created_at', 'updated_at'];

/** 没填标识的字段在保存时补上。 */
function toRequest(draft: Draft, definition: ObjectDefinitionDto | null, objectKeys: readonly string[]): Omit<SaveObjectDefinitionRequest, 'expectedUpdatedAt'> {
  const taken = [...RESERVED, ...draft.fields.map((f) => f.key.trim()).filter(Boolean)];
  return {
    key: definition?.key ?? (draft.key.trim() || suggestKey(draft.name, 'object', objectKeys)),
    name: draft.name.trim(),
    description: draft.description.trim(),
    icon: draft.icon,
    titleLabel: draft.titleLabel.trim(),
    numberPrefix: draft.numberPrefix.trim().toUpperCase(),
    restricted: draft.restricted,
    fields: draft.fields.map((f) => {
      const key = f.key.trim() || suggestKey(f.label, 'field', taken);
      taken.push(key);
      return {
        key,
        label: f.label.trim(),
        type: f.type,
        options: hasOptions(f.type) ? lines(f.options) : [],
        required: f.type !== 'checkbox' && f.required,
        description: f.description.trim(),
        linkTarget: f.type === 'link' ? f.linkTarget : undefined,
        showInList: f.showInList,
      };
    }),
  };
}

const snapshot = (draft: Draft) => JSON.stringify(draft, (key, value: unknown) => (key === 'uid' ? undefined : value));

/**
 * 业务对象的定义：名称、编号方式、访问范围和字段，整体保存。
 * definition 为空时新建，可以从 template 开始。
 */
export function DefinitionEditor({
  definition,
  template,
  objectKeys,
  targets,
}: {
  definition: ObjectDefinitionDto | null;
  template?: ObjectTemplate | null;
  /** 已经用掉的对象标识。 */
  objectKeys: readonly string[];
  /** 关联字段可以指向哪些记录。 */
  targets: ObjectLinkTargetDto[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<Draft>(() => (definition ? toDraft(definition, true) : fromTemplate(template, targets, objectKeys)));
  const [baseline, setBaseline] = useState(() => snapshot(draft));
  const [stored, setStored] = useState(definition);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setField = (id: string, patch: Partial<DraftField>) => setDraft((d) => ({ ...d, fields: d.fields.map((f) => (f.uid === id ? { ...f, ...patch } : f)) }));

  const edit = useEditVersion(definition, async () => {
    const list = await queryClient.fetchQuery({ queryKey: queryKeys.objectDefinitions, queryFn: ({ signal }) => api.objects.definitions.list(false, signal), staleTime: 0 });
    const latest = list.find((d) => d.id === definition!.id);
    if (!latest) {
      throw new Error(t('objects.definitionDeleted'));
    }

    return latest;
  });
  const save = useMutation({
    mutationFn: () => {
      const request = { ...toRequest(draft, definition, objectKeys), expectedUpdatedAt: edit.expected() };
      return definition ? api.objects.definitions.update(definition.id, request) : api.objects.definitions.create(request);
    },
    onSuccess: async (saved) => {
      setBaseline(snapshot(draft));
      await queryClient.invalidateQueries({ queryKey: ['objects'] });
      toast.success(definition ? t('common.saved') : t('objects.created', { name: saved.name }));
      router.push(objectPaths.list(saved.key));
    },
    meta: { handledError: isEditConflict },
    onError: edit.onError,
  });
  const remove = useMutation({
    mutationFn: () => api.objects.definitions.delete(definition!.id),
    onSuccess: async () => {
      setBaseline(snapshot(draft));
      router.push(objectPaths.overview);
      await queryClient.invalidateQueries({ queryKey: ['objects'] });
    },
  });
  useUnsavedChangesGuard(snapshot(draft) !== baseline && !save.isSuccess && !remove.isSuccess);
  const errors = fieldErrorsOf(save.error);
  const busy = save.isPending || remove.isPending;

  const submit = async () => {
    // 删掉的字段和选项会带走记录里的值，保存前再确认一次。
    const lost = (stored?.fields ?? []).flatMap((before) => {
      const after = draft.fields.find((f) => f.saved && f.key === before.key);
      if (!after) {
        return [t('objects.removedField', { label: before.label })];
      }

      const options = lines(after.options);
      return before.options.filter((o) => !options.includes(o)).map((o) => t('objects.removedOption', { label: before.label, option: o }));
    });
    if (
      !lost.length ||
      (await confirm({ title: t('objects.clearTitle'), description: t('objects.clearHint', { removed: lost.join(t('common.listSeparator')) }), confirmLabel: t('common.save') }))
    ) {
      save.mutate();
    }
  };

  const move = (index: number, offset: number) => {
    const next = [...draft.fields];
    const [item] = next.splice(index, 1);
    next.splice(index + offset, 0, item);
    set({ fields: next });
  };

  return (
    <form
      className='grid gap-6'
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>{t('common.basicInfo')}</CardTitle>
        </CardHeader>
        <CardContent className='grid gap-4 sm:grid-cols-2'>
          <div className='grid gap-2 sm:col-span-2'>
            <Label htmlFor='object-name'>
              {t('common.name')}<span className='text-destructive'>*</span>
            </Label>
            <div className='flex gap-2'>
              <IconPicker value={draft.icon} onChange={(icon) => set({ icon })} />
              <Input id='object-name' value={draft.name} onChange={(e) => set({ name: e.target.value })} required maxLength={50} placeholder={t('objects.nameExample')} />
            </div>
            <FieldMessage message={fieldError(errors, 'name')} />
          </div>
          <div className='grid gap-2 sm:col-span-2'>
            <Label htmlFor='object-description'>{t('common.description')}</Label>
            <Textarea
              id='object-description'
              rows={2}
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
              maxLength={1000}
              placeholder={t('objects.descriptionHint')}
            />
            <FieldMessage message={fieldError(errors, 'description')} />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='object-title-label'>
              {t('objects.titleLabel')}<span className='text-destructive'>*</span>
            </Label>
            <Input id='object-title-label' value={draft.titleLabel} onChange={(e) => set({ titleLabel: e.target.value })} required maxLength={50} placeholder={t('objects.titleLabelExample')} />
            <p className='text-muted-foreground text-xs'>{t('objects.titleHint')}</p>
            <FieldMessage message={fieldError(errors, 'titleLabel')} />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='object-prefix'>{t('objects.numberPrefix')}</Label>
            <Input
              id='object-prefix'
              value={draft.numberPrefix}
              onChange={(e) => set({ numberPrefix: e.target.value.toUpperCase() })}
              maxLength={10}
              pattern='[A-Z][A-Z0-9]*'
              title={t('objects.numberPrefixRule')}
              placeholder={t('objects.leaveEmpty')}
            />
            <p className='text-muted-foreground text-xs'>{draft.numberPrefix ? t('objects.numberPrefixResult', { prefix: draft.numberPrefix }) : t('objects.numberPrefixHint')}</p>
            <FieldMessage message={fieldError(errors, 'numberPrefix')} />
          </div>
          {definition ? null : (
            <div className='grid gap-2 sm:col-span-2'>
              <Label htmlFor='object-key'>{t('common.key')}</Label>
              <Input
                id='object-key'
                value={draft.key}
                onChange={(e) => set({ key: e.target.value })}
                maxLength={40}
                pattern='[a-z][a-z0-9_]*'
                title={t('crm.fieldKeyRule')}
                placeholder={t('objects.keyAuto')}
                className='font-mono'
              />
              <p className='text-muted-foreground text-xs'>
                {t('objects.keyHint')}{draft.restricted ? t('objects.keyNotSecret') : ''}
              </p>
              <FieldMessage message={fieldError(errors, 'key')} />
            </div>
          )}
          <div className='flex items-center justify-between gap-6 rounded-md border px-3 py-2 sm:col-span-2'>
            <div className='grid gap-1'>
              <Label htmlFor='object-restricted'>{t('objects.restricted')}</Label>
              <p className='text-muted-foreground text-xs'>
                {draft.restricted
                  ? t('objects.restrictedOn')
                  : t('objects.restrictedOff')}
              </p>
            </div>
            <Switch id='object-restricted' checked={draft.restricted} onCheckedChange={(restricted) => set({ restricted })} />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t('nouns.fields')}</CardTitle>
          <CardDescription>{t('objects.fieldsHint')}</CardDescription>
        </CardHeader>
        <CardContent className='grid gap-3'>
          {draft.fields.map((field, index) => (
            <FieldRow
              key={field.uid}
              field={field}
              index={index}
              count={draft.fields.length}
              targets={targets}
              selfTarget={definition ? targetOf(definition.key) : undefined}
              errors={errors}
              onChange={(patch) => setField(field.uid, patch)}
              onMove={(offset) => move(index, offset)}
              onRemove={() => set({ fields: draft.fields.filter((f) => f.uid !== field.uid) })}
            />
          ))}
          <FieldMessage message={errors.fields?.[0]} />
          <Button
            type='button'
            variant='outline'
            className='w-fit'
            disabled={draft.fields.length >= MAX_FIELDS}
            onClick={() =>
              set({
                fields: [
                  ...draft.fields,
                  { uid: uid(), saved: false, key: '', label: '', type: 'text', options: '', required: false, description: '', linkTarget: '', showInList: true },
                ],
              })
            }
          >
            <Icons.add />
            {t('common.addField')}
          </Button>
        </CardContent>
      </Card>
      <EditConflictAlert
        edit={edit}
        subject={t('nouns.customObject')}
        onLoadLatest={(latest) => {
          const next = toDraft(latest, true);
          setDraft(next);
          setBaseline(snapshot(next));
          setStored(latest);
          save.reset();
        }}
        onOverwrite={() => save.mutate()}
        disabled={busy}
      />
      {/* 字段多时页面很长，保存始终够得着。 */}
      <div className='bg-background/95 sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-t px-1 py-3 backdrop-blur'>
        <Button type='submit' disabled={busy || edit.conflict}>
          {save.isPending ? <Icons.spinner className='animate-spin' /> : null}
          {definition ? t('common.save') : t('common.create')}
        </Button>
        <Button type='button' variant='outline' onClick={() => router.push(definition ? objectPaths.list(definition.key) : objectPaths.overview)}>
          {t('common.cancel')}
        </Button>
        {definition ? (
          <Button
            type='button'
            variant='outline'
            className='ml-auto'
            disabled={busy}
            onClick={() =>
              void confirm({
                title: t('objects.deleteTitle', { name: definition.name }),
                description: t('objects.cannotUndoTail', { what: definition.recordCount ? t('objects.deleteWithRecords', { count: definition.recordCount }) : t('objects.deleteAll') }),
                confirmLabel: t('common.delete'),
              }).then((ok) => ok && remove.mutate())
            }
          >
            <Icons.trash />
            {t('objects.deleteThis')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function FieldRow({
  field,
  index,
  count,
  targets,
  selfTarget,
  errors,
  onChange,
  onMove,
  onRemove,
}: {
  field: DraftField;
  index: number;
  count: number;
  targets: ObjectLinkTargetDto[];
  selfTarget?: string;
  errors: FieldErrors;
  onChange: (patch: Partial<DraftField>) => void;
  onMove: (offset: number) => void;
  onRemove: () => void;
}) {
  const [more, setMore] = useState(false);
  const id = `field-${field.uid}`;
  const error = (property: string) => fieldError(errors, `fields[${index}].${property}`);
  const name = field.label || t('objects.fieldNumber', { number: index + 1 });
  // 关联的模块后来停用了：目标不在清单里，但仍然要显示出来。
  const known = targets.some((t) => t.key === field.linkTarget);
  return (
    <div className='grid gap-3 rounded-md border p-3'>
      <div className='flex flex-wrap items-start gap-2'>
        <div className='grid min-w-40 flex-1 gap-1'>
          <Input aria-label={t('objects.fieldName')} value={field.label} onChange={(e) => onChange({ label: e.target.value })} required maxLength={50} placeholder={t('objects.fieldNameExample')} />
          <FieldMessage message={error('label')} />
        </div>
        <Select
          value={field.type}
          onValueChange={(type) => onChange({ type: type as CustomFieldType, showInList: type !== 'long_text' && field.showInList })}
          disabled={field.saved}
        >
          <SelectTrigger className='min-w-36' aria-label={t('objects.fieldType', { name })}>
            <span>{customFieldType[field.type].label}</span>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(customFieldType) as CustomFieldType[]).map((type) => (
              <SelectItem key={type} value={type}>
                {customFieldType[type].label}
                <span className='text-muted-foreground text-xs'>{customFieldType[type].hint}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className='flex items-center'>
          <Button type='button' size='icon' variant='ghost' disabled={index === 0} onClick={() => onMove(-1)} aria-label={t('objects.moveUp', { name })}>
            <Icons.chevronUp className='size-4' />
          </Button>
          <Button type='button' size='icon' variant='ghost' disabled={index === count - 1} onClick={() => onMove(1)} aria-label={t('objects.moveDown', { name })}>
            <Icons.chevronDown className='size-4' />
          </Button>
          <Button type='button' size='icon' variant='ghost' onClick={onRemove} aria-label={t('objects.removeField', { name })}>
            <Icons.trash className='size-4' />
          </Button>
        </div>
      </div>
      {hasOptions(field.type) ? (
        <div className='grid gap-1'>
          <Label htmlFor={`${id}-options`} className='text-muted-foreground text-xs font-normal'>
            {t('objects.optionsLabel')}{field.saved ? t('objects.optionsRename') : ''}
          </Label>
          <Textarea id={`${id}-options`} rows={3} value={field.options} onChange={(e) => onChange({ options: e.target.value })} placeholder={t('objects.optionsExample')} />
          <FieldMessage message={error('options')} />
        </div>
      ) : null}
      {field.type === 'link' ? (
        <div className='grid gap-1'>
          <Label htmlFor={`${id}-target`} className='text-muted-foreground text-xs font-normal'>
            {t('objects.linkTarget')}
          </Label>
          <Select value={field.linkTarget} onValueChange={(linkTarget) => onChange({ linkTarget })} disabled={field.saved}>
            <SelectTrigger id={`${id}-target`} className='w-full sm:w-72'>
              <SelectValue placeholder={t('common.pleaseChoose')} />
            </SelectTrigger>
            <SelectContent>
              {targets.map((target) => (
                <SelectItem key={target.key} value={target.key}>
                  {target.name}
                  {target.key === selfTarget ? <span className='text-muted-foreground text-xs'>{t('objects.itself')}</span> : null}
                </SelectItem>
              ))}
              {field.linkTarget && !known ? <SelectItem value={field.linkTarget}>{t('objects.unavailableTarget', { target: field.linkTarget })}</SelectItem> : null}
            </SelectContent>
          </Select>
          <FieldMessage message={error('linkTarget')} />
        </div>
      ) : null}
      <div className='flex flex-wrap items-center gap-x-6 gap-y-2 text-sm'>
        {field.type !== 'checkbox' ? (
          <label className='flex items-center gap-2'>
            <Switch checked={field.required} onCheckedChange={(required) => onChange({ required })} />
            {t('common.required')}
          </label>
        ) : null}
        <label className='flex items-center gap-2'>
          <Switch checked={field.showInList} onCheckedChange={(showInList) => onChange({ showInList })} />
          {t('objects.showInList')}
        </label>
        <Button type='button' size='sm' variant='ghost' className='text-muted-foreground' aria-expanded={more} onClick={() => setMore(!more)}>
          {t('common.more')}
          <Icons.chevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} />
        </Button>
      </div>
      {more || error('key') || error('description') ? (
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='grid gap-1'>
            <Label htmlFor={`${id}-description`} className='text-muted-foreground text-xs font-normal'>
              {t('objects.hint')}
            </Label>
            <Input id={`${id}-description`} value={field.description} onChange={(e) => onChange({ description: e.target.value })} maxLength={500} />
            <FieldMessage message={error('description')} />
          </div>
          <div className='grid gap-1'>
            <Label htmlFor={`${id}-key`} className='text-muted-foreground text-xs font-normal'>
              {t('objects.fieldKey')}
            </Label>
            <Input
              id={`${id}-key`}
              value={field.key}
              onChange={(e) => onChange({ key: e.target.value })}
              disabled={field.saved}
              maxLength={40}
              pattern='[a-z][a-z0-9_]*'
              title={t('crm.fieldKeyRule')}
              placeholder={t('objects.keyAuto')}
              className='font-mono'
            />
            <FieldMessage message={error('key')} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  return (
    <Select value={Object.hasOwn(objectIcons, value) ? value : 'table'} onValueChange={onChange}>
      <SelectTrigger className='w-20 shrink-0' aria-label={t('objects.icon')}>
        <ObjectIcon name={value} className='size-4' />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(objectIcons).map(([key, { label, icon: Icon }]) => (
          <SelectItem key={key} value={key}>
            <Icon className='size-4' />
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
