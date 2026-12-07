import { handleOperatorLogin } from '../server/handlers.js';

export function POST(request: Request): Promise<Response> {
  return handleOperatorLogin(request);
}
