import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { dataCodewords, functionGrid, interleave, penalty, qrLoginImage, qrMatrix, qrPng, rawDataModules, rsSyndromes, zigzagCells } from './web-qr';
import { indice as indiceDe } from '../../../mobile-ui/src/agujas';

/**
 * Ronda EF: el dibujante del QR de acceso. `QrCodeImage.java:18-21` es el modelo: solo cadenas `tg://login?`,
 * nunca más largas de dos mil cuarenta y ocho, y un PNG que sale en base sesenta y cuatro. Lo que ZXing hace en
 * Java está escrito aquí a mano, así que las pruebas no se conforman con que el archivo se parezca a sí mismo:
 * leen la matriz como la leería un escáner —formato, máscara, zigzag, bloques—, exigen que el mensaje vuelva
 * igual y que el Reed–Solomon cuadre en sus síndromes.
 */

const ENLACE = 'tg://login?token=AgBh1234567890abcdefghijKLMNOPQRSTUVWXYZ_-0123456789';
const FLIP = [
  (x: number, y: number) => (x + y) % 2 === 0,
  (_x: number, y: number) => y % 2 === 0,
  (x: number) => x % 3 === 0,
  (x: number, y: number) => (x + y) % 3 === 0,
  (x: number, y: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Vuelve a recorrer la matriz como la recorre un lector: quita la máscara y saca las palabras como vienen. */
function escanea(value: string, mask: number, version: number) {
  const modules = qrMatrix(value, mask)!.modules;
  const grid = functionGrid(version);
  const raw = ((): number => {
    let bits = 0;
    const leidos: boolean[] = [];
    for (let i = 0; i <= 5; i++) leidos.push(modules[i][8]);
    leidos.push(modules[7][8], modules[8][8], modules[8][7]);
    for (let i = 9; i < 15; i++) leidos.push(modules[8][14 - i]);
    leidos.forEach((cell, i) => { if (cell) bits |= 1 << i; });
    return bits;
  })();
  const flip = FLIP[mask];
  const bits: boolean[] = [];
  // El orden lo da el propio dibujante: si la prueba recorriera la rejilla a su manera, un orden torcido daría
  // verde aquí y código ilegible en el teléfono. Lo que se comprueba contra un lector ajeno está más abajo.
  for (const [x, y] of zigzagCells(modules.length, grid.reserved)) bits.push(modules[y][x] !== flip(x, y));
  const words: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    let word = 0;
    for (let j = 0; j < 8; j++) word = (word << 1) | (bits[i + j] ? 1 : 0);
    words.push(word);
  }
  let bch = raw ^ 0x5412;
  for (let i = 14; i >= 10; i--) if ((bch >>> i) & 1) bch ^= 0x537 << (i - 10);
  const descifrado = raw ^ 0x5412;
  return { modules, bits, words, formato: { nivel: (descifrado >>> 13) & 3, mascara: (descifrado >>> 10) & 7, bch } };
}
/** Tablas del estándar nivel L que el módulo copia: palabras de corrección y bloques, de la versión uno a la nueve. */
const CORRECCION = [7, 10, 15, 20, 26, 18, 20, 24, 30], BLOQUES = [1, 1, 1, 1, 1, 2, 2, 2, 2];
/** Devuelve la secuencia entrelazada al orden de bloque por bloque, tal y como el lector la reordena. */
function desentrelaza(palabras: number[], version: number): number[][] {
  const total = Math.floor(rawDataModules(version) / 8);
  const blocks = BLOQUES[version - 1], ec = CORRECCION[version - 1];
  const cortos = blocks - (total % blocks), base = Math.floor(total / blocks) - ec;
  const grupos: number[][] = Array.from({ length: blocks }, () => []);
  let i = 0;
  for (let ronda = 0; ronda <= base; ronda++) for (let j = 0; j < blocks; j++) if (ronda < base || j >= cortos) grupos[j].push(palabras[i++]);
  for (let ronda = 0; ronda < ec; ronda++) for (let j = 0; j < blocks; j++) grupos[j].push(palabras[i++]);
  return grupos;
}
/** El mensaje no cae en frontera de palabra: modo (4 bits) + contador (8) dejan doce bits delante. */
const mensaje = (bits: boolean[], largo: number) => {
  const salida: number[] = [];
  for (let i = 0; i < largo; i++) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | (bits[12 + i * 8 + j] ? 1 : 0);
    salida.push(byte);
  }
  return salida;
};

describe('el dibujante del QR', () => {
  it('dibuja el enlace de acceso como lo dibuja el puente', () => {
    const image = qrLoginImage(ENLACE);
    expect(typeof image).toBe('string');
    expect(image?.startsWith('data:image/png;base64,')).toBe(true);
    const png = Buffer.from(image!.slice(indiceDe(image!, ',') + 1), 'base64');
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(png.length).toBeLessThan(9000); // Cuatro módulos de margen y ocho por módulo, sin frase de relleno.
  });
  it('no dibuja nada que no sea un enlace de acceso, ni uno interminable', () => {
    for (const link of [undefined, null, 42, '', 'https://t.me/x', 'tg://user?id=1', 'tg://login?token=x'.padEnd(2049, 'y')]) {
      expect(qrLoginImage(link), String(link)).toBeUndefined();
    }
    expect(qrLoginImage('tg://login?')).toContain('data:image/png;base64,'); // El prefijo solo también es enlace.
  });
  it('se queda el enlace dentro del proceso', () => {
    const image = qrLoginImage(ENLACE)!;
    const png = Buffer.from(image.slice(indiceDe(image, ',') + 1), 'base64');
    expect(png.includes(Buffer.from('tg://login'))).toBe(false);
    expect(png.includes(Buffer.from(ENLACE))).toBe(false);
    expect(png.includes(Buffer.from(ENLACE.slice(0, 17)))).toBe(false);
  });
});

describe('la matriz, leída como la leería un escáner', () => {
  it('elige la versión justa y se rinde antes de la diez', () => {
    expect(qrMatrix('tg://login?abcdef')?.version).toBe(1); // Diecisiete bytes: el techo justo de la versión uno.
    expect(qrMatrix(ENLACE)?.version).toBe(4);
    const llena = 'tg://login?token=' + 'a'.repeat(dataCodewords(9) - 19); // Diecisiete del prefijo, dos del contador y el terminador.
    expect(qrMatrix(llena)?.version).toBe(9);
    expect(qrMatrix(`${llena}a`)).toBeUndefined();
  });
  it('anuncia nivel L en las ocho máscaras y su BCH cuadra', () => {
    for (let mask = 0; mask < 8; mask++) {
      const scan = escanea(ENLACE, mask, 4);
      expect(scan.formato.nivel, `nivel de la máscara ${mask}`).toBe(0b01);
      expect(scan.formato.bch, `BCH de la máscara ${mask}`).toBe(0);
    }
  });
  it('devuelve el mensaje idéntico por el zigzag y la máscara', () => {
    for (const value of ['tg://login?token=corto', ENLACE, 'tg://login?token=' + 'Q'.repeat(150), 'tg://login?token=áéü']) {
      const best = qrMatrix(value)!;
      const scan = escanea(value, best.mask, best.version);
      // Entrelazado, el mensaje no se lee de corrido: hay que devolver cada palabra a su bloque antes de contar bits.
      const ec = CORRECCION[best.version - 1];
      const planas = desentrelaza(scan.words, best.version).flatMap(grupo => grupo.slice(0, grupo.length - ec));
      expect(mensaje(planas.flatMap(word => [7, 6, 5, 4, 3, 2, 1, 0].map(shift => ((word >>> shift) & 1) === 1)), [...Buffer.from(value, 'utf8')].length), value).toEqual([...Buffer.from(value, 'utf8')]);
      expect((planas[0] & 0xf0) >> 4).toBe(0b0100); // El modo byte que anuncia la matriz.
      expect(((planas[0] & 0x0f) << 4) | (planas[1] >> 4)).toBe([...Buffer.from(value, 'utf8')].length);
    }
  });
  it('sostiene los módulos que el estándar fija antes del mensaje', () => {
    const { modules, version } = qrMatrix(ENLACE)!;
    const size = modules.length;
    expect(size).toBe(version * 4 + 17);
    for (const [oy, ox] of [[0, 0], [0, size - 7], [size - 7, 0]] as const) {
      for (let dy = 0; dy < 7; dy++) for (let dx = 0; dx < 7; dx++) {
        const anillo = Math.max(Math.abs(dy - 3), Math.abs(dx - 3));
        expect(modules[oy + dy][ox + dx], `detector ${oy},${ox} en ${dy},${dx}`).toBe(anillo !== 2);
      }
      if (oy + 7 < size) expect(modules[oy + 7][ox]).toBe(false); // El separador blanco que rodea al detector.
      if (ox + 7 < size) expect(modules[oy][ox + 7]).toBe(false);
    }
    for (let i = 8; i < size - 8; i++) {
      expect(modules[6][i]).toBe(i % 2 === 0);
      expect(modules[i][6]).toBe(i % 2 === 0);
    }
    expect(modules[size - 8][8]).toBe(true); // El módulo oscuro del que habla ISO/IEC 18004.
  });
  it('escoge la máscara con menos penalización de las ocho', () => {
    const scores = Array.from({ length: 8 }, (_, mask) => penalty(qrMatrix(ENLACE, mask)!.modules));
    expect(qrMatrix(ENLACE)!.mask).toBe(scores.indexOf(Math.min(...scores)));
    expect(new Set(scores).size).toBe(8); // Ocho máscaras distintas, ocho penalizaciones distintas.
  });
  it('deja libres justo los módulos del estándar, con los bloques de versión contados', () => {
    for (let version = 1; version <= 9; version++) {
      const grid = functionGrid(version);
      const libres = grid.size * grid.size - grid.reserved.flat().filter(Boolean).length;
      expect(libres, `módulos libres de la versión ${version}`).toBe(rawDataModules(version));
    }
  });
  it('recorre cada módulo libre una sola vez, hasta la columna cero', () => {
    for (let version = 1; version <= 9; version++) {
      const grid = functionGrid(version);
      const celdas = zigzagCells(grid.size, grid.reserved);
      expect(new Set(celdas.map(([x, y]) => `${x},${y}`)).size, `versión ${version} sin repeticiones`).toBe(celdas.length);
      expect(celdas.length, `versión ${version} sin huecos`).toBe(rawDataModules(version));
      // La firma del fallo: quedarse en el par (5,4) al saltar la seis duplica la cuatro y nunca pisa la cero.
      const pisadas = new Array(grid.size).fill(0);
      for (const [x] of celdas) pisadas[x]++;
      for (let x = 0; x < grid.size; x++) {
        const libres = grid.reserved.filter(row => !row[x]).length;
        expect(pisadas[x], `columna ${x} de la versión ${version}`).toBe(libres);
      }
      // Leídos desde el final, los seis primeros números de columna tienen que ser (1,0), luego (3,2), luego (5,4).
      const orden = [...new Set(celdas.slice().reverse().map(([x]) => x))].slice(0, 6);
      expect(orden, `columnas del tramo final de la versión ${version}`).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });
  // Sin las dos franjas de dieciocho módulos de la versión, `jsQR` perdía el enlace largo de golpe: el bloque que
  // arranca en la siete no es un adorno. La matriz se cruzó contra un lector ajeno (`.tmp/qrdecode/decode.mjs`).
  it('anota la versión en cuanto el código pasa de la seis', () => {
    const { modules, version } = qrMatrix('tg://login?token=' + 'K'.repeat(120))!;
    expect(version).toBe(7); // Ciento treinta y siete bytes cruzan la seis, y la siete es la primera que lleva el bloque encima.
    const size = modules.length;
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1;
      expect(modules[Math.floor(i / 3)][size - 11 + (i % 3)], `módulo ${i} de la franja derecha`).toBe(dark);
      expect(modules[size - 11 + (i % 3)][Math.floor(i / 3)], `módulo ${i} de la franja inferior`).toBe(dark);
    }
    // Las treinta y seis celdas están reservadas, que es lo que hace que el hueco libre de la prueba anterior
    // cuadre con `rawDataModules`: sin esa reserva el zigzag escribiría mensaje encima del bloque del lector.
    const rejilla = functionGrid(version);
    let reservadas = 0;
    for (let i = 0; i < 18; i++) {
      reservadas += Number(rejilla.reserved[Math.floor(i / 3)][size - 11 + (i % 3)]);
      reservadas += Number(rejilla.reserved[size - 11 + (i % 3)][Math.floor(i / 3)]);
    }
    expect(reservadas).toBe(36);
    expect(rawDataModules(7), 'la siete son ciento noventa y seis palabras del estándar').toBe(196 * 8);
  });
});

describe('el cruce con otro dibujante', () => {
  // Los `mapa` de abajo son las matrices que escupió `qrcode` (soldair), nivel L, modo `byte` forzado y la versión
  // y la máscara que este módulo elige, volcadas renglón a renglón en hexadecimal. Con ellas la prueba deja de
  // mirarse el ombligo: si el orden del zigzag, el relleno o el Reed–Solomon se mueven, la celda cambia de sitio
  // y el renglón ya no cuadra. Así se vio el primer doblez de esta ronda, el par (5,4) que repetía la columna
  // cuatro y nunca escribía la cero: la mitad de los enlaces del barrido salían ilegibles.
  const TESTIGOS: Array<{ enlace: string; version: number; mask: number; mapa: string[] }> = [
    {
      enlace: 'tg://login?abcdef', version: 1, mask: 3, mapa: [
        '1fd07f', '104841', '175c5d', '175f5d', '175b5d', '104241', '1fd57f', '000100', '1e549d', '09acbd', '15e0a7',
        '128d22', '0e515a', '00171e', '1fc234', '1043a6', '174e3d', '17514c', '175f48', '105579', '1fd764',
      ],
    },
    {
      enlace: 'tg://login?token=áéü', version: 2, mask: 0, mapa: [
        '1fc947f', '1047141', '175d85d', '174e15d', '174475d', '1048a41', '1fd557f', '001d500', '1df63c4', '07a69cd',
        '1b68cb1', '15a27f9', '1d71d43', '091b147', '14d34ab', '091544a', '14e63f3', '001eb15', '1fd4f5b', '105a511',
        '1751df3', '1747534', '175f2b5', '1051b12', '1fdb763',
      ],
    },
    {
      enlace: ENLACE, version: 4, mask: 7, mapa: [
        '1fc93c37f', '10532c241', '175f0905d', '174e0c35d', '1750aef5d', '105afe941', '1fd55557f', '00194af00',
        '1a64aae76', '04a6f34c7', '005c4b12b', '05b0c5d88', '11d1e3c42', '1fb76f8d5', '125d8d6ec', '162dea833',
        '0bc671c52', '139cb4acc', '12cc15569', '040e3c883', '16c3aaa8a', '069bfd8c3', '1cd39e849', '0f3f9080b',
        '156bc19f3', '00126fd1f', '1fd6d4d56', '10429df10', '174a53df1', '1752b485f', '174d80073', '105e69f08',
        '1fd088962',
      ],
    },
    {
      enlace: `tg://login?token=${'K'.repeat(120)}`, version: 7, mask: 2, mapa: [
        '1fc516d9f17f', '105573735241', '1748d9260a5d', '1755ac8ca35d', '174c07f9ff5d', '105311135841', '1fd55555557f',
        '000cbb160c00', '1f7d0ffca5aa', '069ca5d9f391', '1de840735ad8', '10aaea260c6d', '03d8af8ca5c5', '0c3005d9f398',
        '0241d0735a3a', '01347a260c97', '1dc7e78ca521', '130115d9f3b3', '0edc70735b58', '070fda260e6f', '1ff3affca5f6',
        '03140719f118', '055e19535b5a', '0511b3160d1f', '1df909fca7f1', '0a1aa589f3c1', '0df441d35a9a', '0032ea760f3c',
        '08f9ae2ca5f6', '1d130589f2c8', '10f2d5d35b86', '17bc7e760c7f', '1f63e62ca461', '00bd1d89f3c3', '017b71d35b9a',
        '0f25da760e3e', '136daffca5f5', '00130519f318', '1fd61953595a', '1048b3160f1f', '175909fca5f1', '1752a729f170',
        '175c41835bc9', '1052e8d60e9c', '1fd5ae7ca446',
      ],
    },
  ];
  for (const testigo of TESTIGOS) {
    it(`pinta el mismo código que qrcode para ${testigo.version} con la máscara ${testigo.mask}`, () => {
      const matrix = qrMatrix(testigo.enlace)!;
      expect(matrix.version).toBe(testigo.version);
      expect(matrix.mask).toBe(testigo.mask);
      const size = matrix.modules.length;
      expect(testigo.mapa.length).toBe(size);
      for (let y = 0; y < size; y++) {
        const fila = BigInt(`0x${testigo.mapa[y]}`).toString(2).padStart(size, '0').slice(-size);
        expect([...fila].map(bit => bit === '1'), `renglón ${y}`).toEqual(matrix.modules[y]);
      }
    });
  }
});

describe('el Reed–Solomon', () => {
  it('pone a cero los síndromes de cada bloque entrelazado', () => {
    for (const value of ['tg://login?token=corto', ENLACE, 'tg://login?token=' + 'K'.repeat(120)]) {
      const { version, mask } = qrMatrix(value)!;
      const total = Math.floor(rawDataModules(version) / 8), ec = CORRECCION[version - 1];
      const palabras = escanea(value, mask, version).words.slice(0, total);
      const grupos = desentrelaza(interleave(palabras.slice(0, dataCodewords(version)), version), version);
      expect(grupos.length).toBe(BLOQUES[version - 1]);
      for (const [index, grupo] of grupos.entries()) {
        expect(grupo).toHaveLength(total - Math.floor(total / BLOQUES[version - 1]) * (BLOQUES[version - 1] - 1));
        expect(grupo).toHaveLength(dataCodewords(version) / BLOQUES[version - 1] + ec);
        expect(rsSyndromes(grupo, ec), `bloque ${index} de la versión ${version}`).toEqual(new Array(ec).fill(0));
      }
    }
  });
  it('se rompen los síndromes si se corrompe una palabra', () => {
    const { version, mask } = qrMatrix(ENLACE)!;
    const ec = CORRECCION[version - 1];
    const palabras = escanea(ENLACE, mask, version).words.slice(0, dataCodewords(version));
    const [grupo] = desentrelaza(interleave(palabras, version), version);
    expect(rsSyndromes(grupo, ec).every(value => value === 0)).toBe(true);
    grupo[4] ^= 0b10101010;
    expect(rsSyndromes(grupo, ec).some(value => value !== 0)).toBe(true);
  });
});

describe('el PNG', () => {
  it('es cuadrado, blanco fuera del código y sin paleta ni interlace', () => {
    const matrix = qrMatrix(ENLACE)!;
    const png = qrPng(matrix.modules);
    const side = (matrix.modules.length + 2 * 4) * 8; // Cuatro módulos de margen, ocho por módulo.
    expect(png.readUInt32BE(16)).toBe(side);
    expect(png.readUInt32BE(20)).toBe(side);
    expect([png[24], png[25], png[26], png[27], png[28]]).toEqual([8, 0, 0, 0, 0]);
    const start = png.indexOf('IDAT') - 4;
    const body = inflateSync(png.subarray(start + 8, start + 8 + png.readUInt32BE(start)));
    expect(body).toHaveLength((side + 1) * side);
    for (let y = 0; y < side; y++) expect(body[y * (side + 1)]).toBe(0); // filtro «ninguno», renglón a renglón
    const modulo = (y: number, x: number) => body[(y + 4) * 8 * (side + 1) + 1 + (x + 4) * 8] === 0;
    for (let y = 0; y < matrix.modules.length; y++) for (let x = 0; x < matrix.modules.length; x++) {
      expect(modulo(y, x), `módulo ${y},${x}`).toBe(matrix.modules[y][x]);
    }
    expect(body[1]).toBe(255); // El margen sale blanco, no hay módulo en la esquina.
  });
  it('son tres trozos con su CRC', () => {
    const png = qrPng(qrMatrix(ENLACE)!.modules);
    const table = Array.from({ length: 256 }, (_, index) => {
      let value = index;
      for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
      return value >>> 0;
    });
    let offset = 8;
    const nombres: string[] = [];
    while (offset < png.length) {
      const length = png.readUInt32BE(offset);
      const type = png.subarray(offset + 4, offset + 8).toString('ascii');
      const body = png.subarray(offset + 8, offset + 8 + length);
      const written = png.readUInt32BE(offset + 8 + length);
      let acc = 0xffffffff;
      for (const byte of Buffer.concat([Buffer.from(type, 'ascii'), body])) acc = table[(acc ^ byte) & 0xff] ^ (acc >>> 8);
      expect((acc ^ 0xffffffff) >>> 0, type).toBe(written);
      nombres.push(type);
      offset += 12 + length;
    }
    expect(nombres).toEqual(['IHDR', 'IDAT', 'IEND']);
    expect(offset).toBe(png.length);
  });
});
