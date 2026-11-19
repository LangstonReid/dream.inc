import {z} from 'zod';

export class CaptureStageError extends Error {
  constructor(
    readonly stage:'prepare_entry'|'commit_membership',
    cause:unknown,
    readonly side?:'dream'|'give',
    readonly position?:number,
  ) {
    super('Profile save operation failed', {cause});
  }
}

// Never log error messages, stacks, payloads, validation values or provider output.
export function captureFailureDiagnostic(error:unknown) {
  const cause=error instanceof CaptureStageError?error.cause:error;
  const message=cause instanceof Error?cause.message:'';
  const code=cause&&typeof cause==='object'&&'code' in cause?cause.code:null;
  const kind=cause instanceof z.ZodError?'validation':
    /^Classifier (?:omitted|populated|returned|contradicted|validation)/.test(message)?'classifier_validation':
    message==='Provider returned no structured data'||cause instanceof SyntaxError?'provider_output':
    message==='Classifier schema rejected by provider'?'provider_schema':
    /^Provider request failed \(\d{3}\)$/.test(message)?'provider_http':
    /budget|cap exceeded|100-cent cap|trial is closed/i.test(message)?'budget':
    typeof code==='string'&&/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(code)?'database':'unknown';
  return {
    kind,
    ...(kind==='database'?{database_code:code}:{}),
    ...(error instanceof CaptureStageError?{
      stage:error.stage,side:error.side,position:error.position,
    }:{}),
  };
}
