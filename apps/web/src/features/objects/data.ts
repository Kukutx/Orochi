import { useQuery } from '@tanstack/react-query';
import type { ObjectDefinitionDto, ObjectFieldDto, ObjectFilterOperator, ObjectLinkDto, ObjectRecordDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { formatCustomValue } from '@/components/app/custom-fields';
import { useSession } from '@/components/app/session-provider';
import { catalogQueries } from '@/lib/catalogs';

/** 自己能看到的业务对象；没有权限或模块停用时不请求。 */
export function useObjectDefinitions() {
  const { can } = useSession();
  return useQuery({ ...catalogQueries.objects(), enabled: can('objects.view') });
}

export const objectPaths = {
  overview: '/objects',
  list: (key: string) => `/objects/list?key=${encodeURIComponent(key)}`,
  record: (key: string, id: string) => `/objects/view?key=${encodeURIComponent(key)}&id=${id}`,
  define: (key?: string) => (key ? `/objects/define?key=${encodeURIComponent(key)}` : '/objects/define'),
};

/** 业务对象作为关联目标时的写法，和后端 RecordLinks.TargetOf 一致。 */
export const targetOf = (key: string) => `object.${key}`;

const detailPages: Record<string, string> = {
  crm_company: '/crm/companies/view',
  crm_contact: '/crm/contacts/view',
  crm_deal: '/crm/deals/view',
  erp_product: '/erp/products/view',
  project: '/projects/view',
};

/** 关联的记录在哪个页面打开；没有详情页的（例如成员）返回 null。 */
export function linkHref(target: string, id: string) {
  if (target.startsWith('object.')) {
    return objectPaths.record(target.slice('object.'.length), id);
  }

  return Object.hasOwn(detailPages, target) ? `${detailPages[target]}?id=${id}` : null;
}

/** 关联的对方叫什么；看不到或已删除时说明原因。 */
export function linkTitle(link: ObjectLinkDto) {
  switch (link.status) {
    case 'found':
      return link.title ?? t('objects.untitled');
    case 'missing':
      return t('objects.deletedRecord');
    default:
      return t('objects.hiddenRecord');
  }
}

/** 一条记录的简短说明：列表里显示的前几个字段，用在关联卡片里。 */
export function recordSummary(definition: ObjectDefinitionDto, record: ObjectRecordDto, skipField?: string, count = 3) {
  const parts: string[] = [];
  for (const field of definition.fields) {
    if (parts.length >= count) {
      break;
    }

    if (field.key === skipField || !field.showInList || field.type === 'long_text' || field.type === 'checkbox') {
      continue;
    }

    const text = field.type === 'link' ? (record.links[field.key]?.title ?? null) : formatCustomValue(field, record.values[field.key]);
    if (text) {
      parts.push(text);
    }
  }

  return parts.join(' · ');
}

export const operatorLabels: Record<ObjectFilterOperator, string> = {
  get equals() { return t('objects.opEquals'); },
  get not_equals() { return t('objects.opNotEquals'); },
  get contains() { return t('objects.opContains'); },
  get at_least() { return t('objects.opAtLeast'); },
  get at_most() { return t('objects.opAtMost'); },
  get empty() { return t('objects.opEmpty'); },
  get not_empty() { return t('objects.opNotEmpty'); },
};

/** 每种字段能用的比较方式，第一个是默认；和后端 ObjectRecordHandlers.Supports 一致。 */
export function operatorsOf(type: ObjectFieldDto['type']): ObjectFilterOperator[] {
  switch (type) {
    case 'text':
    case 'long_text':
      return ['contains', 'equals', 'not_equals', 'empty', 'not_empty'];
    case 'number':
    case 'date':
      return ['at_least', 'at_most', 'equals', 'empty', 'not_empty'];
    case 'multi_select':
      return ['contains', 'empty', 'not_empty'];
    case 'checkbox':
      return ['equals'];
    default:
      return ['equals', 'not_equals', 'empty', 'not_empty'];
  }
}
