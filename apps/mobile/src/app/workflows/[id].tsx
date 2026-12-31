import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { sessionCan, type WorkflowStep } from '@ainative/api-client';
import { t } from '@ainative/i18n';
import { Button, Card, Field, Muted } from '@/components/ui';
import { getApi } from '@/lib/api';
import { formatTime, workflowRunStatus, workflowStepKind, workflowTriggerKind } from '@/lib/labels';
import { usePalette } from '@/lib/theme';

export default function WorkflowDetailScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [inputText, setInputText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const session = useQuery({ queryKey: ['session'], queryFn: ({ signal }) => getApi().auth.session(signal) });
  const detail = useQuery({ queryKey: ['workflows', id], queryFn: ({ signal }) => getApi().workflows.get(id, signal) });
  const runs = useQuery({
    queryKey: ['workflow-runs', { workflowId: id }],
    queryFn: ({ signal }) => getApi().workflows.runs(id, undefined, 1, 20, signal),
  });
  const start = useMutation({
    mutationFn: (input: unknown) => getApi().workflows.start(id, { input }),
    onSuccess: (run) => router.push({ pathname: '/workflows/runs/[id]', params: { id: run.id } }),
  });

  if (!detail.data) {
    return <View style={[styles.flex, { backgroundColor: p.background }]} />;
  }

  const workflow = detail.data;
  // 步骤里引用了 input.xxx 时才需要填写运行参数。
  const needsInput = JSON.stringify(workflow.steps).includes('input.');
  const run = () => {
    let input: unknown = {};
    if (inputText.trim()) {
      try {
        input = JSON.parse(inputText);
      } catch {
        setInputError(t('workflows.badJsonShort'));
        return;
      }
    }

    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      setInputError(t('workflows.inputInvalidShort'));
      return;
    }

    setInputError(null);
    start.mutate(input);
  };

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: p.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: workflow.name }} />
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps='handled'
        refreshControl={<RefreshControl refreshing={detail.isRefetching} onRefresh={() => void Promise.all([detail.refetch(), runs.refetch()])} />}
      >
        <Text style={[styles.title, { color: p.text }]}>{workflow.name}</Text>
        <Muted>
          {workflow.isEnabled ? t('common.enabled') : t('common.disabled')} · {workflowTriggerKind[workflow.trigger.kind ?? 'manual']}
          {workflow.nextRunAt ? t('workflows.nextTail', { time: formatTime(workflow.nextRunAt) }) : ''}
        </Muted>
        {workflow.description ? <Text style={{ color: p.text, fontSize: 15, lineHeight: 22 }}>{workflow.description}</Text> : null}
        <Muted>{t('workflows.runsAsLine', { name: workflow.owner.name ?? '—' })}</Muted>

        <Card>
          <Text style={[styles.section, { color: p.text }]}>{t('nouns.steps')}</Text>
          <StepLines steps={workflow.steps} depth={0} />
        </Card>

        {sessionCan(session.data, 'workflows.run') ? (
          <View style={styles.gap}>
            {needsInput ? (
              <Field
                label={t('workflows.inputJsonLabel')}
                value={inputText}
                onChangeText={setInputText}
                multiline
                placeholder={t('workflows.inputExampleMobile')}
                style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }}
              />
            ) : null}
            {inputError ? <Text style={{ color: p.danger }}>{inputError}</Text> : null}
            <Button title={t('workflows.runNow')} onPress={run} loading={start.isPending} />
          </View>
        ) : null}

        <Text style={[styles.section, { color: p.text }]}>{t('nouns.workflowRuns')}</Text>
        {runs.data?.items.length ? (
          runs.data.items.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => router.push({ pathname: '/workflows/runs/[id]', params: { id: r.id } })}
              style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}
            >
              <View style={styles.row}>
                <Text style={{ color: p.text, fontWeight: '500' }}>{workflowRunStatus[r.status]}</Text>
                <Muted>{formatTime(r.startedAt ?? r.createdAt)}</Muted>
              </View>
              <Muted>
                {workflowTriggerKind[r.triggerKind]}
                {r.triggeredBy.name ? ` · ${r.triggeredBy.name}` : ''} · {Math.min(r.currentStep, r.stepCount)}/{r.stepCount}
              </Muted>
              {r.error ? (
                <Text style={{ color: p.danger }} numberOfLines={2}>
                  {r.error}
                </Text>
              ) : null}
            </Pressable>
          ))
        ) : (
          <Muted>{t('workflows.neverRunYet')}</Muted>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** 步骤定义，分支和遍历里的步骤缩进列在下面。 */
function StepLines({ steps, depth }: { steps: WorkflowStep[]; depth: number }) {
  const p = usePalette();
  return steps.map((step, index) => (
    <View key={step.key} style={{ marginLeft: depth * 14 }}>
      <Text style={{ color: p.text, lineHeight: 22 }}>
        {index + 1}. {step.name}
        <Text style={{ color: p.muted }}> · {workflowStepKind[step.kind ?? 'action']}</Text>
      </Text>
      {step.kind === 'branch'
        ? step.branches?.map((branch, b) => (
            <View key={b} style={{ marginLeft: (depth + 1) * 14 }}>
              <Muted>
                {t('workflows.namePrefix', { name: branch.name })}{branch.when || t('workflows.otherwise')}
              </Muted>
              <StepLines steps={branch.steps ?? []} depth={1} />
            </View>
          ))
        : null}
      {step.kind === 'for_each' ? (
        <View style={{ marginLeft: (depth + 1) * 14 }}>
          <Muted>{t('workflows.loopOver', { items: step.items ?? '' })}</Muted>
          <StepLines steps={step.steps ?? []} depth={1} />
        </View>
      ) : null}
    </View>
  ));
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12 },
  gap: { gap: 10 },
  title: { fontSize: 22, fontWeight: '700' },
  section: { fontSize: 16, fontWeight: '600', marginTop: 4 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
});
