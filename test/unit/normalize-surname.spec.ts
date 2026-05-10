import { normalizeSurname } from '../../src/common/utils/normalize-surname';

describe('normalizeSurname', () => {
  it('remove acentos, trim e normaliza espacos', () => {
    expect(normalizeSurname('  Da   Silvá  ')).toBe('da silva');
  });

  it('mantem hifen e nao agrupa grafias diferentes', () => {
    expect(normalizeSurname('Sousa-Souza')).toBe('sousa-souza');
    expect(normalizeSurname('Souza')).not.toBe(normalizeSurname('Sousa'));
  });
});
