import { providerMode } from '../config.js';
import { OpenAIProvider } from './openai.js';
import { StubProvider } from './stub.js';
import type { AIProvider } from './types.js';
export function providerForScope(scope:string):AIProvider {
  return providerMode()==='openai'?new OpenAIProvider(scope):new StubProvider();
}
