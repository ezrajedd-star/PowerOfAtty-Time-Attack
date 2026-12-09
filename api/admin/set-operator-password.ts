import { startupError } from '../../server/startupError.js';

export async function POST(request: Request): Promise<Response> {
  try {
    const { handleSetOperatorPassword } = await import('../../server/handlers.js');
    return await handleSetOperatorPassword(request);
  } catch (err) {
    return startupError(err);
  }
}
