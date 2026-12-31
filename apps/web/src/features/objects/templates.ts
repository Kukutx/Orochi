import type { SaveObjectFieldItem } from '@ainative/api-client';
import { t } from '@ainative/i18n';

export interface ObjectTemplate {
  key: string;
  name: string;
  icon: string;
  titleLabel: string;
  numberPrefix: string;
  description: string;
  fields: SaveObjectFieldItem[];
}

type Extra = Partial<Omit<SaveObjectFieldItem, 'key' | 'label' | 'type'>>;

const field = (key: string, label: string, type: SaveObjectFieldItem['type'], extra: Extra = {}): SaveObjectFieldItem => ({
  key,
  label,
  type,
  options: [],
  required: false,
  description: '',
  showInList: type !== 'long_text',
  ...extra,
});

/** 常见业务的起点，选了以后照样可以改。关联的模块没有启用时，那个字段不会带上。 */
export function objectTemplates(): ObjectTemplate[] {
  const note = field('note', t('common.note'), 'long_text');
  return [
  {
    key: 'equipment',
    name: t('templates.equipment'),
    icon: 'tool',
    titleLabel: t('templates.equipmentName'),
    numberPrefix: '',
    description: t('templates.equipmentHint'),
    fields: [
      field('code', t('templates.assetNumber'), 'text'),
      field('status', t('common.status'), 'select', { options: [t('templates.inStock'), t('templates.inUse'), t('templates.inRepair'), t('templates.scrapped')], required: true }),
      field('keeper', t('templates.keeper'), 'link', { linkTarget: 'member' }),
      field('bought_on', t('templates.boughtOn'), 'date'),
      field('price', t('templates.boughtFor'), 'number'),
      note,
    ],
  },
  {
    key: 'rental_order',
    name: t('templates.rental'),
    icon: 'receipt',
    titleLabel: t('erp.orderNumber'),
    numberPrefix: t('templates.rentalPrefix'),
    description: t('templates.rentalHint'),
    fields: [
      field('customer', t('nouns.customer'), 'link', { linkTarget: 'crm_company' }),
      field('item', t('templates.rentedItem'), 'text', { required: true }),
      field('status', t('common.status'), 'select', { options: [t('templates.toHandOver'), t('templates.rentedOut'), t('templates.returned'), t('templates.cancelled')], required: true }),
      field('starts_on', t('common.startDate'), 'date', { required: true }),
      field('ends_on', t('templates.returnDate'), 'date'),
      field('amount', t('templates.rent'), 'number'),
      field('handler', t('templates.handler'), 'link', { linkTarget: 'member' }),
      note,
    ],
  },
  {
    key: 'membership',
    name: t('templates.membership'),
    icon: 'badge',
    titleLabel: t('crm.personName'),
    numberPrefix: '',
    description: t('templates.membershipHint'),
    fields: [
      field('phone', t('templates.mobile'), 'text', { required: true }),
      field('level', t('templates.level'), 'select', { options: [t('templates.levelBasic'), t('templates.levelSilver'), t('templates.levelGold')], required: true }),
      field('joined_on', t('templates.joinedOn'), 'date'),
      field('expires_on', t('templates.expiresOn'), 'date'),
      field('balance', t('templates.balance'), 'number'),
      note,
    ],
  },
  {
    key: 'appointment',
    name: t('templates.booking'),
    icon: 'calendar',
    titleLabel: t('templates.bookingNumber'),
    numberPrefix: t('templates.bookingPrefix'),
    description: t('templates.bookingHint'),
    fields: [
      field('contact', t('nouns.contact'), 'link', { linkTarget: 'crm_contact' }),
      field('visits_on', t('common.date'), 'date', { required: true }),
      field('time_slot', t('templates.timeSlot'), 'text', { description: t('templates.timeSlotExample') }),
      field('status', t('common.status'), 'select', { options: [t('templates.booked'), t('templates.arrived'), t('templates.cancelled'), t('templates.noShow')], required: true }),
      field('staff', t('templates.receivedBy'), 'link', { linkTarget: 'member' }),
      note,
    ],
  },
  {
    key: 'contract',
    name: t('objects.contract'),
    icon: 'certificate',
    titleLabel: t('templates.contractName'),
    numberPrefix: '',
    description: t('templates.contractHint'),
    fields: [
      field('counterparty', t('templates.otherParty'), 'link', { linkTarget: 'crm_company' }),
      field('status', t('common.status'), 'select', { options: [t('templates.drafting'), t('templates.inApproval'), t('templates.inForce'), t('templates.ended')], required: true }),
      field('amount', t('common.amount'), 'number'),
      field('signed_on', t('templates.signedOn'), 'date'),
      field('expires_on', t('templates.expiresOn'), 'date'),
      field('owner', t('common.owner'), 'link', { linkTarget: 'member' }),
      note,
    ],
  },
  {
    key: 'service_ticket',
    name: t('templates.serviceTicket'),
    icon: 'clipboard',
    titleLabel: t('erp.orderNumber'),
    numberPrefix: t('templates.serviceTicketPrefix'),
    description: t('templates.serviceTicketHint'),
    fields: [
      field('customer', t('nouns.customer'), 'link', { linkTarget: 'crm_company' }),
      field('kind', t('common.type'), 'select', { options: [t('templates.repair'), t('templates.complaint'), t('templates.question')], required: true }),
      field('status', t('common.status'), 'select', { options: [t('approvals.pending'), t('templates.inProgress'), t('templates.solved'), t('templates.closed')], required: true }),
      field('assignee', t('templates.assignee'), 'link', { linkTarget: 'member' }),
      field('due_on', t('templates.dueOn'), 'date'),
      field('content', t('templates.problem'), 'long_text', { required: true }),
    ],
  },
];
}
