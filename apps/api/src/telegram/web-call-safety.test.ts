import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';

describe('llamadas web sin motor de medios', () => {
  it.each([false, true])('no llama al contacto ni finge éxito (video=%s)', async video => {
    const invoke = vi.fn();
    const context = { selfId: () => '42', invoke } as unknown as WebOperationContext;
    await expect(executeWebOperation(context, 'call.open', { userId: '50', video })).rejects.toThrow('Falta integrar el motor de medios');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('retomar una llamada no crea otra llamada', async () => {
    const invoke = vi.fn();
    const context = { selfId: () => '42', invoke } as unknown as WebOperationContext;
    await expect(executeWebOperation(context, 'call.open', { id: '50', resume: true })).rejects.toThrow('aún no están disponibles');
    expect(invoke).not.toHaveBeenCalled();
  });
});
