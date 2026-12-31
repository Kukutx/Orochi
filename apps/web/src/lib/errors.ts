import { toProblem } from '@ainative/api-client';
import { t } from '@ainative/i18n';

/**
 * 给用户看的错误说明：后端返回的中文提示；连不上服务器，或者返回的不是平台的标准错误（例如网关报错）时给出通用说明，
 * 不把生成客户端的英文异常信息直接展示出来。
 */
export function errorMessage(error: unknown) {
  const problem = toProblem(error);
  if (problem.status === 0) {
    return t('errors.unreachable');
  }

  if (problem.code === 'unknown') {
    if (problem.status === 403) {
      return t('errors.forbidden');
    }

    if (problem.status === 404) {
      return t('errors.notFound');
    }

    return problem.status >= 500 ? t('errors.server', { status: problem.status }) : t('errors.request', { status: problem.status });
  }

  return problem.title;
}

/** 写操作失败时的提示：参数校验失败时列出前几条具体原因，否则同 errorMessage。 */
export function mutationErrorMessage(error: unknown) {
  const reasons = Object.values(toProblem(error).errors ?? {}).flat();
  return reasons.length ? reasons.slice(0, 3).join(' ') : errorMessage(error);
}
