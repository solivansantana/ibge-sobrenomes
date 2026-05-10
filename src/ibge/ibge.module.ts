import { Module } from '@nestjs/common';
import { AppCacheModule } from '../common/cache/cache.module';
import { DatabaseModule } from '../database/database.module';
import { IbgeClientService } from './clients/ibge-client.service';
import { LocalidadesController } from './controllers/localidades.controller';
import { SobrenomesController } from './controllers/sobrenomes.controller';
import { SobrenomesRepository } from './repositories/sobrenomes.repository';
import { LocalidadesService } from './services/localidades.service';
import { SobrenomesService } from './services/sobrenomes.service';

@Module({
  imports: [AppCacheModule, DatabaseModule],
  controllers: [LocalidadesController, SobrenomesController],
  providers: [
    IbgeClientService,
    LocalidadesService,
    SobrenomesRepository,
    SobrenomesService,
  ],
  exports: [IbgeClientService, LocalidadesService, SobrenomesService],
})
export class IbgeModule {}
