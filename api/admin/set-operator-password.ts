import { handleSetOperatorPassword } from '../../server/handlers.js';

export function POST(request: Request): Promise<Response> {
  return handleSetOperatorPassword(request);
}
