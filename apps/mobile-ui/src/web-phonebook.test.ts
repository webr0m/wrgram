import { describe, expect, it, vi } from 'vitest';

/**
 * El `.vcf` es lo que el navegador sabe leer de una agenda. `parseVcf` no intenta ser un lector RFC 6350
 * completo: toma lo que exportan Google, Apple y Outlook (`FN`, `TEL;TYPE=…`, líneas plegadas) y deja el resto,
 * que es lo que `NativeBridge.java:1829` tampoco mostraría.
 */
const importar = async (file: unknown) => {
  vi.resetModules();
  vi.doMock('./web-attachments', () => ({ choose: vi.fn(async () => (file ? [file] : [])) }));
  const { phonebookOperation } = await import('./web-phonebook');
  return await phonebookOperation();
};

const archivo = (name: string, body: string, type = 'text/vcard') => ({
  name, type, size: body.length, text: async () => body,
}) as unknown as File;

describe('las fichas de un .vcf', () => {
  it('toma el nombre para mostrar y el número', async () => {
    const vcf = 'BEGIN:VCARD\nVERSION:3.0\nFN:Ana Pérez\nTEL;TYPE=CELL,VOICE:+34 600 123 456\nEND:VCARD\n';
    expect(await importar(archivo('contactos.vcf', vcf))).toEqual({ contacts: [{ name: 'Ana Pérez', phone: '+34 600 123 456' }] });
  });

  it('un número móvil manda sobre los demás de la ficha', async () => {
    const vcf = ['BEGIN:VCARD', 'FN:Bea', 'TEL;TYPE=WORK:+34911000000', 'TEL;TYPE=CELL:+34600222333', 'TEL:+34911999999', 'END:VCARD'].join('\r\n');
    expect((await importar(archivo('agenda.VCF', vcf)))?.contacts[0].phone).toBe('+34600222333');
  });

  it('despliega las líneas que siguen con espacio o tabulador', async () => {
    const vcf = 'BEGIN:VCARD\nFN:Muy\n Largo\nTEL;TYPE=CELL:+34600111\n 222\nEND:VCARD\n';
    expect((await importar(archivo('plegado.vcf', vcf)))?.contacts).toEqual([{ name: 'MuyLargo', phone: '+34600111222' }]);
  });

  it('unta varias fichas y suelta las que no tienen teléfono', async () => {
    const vcf = ['BEGIN:VCARD', 'FN:Sin número', 'END:VCARD', 'BEGIN:VCARD', 'TEL;TYPE=CELL:+34600444555', 'END:VCARD'].join('\n');
    expect((await importar(archivo('dos.vcf', vcf)))?.contacts).toEqual([{ name: '', phone: '+34600444555' }]);
  });

  it('corta en los doscientos de `ContactSync.MAX_CONTACTS`', async () => {
    const vcf = Array.from({ length: 260 }, (_, index) => `BEGIN:VCARD\nFN:C${index}\nTEL:+34600${String(index).padStart(6, '0')}\nEND:VCARD`).join('\n');
    expect((await importar(archivo('muchos.vcf', vcf)))?.contacts).toHaveLength(200);
  });
});

describe('lo que el navegador no puede leer', () => {
  it('cerrar el selector no es un error: `finishContactsImport:1830` responde sin nada', async () => {
    expect(await importar(null)).toBeNull();
  });

  it('un archivo que no es una agenda se niega por su nombre', async () => {
    await expect(importar(archivo('amigos.csv', 'a,b', 'text/csv'))).rejects.toThrow('Elige un archivo de contactos exportado (.vcf).');
    await expect(importar(archivo('agenda.txt', 'x'.repeat(5 * 1024 * 1024), 'text/plain'))).rejects.toThrow('Elige un archivo de contactos exportado (.vcf).');
  });

  it('una agenda sin ningún teléfono también se niega', async () => {
    await expect(importar(archivo('vacío.vcf', 'BEGIN:VCARD\nFN:Ana\nEND:VCARD'))).rejects.toThrow('El archivo no trae ninguna ficha con número de teléfono.');
  });
});
