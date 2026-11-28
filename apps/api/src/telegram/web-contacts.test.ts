import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import type { TdValue } from './web-text';
import {
  CONTACTS_IMPORT_EMPTY, CONTACTS_IMPORT_MAX, CONTACT_NAME_LIMIT, importContact, importContacts, importMatched, importPhone,
} from './web-contacts';

/** `ContactSync.normalize:72-77`, renglón a renglón. */
describe('el número que la agenda puede importar', () => {
  it('quita los separadores y exige un solo más inicial', () => {
    expect(importPhone('+34 600 123 456')).toBe('+34600123456');
    expect(importPhone('  +34(600)123-456  ')).toBe('+34600123456');
    expect(importPhone('0034600123456')).toBe('');
    expect(importPhone('34600123456')).toBe('');
    expect(importPhone('+34+600123456')).toBe('');
    expect(importPhone('+34 600 123 456 ext. 9')).toBe('+346001234569');
  });

  it('mide los dígitos entre siete y quince', () => {
    expect(importPhone('+1234566')).toBe('+1234566');
    expect(importPhone('+123456')).toBe('');
    expect(importPhone('+123456789012345')).toBe('+123456789012345');
    expect(importPhone('+1234567890123456')).toBe('');
    expect(importPhone(undefined)).toBe('');
    expect(importPhone(null)).toBe('');
  });
});

describe('la ficha tal la arma ContactSync.read:62-65', () => {
  it('parte el nombre por el primer espacio y rellena el hueco', () => {
    expect(importContact('Ana Pérez', '+34600123456')).toEqual({ phone: '+34600123456', first_name: 'Ana', last_name: 'Pérez' });
    expect(importContact('Ana', '+34600123456')).toEqual({ phone: '+34600123456', first_name: 'Ana', last_name: '' });
    expect(importContact('Ana  Pérez  García', '+34600123456')?.last_name).toBe('Pérez García');
    expect(importContact('   ', '+34600123456')?.first_name).toBe('Contacto');
    expect(importContact(null, '+34600123456')?.first_name).toBe('Contacto');
  });

  it('recorta los dos nombres a sesenta y cuatro', () => {
    const ficha = importContact(`${'a'.repeat(80)} ${'b'.repeat(80)}`, '+34600123456');
    expect([ficha?.first_name.length, ficha?.last_name.length]).toEqual([CONTACT_NAME_LIMIT + 1, CONTACT_NAME_LIMIT + 1]); // HH: `ContactSync.java:63` y `:64` recortan con punto, y la web hace lo mismo.
  });

  it('un número que no pasa `normalize` no produce ficha', () => {
    expect(importContact('Ana', '900123456')).toBeNull();
    expect(importContact('Ana', '')).toBeNull();
  });
});

describe('la lista que llega del navegador', () => {
  it('deja el primero de cada número y corta en doscientos', () => {
    const rows = importContacts([
      { name: 'Ana', phone: '+34 600 123 456' },
      { name: 'Otro Ana', phone: '+34(600)123-456' },
      { name: 'Sin número', phone: '900 123 456' },
      { name: 'Bea', phone: '+34600987654' },
    ]);
    expect(rows).toEqual([
      { _: 'importedContact', phone_number: '+34600123456', first_name: 'Ana', last_name: '' },
      { _: 'importedContact', phone_number: '+34600987654', first_name: 'Bea', last_name: '' },
    ]);
    const muchas = importContacts(Array.from({ length: CONTACTS_IMPORT_MAX + 40 }, (_, index) => ({ name: `C${index}`, phone: `+3460000${String(index).padStart(4, '0')}` })));
    expect(muchas).toHaveLength(CONTACTS_IMPORT_MAX);
  });

  it('un nombre partido en dos campos sigue valiendo', () => {
    expect(importContacts([{ firstName: 'Ana', lastName: 'Pérez', phone: '+34600123456' }])[0].first_name).toBe('Ana');
    expect(importContacts([{ firstName: 'Ana', lastName: 'Pérez', phone: '+34600123456' }])[0].last_name).toBe('Pérez');
    expect(importContacts([])).toEqual([]);
  });

  it('solo cuentan los identificadores mayores que cero', () => {
    expect(importMatched(['123', '0', '456', null])).toBe(2);
    expect(importMatched([])).toBe(0);
  });
});

describe('el brazo `contacts.import` del gateway', () => {
  function caja(userIds: string[] = ['123', '0', '456']) {
    const invoke = vi.fn(async (query: TdValue) => (query._ === 'importContacts' ? { _: 'ok', user_ids: userIds } : {}) as TdValue);
    const context = { invoke, selfId: () => '9', activeId: () => '100' } as unknown as WebOperationContext;
    return { context, invoke };
  }

  it('devuelve el par que la pantalla lee', async () => {
    const cajaPrueba = caja();
    expect(await executeWebOperation(cajaPrueba.context, 'contacts.import', {
      contacts: [{ name: 'Ana Pérez', phone: '+34 600 123 456' }, { name: 'Bea', phone: 'mal' }],
    })).toEqual({ selected: 1, matched: 2 });
    expect(cajaPrueba.invoke.mock.calls[0][0]).toEqual({
      _: 'importContacts',
      contacts: [{ _: 'importedContact', phone_number: '+34600123456', first_name: 'Ana', last_name: 'Pérez' }],
    });
  });

  it('si ningún número vale, se niega con su frase y no se llama a Telegram', async () => {
    const cajaPrueba = caja();
    await expect(executeWebOperation(cajaPrueba.context, 'contacts.import', { contacts: [{ name: 'Ana', phone: '900123456' }] }))
      .rejects.toThrow(CONTACTS_IMPORT_EMPTY);
    await expect(executeWebOperation(cajaPrueba.context, 'contacts.import', {})).rejects.toThrow(CONTACTS_IMPORT_EMPTY);
    expect(cajaPrueba.invoke).not.toHaveBeenCalled();
  });
});
