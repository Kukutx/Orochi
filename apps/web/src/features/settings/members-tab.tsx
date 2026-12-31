'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AddMemberRequest, MemberDto, RoleDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { useConfirm } from '@/components/app/confirm-provider';
import { ErrorState } from '@/components/app/query-state';
import { useSession } from '@/components/app/session-provider';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatTime } from '@/lib/labels';
import { queryKeys } from '@/lib/query-keys';
import { RoleChecklist } from './role-checklist';

export function MembersTab() {
  const { can, session } = useSession();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const members = useQuery({ queryKey: queryKeys.members, queryFn: ({ signal }) => api.members.list(signal) });
  const roles = useQuery({ queryKey: queryKeys.roles, queryFn: ({ signal }) => api.roles.list(signal) });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<MemberDto | null>(null);
  const manage = can('platform.members.manage');
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.members });
  const remove = useMutation({ mutationFn: (id: string) => api.members.remove(id), meta: { successMessage: t('settings.memberRemoved') }, onSuccess: refresh });
  const toggle = useMutation({
    mutationFn: (m: MemberDto) =>
      api.members.update(m.membershipId, {
        roleIds: m.roleIds,
        organizationId: m.organizationId,
        status: m.status === 'active' ? 'suspended' : 'active',
      }),
    onSuccess: (_, m) => {
      toast.success(m.status === 'active' ? t('settings.memberDeactivated', { displayName: m.displayName }) : t('settings.memberActivated', { displayName: m.displayName }));
      return refresh();
    },
  });
  const roleNames = new Map(roles.data?.map((r) => [r.id, r.name]));

  return (
    <div className='space-y-4'>
      {manage ? (
        <div className='flex justify-end'>
          <Button onClick={() => setAdding(true)}>
            <Icons.add />
            {t('common.addMember')}
          </Button>
        </div>
      ) : null}
      {members.isError && !members.data ? <ErrorState query={members} /> : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('nouns.member')}</TableHead>
            <TableHead>{t('nouns.role')}</TableHead>
            <TableHead>{t('common.status')}</TableHead>
            <TableHead>{t('settings.joined')}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.isPending
            ? Array.from({ length: 3 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={5}>
                    <Skeleton className='h-9' />
                  </TableCell>
                </TableRow>
              ))
            : null}
          {members.data?.map((m) => (
            <TableRow key={m.membershipId}>
              <TableCell>
                <div className='font-medium'>
                  {m.displayName}
                  {m.isOwner ? <Badge className='ml-2'>{t('settings.owner')}</Badge> : null}
                </div>
                <div className='text-muted-foreground text-xs'>{m.email}</div>
              </TableCell>
              <TableCell className='space-x-1'>
                {m.roleIds.map((id) => (
                  <Badge key={id} variant='secondary'>
                    {roleNames.get(id) ?? t('nouns.role')}
                  </Badge>
                ))}
              </TableCell>
              <TableCell>{m.status === 'active' ? t('common.active') : t('settings.deactivated')}</TableCell>
              <TableCell className='text-muted-foreground'>{formatTime(m.joinedAt)}</TableCell>
              <TableCell className='text-right'>
                {manage && !m.isOwner && m.userId !== session?.user.id ? (
                  <div className='flex justify-end gap-1'>
                    <Button size='sm' variant='ghost' onClick={() => setEditing(m)}>
                      {t('nouns.roles')}
                    </Button>
                    <Button size='sm' variant='ghost' disabled={toggle.isPending} onClick={() => toggle.mutate(m)}>
                      {m.status === 'active' ? t('settings.deactivate') : t('settings.activate')}
                    </Button>
                    <Button
                      size='sm'
                      variant='ghost'
                      disabled={remove.isPending}
                      aria-label={t('settings.removeMember', { displayName: m.displayName })}
                      onClick={() => void confirm({ title: t('settings.removeMemberTitle', { displayName: m.displayName }), confirmLabel: t('settings.remove') }).then((ok) => ok && remove.mutate(m.membershipId))}
                    >
                      <Icons.trash />
                    </Button>
                  </div>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <AddMemberDialog open={adding} onOpenChange={setAdding} roles={roles.data ?? []} />
      {editing ? <EditRolesDialog member={editing} roles={roles.data ?? []} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function AddMemberDialog({ open, onOpenChange, roles }: { open: boolean; onOpenChange: (open: boolean) => void; roles: RoleDto[] }) {
  const queryClient = useQueryClient();
  const empty: AddMemberRequest = { email: '', displayName: '', password: '', roleIds: [] };
  const [form, setForm] = useState<AddMemberRequest>(empty);
  const add = useMutation({
    mutationFn: () => api.members.add({ ...form, password: form.password || undefined }),
    onSuccess: async (added) => {
      toast.success(t('settings.memberAdded', { displayName: added.displayName }));
      await queryClient.invalidateQueries({ queryKey: queryKeys.members });
      setForm(empty);
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('common.addMember')}</DialogTitle>
        </DialogHeader>
        <form
          className='grid gap-4'
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <div className='grid gap-2'>
            <Label htmlFor='member-email'>{t('common.email')}</Label>
            <Input id='member-email' type='email' required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='member-name'>{t('settings.displayName')}</Label>
            <Input id='member-name' required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='member-password'>{t('settings.initialPassword')}</Label>
            <Input
              id='member-password'
              type='password'
              value={form.password ?? ''}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={t('settings.initialPasswordHint')}
            />
          </div>
          <div className='grid gap-2'>
            <Label>{t('nouns.role')}</Label>
            <RoleChecklist roles={roles} value={form.roleIds} onChange={(roleIds) => setForm({ ...form, roleIds })} />
          </div>
          <DialogFooter>
            <Button type='submit' disabled={add.isPending}>
              {t('common.add')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditRolesDialog({ member, roles, onClose }: { member: MemberDto; roles: RoleDto[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [roleIds, setRoleIds] = useState(member.roleIds);
  const save = useMutation({
    mutationFn: () => api.members.update(member.membershipId, { roleIds, organizationId: member.organizationId, status: member.status }),
    meta: { successMessage: t('settings.roleUpdated') },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.members });
      onClose();
    },
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('settings.rolesOf', { displayName: member.displayName })}</DialogTitle>
        </DialogHeader>
        <RoleChecklist roles={roles} value={roleIds} onChange={setRoleIds} />
        <DialogFooter>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
