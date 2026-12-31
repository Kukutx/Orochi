'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import type { WorkflowDto } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';

/** 步骤里引用了 input.xxx 时才需要填参数，否则直接运行。 */
export function usesInput(workflow: WorkflowDto) {
  return JSON.stringify(workflow.steps).includes('input.');
}

export function RunWorkflowDialog({
  workflow,
  open,
  onOpenChange,
}: {
  workflow: WorkflowDto;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [text, setText] = useState('{\n  \n}');
  const [error, setError] = useState<string | null>(null);
  const start = useMutation({
    mutationFn: (input: unknown) => api.workflows.start(workflow.id, { input }),
    onSuccess: (run) => {
      onOpenChange(false);
      router.push(`/workflows/run?id=${run.id}`);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{t('workflows.runTitle', { name: workflow.name })}</DialogTitle>
          <DialogDescription>{t('workflows.inputHint')}</DialogDescription>
        </DialogHeader>
        <form
          className='grid gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            let input: unknown;
            try {
              input = text.trim() ? JSON.parse(text) : {};
            } catch {
              setError(t('workflows.badJson'));
              return;
            }

            if (typeof input !== 'object' || input === null || Array.isArray(input)) {
              setError(t('workflows.inputInvalid'));
              return;
            }

            setError(null);
            start.mutate(input);
          }}
        >
          <div className='grid gap-2'>
            <Label htmlFor='run-input'>{t('workflows.input')}</Label>
            <Textarea
              id='run-input'
              className='font-mono text-sm'
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={!!error}
            />
            {error ? <p className='text-destructive text-sm'>{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type='submit' disabled={start.isPending}>
              {t('workflows.run')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * 运行按钮：需要参数时弹窗填写，否则直接运行并打开运行详情。
 */
export function RunWorkflowButton({ workflow, size = 'sm', variant = 'outline' }: { workflow: WorkflowDto; size?: 'sm' | 'default'; variant?: 'outline' | 'default' }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const start = useMutation({
    mutationFn: () => api.workflows.start(workflow.id, {}),
    onSuccess: (run) => router.push(`/workflows/run?id=${run.id}`),
  });

  return (
    <>
      <Button size={size} variant={variant} disabled={start.isPending} onClick={() => (usesInput(workflow) ? setOpen(true) : start.mutate())}>
        {t('workflows.run')}
      </Button>
      {open ? <RunWorkflowDialog workflow={workflow} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
