import { startupError } from '../server/startupError.js';

export async function POST(request: Request): Promise<Response> {
  try {
    const { handleOperatorLogin } = await import('../server/handlers.js');
    return await handleOperatorLogin(request);
  } catch (err) {
    return startupError(err);
  }
}
