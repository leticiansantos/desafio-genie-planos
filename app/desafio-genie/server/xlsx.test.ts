import { describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { lerXlsx } from './xlsx';

interface Parte { nome: string; dados: string; deflate?: boolean; tamDeclarado?: number }

/** Builds a minimal zip by hand (local headers + central directory + EOCD). CRC is not checked by the reader. */
function zip(partes: Parte[]): Buffer {
  const locais: Buffer[] = []; const centrais: Buffer[] = []; let off = 0;
  for (const p of partes) {
    const nome = Buffer.from(p.nome); const bruto = Buffer.from(p.dados);
    const dados = p.deflate ? deflateRawSync(bruto) : bruto; const metodo = p.deflate ? 8 : 0;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(metodo, 8); l.writeUInt32LE(dados.length, 18); l.writeUInt32LE(bruto.length, 22); l.writeUInt16LE(nome.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(metodo, 10); c.writeUInt32LE(dados.length, 20); c.writeUInt32LE(p.tamDeclarado ?? bruto.length, 24); c.writeUInt16LE(nome.length, 28); c.writeUInt32LE(off, 42);
    locais.push(l, nome, dados); centrais.push(c, nome); off += 30 + nome.length + dados.length;
  }
  const cd = Buffer.concat(centrais); const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(partes.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, cd, e]);
}

const base = (sheet: string, extra: Parte[] = []) => zip([
  { nome: 'xl/workbook.xml', dados: '<workbook><sheets><sheet name="Aba" sheetId="1" r:id="rId1"/></sheets></workbook>' },
  { nome: 'xl/_rels/workbook.xml.rels', dados: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>' },
  { nome: 'xl/worksheets/sheet1.xml', dados: `<worksheet><sheetData><row r="1">${sheet}</row></sheetData></worksheet>` },
  ...extra,
]);

describe('lerXlsx', () => {
  it('does not count a formula whose saved result is an empty string', () => {
    const [aba] = lerXlsx(base('<c r="A1" t="str"><f>IF(B1&gt;0,"x","")</f><v></v></c><c r="B1"><v>1</v></c>'));
    expect(aba.formulasSemValor).toBe(0);
  });

  it('counts a formula with no saved value at all', () => {
    const [aba] = lerXlsx(base('<c r="A1"><f>SUM(B1:B2)</f></c><c r="B1"><v>1</v></c>'));
    expect(aba.formulasSemValor).toBe(1);
  });

  it('does not widen the row for an empty styled cell far to the right', () => {
    const [aba] = lerXlsx(base('<c r="A1"><v>5</v></c><c r="XFD1" s="1"/>'));
    expect(aba.grade[0]).toEqual(['5']);
  });

  it('rejects a zip whose declared sizes exceed the budget', () => {
    const z = base('<c r="A1"><v>1</v></c>', [{ nome: 'xl/sharedStrings.xml', dados: '<sst/>', deflate: true, tamDeclarado: 200 * 1024 * 1024 }]);
    expect(() => lerXlsx(z)).toThrow(/too large/);
  });
});
