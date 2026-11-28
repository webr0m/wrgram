import { deflateSync } from 'node:zlib';

/**
 * Ronda EF: el dibujo del QR de acceso. `QrCodeImage.java:18-21` pinta en Java el `link` que TDLib entrega con
 * `authorizationStateWaitOtherDeviceConfirmation` y su comentario dice por qué se pinta en el aparato y no más
 * lejos: «the raw URI is never sent to JavaScript or logs». Aquí el aparato es el gateway, así que el enlace nace
 * y muere dentro del proceso y al navegador le llegan píxeles, igual que le llegan a la app de Android.
 *
 * No hay librería delante. El modo byte con corrección L, las ocho máscaras, el Reed–Solomon de `GF(256)` con el
 * polinomio primitivo 0x11D y el BCH(15,5) del formato están escritos aquí renglón a renglón: el enlace de
 * Telegram son cuarenta y pico caracteres, caben de sobra en la versión cuatro, y una dependencia nueva en el
 * miniPC es un viaje que nadie pidió. El techo está en la versión nueve —desde la diez el contador del modo byte
 * pasa a dieciséis bits— y pasarse se contesta con `undefined`, no con un código mal dibujado.
 */
const LOGIN_PREFIX = 'tg://login?';
const LOGIN_LIMIT = 2048;
const MODULE_PX = 8;
/** Android le pide a ZXing dos módulos de margen (`QrCodeImage.java:20`); el modo funcional exige cuatro. */
const QUIET_MODULES = 4;
const MAX_VERSION = 9;
// Versión - 1 → palabras de corrección por bloque y bloques, solo el nivel L, que es el que pide Android.
const ECC_PER_BLOCK = [7, 10, 15, 20, 26, 18, 20, 24, 30];
const ECC_BLOCKS = [1, 1, 1, 1, 1, 2, 2, 2, 2];
const FORMAT_ECC_L = 0b01;

/** Los ocho máscaros del anexo C de ISO/IEC 18004, con `x` columna y `y` renglón. */
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  x => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function multiply(a: number, b: number): number {
  let product = 0;
  for (let bit = 7; bit >= 0; bit--) {
    product = (product << 1) ^ (((product >>> 7) & 1) * 0x11d);
    if (((b >>> bit) & 1) === 1) product ^= a;
  }
  return product & 0xff;
}

/** α elevado a `power`, con α = 2, la raíz del generador de Reed–Solomon. */
function alpha(power: number): number {
  let value = 1;
  for (let i = 0; i < power; i++) value = multiply(value, 2);
  return value;
}

/** `GF(256)` con el generador 0x11D: el divisor para `degree` palabras de corrección. */
export function rsDivisor(degree: number): number[] {
  const divisor = new Array<number>(degree).fill(0);
  divisor[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      divisor[j] = multiply(divisor[j], root);
      if (j + 1 < degree) divisor[j] ^= divisor[j + 1];
    }
    root = multiply(root, 2);
  }
  return divisor;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const remainder = new Array<number>(divisor.length).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let i = 0; i < remainder.length; i++) remainder[i] ^= multiply(divisor[i], factor);
  }
  return remainder;
}

/**
 * El bloque evaluado en α⁰…α^(ec−1), las raíces del generador que arma `rsDivisor`: todo cero es lo que cumple
 * un bloque con su corrección bien puesta. La prueba lo mide palabra por palabra porque el resto del cribado no
 * puede leer un QR con los ojos.
 */
export function rsSyndromes(codewords: number[], ecLength: number): number[] {
  const syndromes: number[] = [];
  for (let power = 0; power < ecLength; power++) {
    const root = alpha(power);
    let value = 0;
    for (const byte of codewords) value = multiply(value, root) ^ byte;
    syndromes.push(value);
  }
  return syndromes;
}

/** Módulos de datos crudos de una versión, incluidos los restos que no llegan a palabra completa. */
export function rawDataModules(version: number): number {
  let modules = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const aligners = Math.floor(version / 7) + 2;
    modules -= (25 * aligners - 10) * aligners - 55;
    if (version >= 7) modules -= 36;
  }
  return modules;
}

export function dataCodewords(version: number): number {
  return Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK[version - 1] * ECC_BLOCKS[version - 1];
}

function blockSplit(version: number) {
  const total = Math.floor(rawDataModules(version) / 8);
  const blocks = ECC_BLOCKS[version - 1];
  const ecLength = ECC_PER_BLOCK[version - 1];
  return { total, blocks, ecLength, shortBlocks: blocks - (total % blocks), shortLength: Math.floor(total / blocks) };
}

/** Las palabras de datos: modo byte, contador de ocho, terminador, y el relleno 0xEC/0x11 alternando. */
function dataBits(bytes: number[], version: number): number[] {
  const capacity = dataCodewords(version) * 8;
  const bits: number[] = [];
  const push = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, capacity - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let word = 0;
    for (let j = 0; j < 8; j++) word = (word << 1) | bits[i + j];
    words.push(word);
  }
  return words;
}

/** Divide en bloques, les pega su corrección y los entrelaza en el orden en que los lee el escáner. */
export function interleave(words: number[], version: number): number[] {
  const { total, blocks, ecLength, shortBlocks, shortLength } = blockSplit(version);
  const divisor = rsDivisor(ecLength);
  const grupos: Array<{ datos: number[]; ecc: number[] }> = [];
  for (let i = 0, cursor = 0; i < blocks; i++) {
    const length = shortLength - ecLength + (i < shortBlocks ? 0 : 1);
    const data = words.slice(cursor, cursor + length);
    cursor += length;
    grupos.push({ datos: data, ecc: rsRemainder(data, divisor) });
  }
  // Primero las palabras de datos, ronda entre bloques; después las de corrección, con la misma ronda. Los bloques
  // cortos —los primeros `shortBlocks`— no tienen palabra que dar cuando los largos van por la última.
  const out: number[] = [];
  for (let i = 0; i <= shortLength - ecLength; i++) for (const group of grupos) if (i < group.datos.length) out.push(group.datos[i]);
  for (let i = 0; i < ecLength; i++) for (const group of grupos) out.push(group.ecc[i]);
  return out.slice(0, total);
}

function alignerPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step = Math.floor((version * 4 + count * 2 + 1) / (count * 2 - 2)) * 2;
  const positions = new Array<number>(count).fill(6);
  for (let i = count - 1, at = size - 7; i >= 1; i--, at -= step) positions[i] = at;
  return positions;
}

type Grid = { size: number; modules: boolean[][]; reserved: boolean[][] };

/** Lo que el código ocupa antes de saber nada del mensaje: detectores, tiempos, alineación, formato y su módulo. */
export function functionGrid(version: number): Grid {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const mark = (y: number, x: number, dark: boolean) => {
    if (y < 0 || x < 0 || y >= size || x >= size) return;
    modules[y][x] = dark;
    reserved[y][x] = true;
  };
  for (const [cy, cx] of [[3, 3], [3, size - 4], [size - 4, 3]] as const) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const anillo = Math.max(Math.abs(dx), Math.abs(dy)); mark(cy + dy, cx + dx, anillo !== 2 && anillo !== 4); } // El cuatro es el separador blanco (nayuki: `dist != 2 && dist != 4`).
  }
  for (let i = 8; i < size - 8; i++) { mark(6, i, i % 2 === 0); mark(i, 6, i % 2 === 0); } // Entre separador y separador: los detectores ya están pintados.
  const centers = alignerPositions(version);
  const last = centers[centers.length - 1];
  for (const cy of centers) for (const cx of centers) {
    if ((cy === 6 && cx === 6) || (cy === 6 && cx === last) || (cy === last && cx === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(cy + dy, cx + dx, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // Las dos franjas del formato: la esquina superior izquierda, y el borde derecho con la inferior. El resto de
  // la columna ocho y del renglón ocho son tiempos o son datos; reservar de más robaría un módulo de mensaje.
  for (let i = 0; i <= 8; i++) if (i !== 6) { mark(i, 8, false); mark(8, i, false); }
  for (let i = 0; i < 8; i++) { mark(8, size - 1 - i, false); if (i < 7) mark(size - 1 - i, 8, false); }
  mark(size - 8, 8, true);
  // Desde la versión siete el código lleva también su bloque de versión, dos franjas de dieciocho módulos junto a
  // los detectores inferior y derecho. `rawDataModules` ya les descuenta los treinta y seis módulos: si aquí no se
  // reservan, el zigzag los llena de mensaje y ningún lector llega a identificar la versión.
  if (version >= 7) for (let i = 0; i < 18; i++) { mark(size - 11 + (i % 3), Math.floor(i / 3), false); mark(Math.floor(i / 3), size - 11 + (i % 3), false); }
  return { size, modules, reserved };
}

/** BCH(18,6) de la versión, generator 0x1F25, escrito en las dos franjas que `functionGrid` dejó reservadas. */
function drawVersion(grid: Grid, version: number): void {
  if (version < 7) return;
  const { size, modules, reserved } = grid;
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  const bits = (version << 12) | rem;
  const put = (y: number, x: number, dark: boolean) => { modules[y][x] = dark; reserved[y][x] = true; };
  for (let i = 0; i < 18; i++) {
    const dark = ((bits >>> i) & 1) === 1;
    put(Math.floor(i / 3), size - 11 + (i % 3), dark);
    put(size - 11 + (i % 3), Math.floor(i / 3), dark);
  }
}

function drawFormat(grid: Grid, mask: number): void {
  const { size, modules, reserved } = grid;
  const data = (FORMAT_ECC_L << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (index: number) => ((bits >>> index) & 1) === 1;
  const put = (y: number, x: number, dark: boolean) => { modules[y][x] = dark; reserved[y][x] = true; };
  for (let i = 0; i <= 5; i++) put(i, 8, bit(i));
  put(7, 8, bit(6));
  put(8, 8, bit(7));
  put(8, 7, bit(8));
  for (let i = 9; i < 15; i++) put(8, 14 - i, bit(i));
  for (let i = 0; i < 8; i++) put(8, size - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) put(size - 15 + i, 8, bit(i));
  put(size - 8, 8, true);
}

/**
 * El orden en que un lector recorre los módulos de datos: de dos en dos columnas, de abajo arriba y de arriba
 * abajo, saltando la seis —la de los tiempos— con todo el par. Nayuki muta el contador (`if (right == 6) right = 5`)
 * y por eso los tres últimos pares son (5,4), (3,2), (1,0). Quedarse en (5,4) y seguir con (4,3) y (2,1) deja la
 * columna cero sin escribir y pisa la cuatro dos veces: seis palabras torcidas, más de lo que el Reed–Solomon
 * nivel L corrige, y un PNG que jsQR devuelve vacío.
 */
export function zigzagCells(size: number, reserved: boolean[][]): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    const column = right > 6 ? right : right - 1;
    const upward = ((column + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = column - j;
      const y = upward ? size - 1 - vert : vert;
      if (!reserved[y][x]) cells.push([x, y]);
    }
  }
  return cells;
}

/** Escribe las palabras en el orden del lector, con la máscara aplicada al poner cada bit. */
function placeCodewords(grid: Grid, codewords: number[], mask: number): void {
  const { size, modules, reserved } = grid;
  const flip = MASKS[mask];
  const cells = zigzagCells(size, reserved);
  if (cells.length !== size * size - reserved.flat().filter(Boolean).length) {
    throw new Error(`El zigzag recorre ${cells.length} módulos de los ${size * size - reserved.flat().filter(Boolean).length} libres.`);
  }
  cells.forEach(([x, y], index) => {
    const bit = index < codewords.length * 8 ? ((codewords[index >>> 3] >>> (7 - (index & 7))) & 1) === 1 : false;
    modules[y][x] = bit !== flip(x, y);
  });
}

/** Las cuatro reglas de penalización del estándar, para elegir máscara como la elige cualquier generador. */
export function penalty(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;
  const light = [true, false, true, true, true, false, true, false, false, false, false];
  const dark = light.map(value => !value);
  const line = (cells: boolean[]) => {
    let run = 1;
    for (let i = 1; i <= cells.length; i++) {
      if (i < cells.length && cells[i] === cells[i - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score++; continue; }
      run = 1;
      const window = cells.slice(i - 1, i + 10);
      if (window.length === 11 && (window.every((cell, at) => cell === light[at]) || window.every((cell, at) => cell === dark[at]))) score += 40;
    }
  };
  for (let y = 0; y < size; y++) line(modules[y]);
  for (let x = 0; x < size; x++) line(modules.map(row => row[x]));
  for (let y = 0; y + 1 < size; y++) for (let x = 0; x + 1 < size; x++) {
    const color = modules[y][x];
    if (color === modules[y][x + 1] && color === modules[y + 1][x] && color === modules[y + 1][x + 1]) score += 3;
  }
  let darkCount = 0;
  for (const row of modules) for (const cell of row) if (cell) darkCount++;
  const total = size * size;
  score += (Math.floor((Math.abs(darkCount * 20 - total * 10) + total - 1) / total) - 1) * 10;
  return score;
}

/** La matriz definitiva: función, datos entrelazados, la máscara con menos penalización y su formato escrito. */
export function qrMatrix(value: string, forcedMask?: number): { modules: boolean[][]; version: number; mask: number } | undefined {
  const bytes = [...Buffer.from(value, 'utf8')];
  let version = 1;
  while (version <= MAX_VERSION && 12 + bytes.length * 8 > dataCodewords(version) * 8) version++;
  if (version > MAX_VERSION) return undefined;
  const codewords = interleave(dataBits(bytes, version), version);
  const draw = (mask: number) => {
    const grid = functionGrid(version);
    placeCodewords(grid, codewords, mask);
    drawFormat(grid, mask);
    drawVersion(grid, version);
    return grid;
  };
  if (forcedMask !== undefined) return { modules: draw(forcedMask).modules, version, mask: forcedMask };
  let best: { modules: boolean[][]; mask: number; score: number } | undefined;
  for (let mask = 0; mask < 8; mask++) {
    const grid = draw(mask);
    const score = penalty(grid.modules);
    if (!best || score < best.score) best = { modules: grid.modules, mask, score };
  }
  return best ? { modules: best.modules, version, mask: best.mask } : undefined;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'ascii');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), body])), 0);
  return Buffer.concat([head, body, tail]);
}

/** PNG de escala de grises, sin paleta ni interlace: el mismo `image/png` que devuelve `QrCodeImage.java:21`. */
export function qrPng(modules: boolean[][], quiet = QUIET_MODULES, scale = MODULE_PX): Buffer {
  const side = (modules.length + quiet * 2) * scale;
  const raw = Buffer.alloc((side + 1) * side);
  for (let y = 0; y < side; y++) {
    const row = modules[Math.floor(y / scale) - quiet];
    for (let x = 0; x < side; x++) raw[y * (side + 1) + 1 + x] = row?.[Math.floor(x / scale) - quiet] ? 0 : 255;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header[8] = 8;
  header[9] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * `QrCodeImage.java:18`: ni un enlace que no sea de acceso, ni uno de más de dos mil cuarenta y ocho, ni uno que
 * no quepa en el modo byte hasta la versión nueve. Android deja escapar el `IllegalArgumentException` del
 * dibujante; aquí la pantalla se queda con el spinner sobre el paso `qr`, que es lo que ve quien recibe un
 * enlace torcido, y la cadena cruda no sale a ningún sitio ni se cuela en ningún aviso.
 */
export function qrLoginImage(link: unknown): string | undefined {
  if (typeof link !== 'string' || !link.startsWith(LOGIN_PREFIX) || link.length > LOGIN_LIMIT) return undefined;
  const matrix = qrMatrix(link);
  if (!matrix) return undefined;
  return `data:image/png;base64,${qrPng(matrix.modules).toString('base64')}`;
}
