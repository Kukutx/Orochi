'use client';

import { useState } from 'react';
import type { ObjectDefinitionDto, ObjectFieldDto, ObjectFilterOperator, ObjectRecordDto, ObjectRecordFilter } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatDate } from '@/lib/labels';
import { operatorLabels, operatorsOf } from './data';
import { LinkPicker } from './link-picker';

/** 比较方式不需要再给值。 */
const valueless = (operator: ObjectFilterOperator) => operator === 'empty' || operator === 'not_empty';

/** 筛选条件写进地址的形式：[[字段, 比较方式, 值], …]；没有条件时为空字符串。 */
export function encodeFilters(filters: ObjectRecordFilter[]) {
  return filters.length ? JSON.stringify(filters.map((f) => (f.value === undefined ? [f.field, f.operator] : [f.field, f.operator, f.value]))) : '';
}

/** 地址可能被手工改坏，字段也可能已经删除：认不出的条件丢掉。 */
export function decodeFilters(text: string, definition: ObjectDefinitionDto): ObjectRecordFilter[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text || '[]');
  } catch {
    return [];
  }

  return (Array.isArray(parsed) ? parsed : []).flatMap((item): ObjectRecordFilter[] => {
    const [key, operator, value] = Array.isArray(item) ? (item as unknown[]) : [];
    const field = definition.fields.find((f) => f.key === key);
    const known = field && operatorsOf(field.type).find((o) => o === operator);
    return !known || (!valueless(known) && value === undefined) ? [] : [{ field: field.key, operator: known, value: valueless(known) ? undefined : value }];
  });
}

/** 已经加上的条件和“添加筛选”。全部满足的记录才会显示。 */
export function RecordFilters({
  definition,
  filters,
  records,
  onChange,
}: {
  definition: ObjectDefinitionDto;
  filters: ObjectRecordFilter[];
  /** 当前结果，用来取关联记录的名称。 */
  records: ObjectRecordDto[];
  onChange: (filters: ObjectRecordFilter[]) => void;
}) {
  // undefined 为没有在编辑；filters.length 为新增；否则为正在改的那一条。
  const [editing, setEditing] = useState<number | undefined>(undefined);
  const [names, setNames] = useState<Record<string, string>>({});
  if (!definition.fields.length) {
    return null;
  }

  const describe = (filter: ObjectRecordFilter) => {
    const field = definition.fields.find((f) => f.key === filter.field)!;
    if (valueless(filter.operator!)) {
      return t('objects.filterText', { label: field.label, operator: operatorLabels[filter.operator!] });
    }

    return `${field.label} ${operatorLabels[filter.operator!]} ${valueText(field, filter.value, names, records)}`;
  };

  return (
    <div className='flex flex-wrap items-center gap-2'>
      {filters.map((filter, index) => (
        <span key={index} className='bg-muted flex h-8 max-w-full items-center rounded-md text-sm'>
          <button type='button' className='min-w-0 truncate py-1 pl-3 hover:underline' onClick={() => setEditing(index)}>
            {describe(filter)}
          </button>
          <Button type='button' size='icon' variant='ghost' className='size-8' onClick={() => onChange(filters.filter((_, i) => i !== index))} aria-label={t('objects.removeFilter', { filter: describe(filter) })}>
            <Icons.close className='size-3.5' />
          </Button>
        </span>
      ))}
      <Button type='button' size='sm' variant='outline' aria-expanded={editing === filters.length} onClick={() => setEditing(editing === filters.length ? undefined : filters.length)}>
        <Icons.adjustments />
        {t('objects.addFilter')}
      </Button>
      {filters.length > 1 ? (
        <Button type='button' size='sm' variant='ghost' onClick={() => onChange([])}>
          {t('common.clearAll')}
        </Button>
      ) : null}
      {editing !== undefined ? (
        <FilterForm
          key={editing}
          fields={definition.fields}
          filter={filters[editing]}
          name={filters[editing]?.value ? valueName(filters[editing], names, records) : undefined}
          onCancel={() => setEditing(undefined)}
          onApply={(filter, name) => {
            if (name) {
              setNames((current) => ({ ...current, [String(filter.value)]: name }));
            }

            onChange(filters[editing] ? filters.map((f, i) => (i === editing ? filter : f)) : [...filters, filter]);
            setEditing(undefined);
          }}
        />
      ) : null}
    </div>
  );
}

/** 关联条件存的是对方的 ID：名称来自刚才的选择，刷新页面以后从查到的记录里取。 */
function valueName(filter: ObjectRecordFilter, names: Record<string, string>, records: ObjectRecordDto[]) {
  return names[String(filter.value)] ?? records.map((r) => r.links[filter.field]).find((l) => l?.id === filter.value)?.title ?? t('objects.chosenRecord');
}

function valueText(field: ObjectFieldDto, value: unknown, names: Record<string, string>, records: ObjectRecordDto[]) {
  switch (field.type) {
    case 'link':
      return t('objects.quotedName', { name: valueName({ field: field.key, value }, names, records) });
    case 'checkbox':
      return value === true ? t('common.yes') : t('common.no');
    case 'date':
      return formatDate(String(value));
    default:
      return t('objects.quotedValue', { value: String(value) });
  }
}

function FilterForm({
  fields,
  filter,
  name,
  onApply,
  onCancel,
}: {
  fields: ObjectFieldDto[];
  filter?: ObjectRecordFilter;
  name?: string;
  onApply: (filter: ObjectRecordFilter, name?: string) => void;
  onCancel: () => void;
}) {
  const [key, setKey] = useState(filter?.field ?? (fields.find((f) => f.type === 'select') ?? fields[0]).key);
  const field = fields.find((f) => f.key === key)!;
  const [operator, setOperator] = useState<ObjectFilterOperator>(filter?.operator ?? operatorsOf(field.type)[0]);
  const [value, setValue] = useState<string>(filter?.value === undefined ? (field.type === 'checkbox' ? 'true' : '') : String(filter.value));
  const [picked, setPicked] = useState(name);
  const needsValue = !valueless(operator);
  const complete = !needsValue || value.trim() !== '';

  const typed = () => (field.type === 'number' ? Number(value) : field.type === 'checkbox' ? value === 'true' : value.trim());
  const apply = () => complete && onApply({ field: key, operator, value: needsValue ? typed() : undefined }, field.type === 'link' ? picked : undefined);

  return (
    <div
      className='bg-card flex w-full flex-wrap items-center gap-2 rounded-md border p-3'
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onCancel();
        }
      }}
    >
      <Select
        value={key}
        onValueChange={(next) => {
          const type = fields.find((f) => f.key === next)!.type;
          setKey(next);
          setOperator(operatorsOf(type)[0]);
          setValue(type === 'checkbox' ? 'true' : '');
          setPicked(undefined);
        }}
      >
        <SelectTrigger className='min-w-40' aria-label={t('objects.filterField')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {fields.map((f) => (
            <SelectItem key={f.key} value={f.key}>
              {f.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={operator} onValueChange={(next) => setOperator(next as ObjectFilterOperator)}>
        <SelectTrigger className='min-w-28' aria-label={t('objects.filterOperator')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {operatorsOf(field.type).map((o) => (
            <SelectItem key={o} value={o}>
              {operatorLabels[o]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {needsValue ? (
        <div className='w-56 max-w-full'>
          {field.type === 'select' || field.type === 'multi_select' || field.type === 'checkbox' ? (
            <Select value={value} onValueChange={setValue}>
              <SelectTrigger className='w-full' aria-label={t('objects.filterValue')}>
                <SelectValue placeholder={t('common.pleaseChoose')} />
              </SelectTrigger>
              <SelectContent>
                {(field.type === 'checkbox' ? [['true', t('common.yes')], ['false', t('common.no')]] : field.options.map((o) => [o, o])).map(([option, text]) => (
                  <SelectItem key={option} value={option}>
                    {text}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : field.type === 'link' ? (
            <LinkPicker
              target={field.linkTarget!}
              value={value ? { id: value, name: picked ?? t('objects.chosenRecord') } : null}
              onChange={(record) => {
                setValue(record?.id ?? '');
                setPicked(record?.name);
              }}
            />
          ) : (
            <Input
              autoFocus
              aria-label={t('objects.filterValue')}
              type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
              step='any'
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  apply();
                }
              }}
            />
          )}
        </div>
      ) : null}
      <Button type='button' size='sm' disabled={!complete} onClick={apply}>
        {t('objects.apply')}
      </Button>
      <Button type='button' size='sm' variant='ghost' onClick={onCancel}>
        {t('common.cancel')}
      </Button>
    </div>
  );
}
