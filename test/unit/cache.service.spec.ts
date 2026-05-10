import { ConfigService } from '@nestjs/config';
import { AppCacheService } from '../../src/common/cache/cache.service';

describe('AppCacheService', () => {
  it('usa cache em memoria quando Redis nao esta configurado', async () => {
    const cache = new AppCacheService({
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService);
    const factory = jest.fn().mockResolvedValue({ ok: true });

    await expect(cache.wrap('k', 60, factory)).resolves.toEqual({ ok: true });
    await expect(cache.wrap('k', 60, factory)).resolves.toEqual({ ok: true });
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
