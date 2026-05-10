import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '../app.module';
import { LocalidadesService } from '../ibge/services/localidades.service';
import { PrismaService } from '../database/prisma.service';

async function run(): Promise<void> {
  const logger = new Logger('sync-localidades');
  const app = await NestFactory.createApplicationContext(AppModule);
  const localidades = app.get(LocalidadesService);
  const prisma = app.get(PrismaService, { strict: false });

  try {
    const estados = await localidades.getEstados();
    for (const estado of estados) {
      await prisma.state.upsert({
        where: { ibgeId: estado.id },
        create: {
          ibgeId: estado.id,
          sigla: estado.sigla,
          nome: estado.nome,
          regiaoId: estado.regiao.id,
          regiaoSigla: estado.regiao.sigla,
          regiaoNome: estado.regiao.nome,
        },
        update: {
          sigla: estado.sigla,
          nome: estado.nome,
          regiaoId: estado.regiao.id,
          regiaoSigla: estado.regiao.sigla,
          regiaoNome: estado.regiao.nome,
        },
      });
    }

    const municipios = await localidades.getMunicipios();
    for (const municipio of municipios) {
      const state = await prisma.state.findUniqueOrThrow({
        where: { ibgeId: municipio.estadoId },
      });
      await prisma.municipality.upsert({
        where: { ibgeId: municipio.id },
        create: {
          ibgeId: municipio.id,
          nome: municipio.nome,
          stateId: state.id,
        },
        update: {
          nome: municipio.nome,
          stateId: state.id,
        },
      });
    }

    logger.log(`Sincronizados ${estados.length} estados e ${municipios.length} municipios.`);
  } finally {
    await app.close();
  }
}

void run();
