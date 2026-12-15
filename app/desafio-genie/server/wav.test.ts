import { describe, expect, it } from 'vitest';
import { segundosDoWav } from './pitch';

/** The WAV the client sends (client/src/lib/pitchVoz.ts): 44-byte header, 16 kHz mono 16-bit PCM. */
function wav(amostras: number, campos: Partial<{ formato: number; canais: number; taxa: number; bytesSeg: number; bloco: number; bits: number; fmtTam: number }> = {}): Buffer {
  const b = Buffer.alloc(44 + amostras * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + amostras * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(campos.fmtTam ?? 16, 16); b.writeUInt16LE(campos.formato ?? 1, 20); b.writeUInt16LE(campos.canais ?? 1, 22);
  b.writeUInt32LE(campos.taxa ?? 16000, 24); b.writeUInt32LE(campos.bytesSeg ?? 32000, 28); b.writeUInt16LE(campos.bloco ?? 2, 32);
  b.writeUInt16LE(campos.bits ?? 16, 34); b.write('data', 36); b.writeUInt32LE(amostras * 2, 40);
  return b;
}

describe('segundosDoWav', () => {
  it('measures the client WAV from the fixed 32000 bytes per second', () => {
    expect(segundosDoWav(wav(16000 * 60))).toBe(60);
    expect(segundosDoWav(wav(8000))).toBe(0.5);
  });
  it('caps a chunk at 90 seconds', () => {
    expect(segundosDoWav(wav(16000 * 100))).toBe(90);
  });
  it('rejects a body too small or without the RIFF/WAVE/fmt/data markers', () => {
    expect(segundosDoWav(wav(100))).toBeNull();
    for (const [off, s] of [[0, 'RIFX'], [8, 'AVI '], [12, 'LIST'], [36, 'LIST']] as const) {
      const b = wav(16000); b.write(s, off);
      expect(segundosDoWav(b)).toBeNull();
    }
  });
  it('rejects any other format: compressed, stereo, other rate, other depth or a forged byte rate', () => {
    expect(segundosDoWav(wav(16000, { formato: 3 }))).toBeNull();
    expect(segundosDoWav(wav(16000, { canais: 2, bytesSeg: 64000, bloco: 4 }))).toBeNull();
    expect(segundosDoWav(wav(16000, { taxa: 8000, bytesSeg: 16000 }))).toBeNull();
    expect(segundosDoWav(wav(16000, { bits: 8, bytesSeg: 16000, bloco: 1 }))).toBeNull();
    expect(segundosDoWav(wav(16000, { bytesSeg: 1 }))).toBeNull();
    expect(segundosDoWav(wav(16000, { fmtTam: 18 }))).toBeNull();
  });
});
