import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { normalizeSurname } from '../common/utils/normalize-surname';
import { PrismaService } from '../database/prisma.service';
import { IbgeClientService } from '../ibge/clients/ibge-client.service';
import { LocalidadesService } from '../ibge/services/localidades.service';

const logger = new Logger('sync-sobrenomes');

async function run(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  const prisma = app.get(PrismaService, { strict: false });
  const ibge = app.get(IbgeClientService);
  const localidades = app.get(LocalidadesService);

  try {
    const [scope, arg] = process.argv.slice(2);
    if (!scope || scope === 'brasil') {
      await syncLocality(prisma, ibge, {
        localityType: 'BRASIL',
        localityIbgeId: 0,
        localityName: 'Brasil',
      });
      return;
    }

    if (scope === 'estados') {
      const estados = await localidades.getEstados();
      for (const estado of estados) {
        await syncLocality(prisma, ibge, {
          localityType: 'ESTADO',
          localityIbgeId: estado.id,
          localityName: estado.nome,
          stateSigla: estado.sigla,
        });
      }
      return;
    }

    if (scope === 'municipios') {
      if (!arg) {
        throw new Error('Informe a UF: npm run sync:sobrenomes -- municipios SP');
      }
      const municipios = await localidades.getMunicipiosByUf(arg);
      const delayMs = Number(process.env.SYNC_MUNICIPALITIES_DELAY_MS ?? 500);
      for (const municipio of municipios) {
        await syncLocality(prisma, ibge, {
          localityType: 'MUNICIPIO',
          localityIbgeId: municipio.id,
          localityName: municipio.nome,
          stateSigla: municipio.estadoSigla,
        });
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  } finally {
    await app.close();
  }
}

async function syncLocality(
  prisma: PrismaService,
  ibge: IbgeClientService,
  locality: {
    localityType: 'BRASIL' | 'ESTADO' | 'MUNICIPIO';
    localityIbgeId: number;
    localityName: string;
    stateSigla?: string;
  },
): Promise<void> {
  let page = Number(process.env.SYNC_START_PAGE ?? 1);
  const limit = Number(process.env.SYNC_PAGE_LIMIT ?? 100);
  let totalItems: number | undefined;

  await prisma.syncStatus.upsert({
    where: {
      localityType_localityIbgeId_source: {
        localityType: locality.localityType,
        localityIbgeId: locality.localityIbgeId,
        source: 'IBGE_CENSO_2022',
      },
    },
    create: {
      localityType: locality.localityType,
      localityIbgeId: locality.localityIbgeId,
      source: 'IBGE_CENSO_2022',
      status: 'RUNNING',
      startedAt: new Date(),
    },
    update: {
      status: 'RUNNING',
      startedAt: new Date(),
      completedAt: null,
      errorMessage: null,
    },
  });

  try {
    while (true) {
      const ranking = await ibge.getSurnameRankingByLocality(
        locality.localityIbgeId,
        page,
        limit,
      );
      totalItems = ranking.pagination.total;

      await prisma.$transaction(
        ranking.data.map((item) =>
          prisma.surnameRanking.upsert({
            where: {
              surnameNormalized_localityType_localityIbgeId_source: {
                surnameNormalized: normalizeSurname(item.sobrenome),
                localityType: locality.localityType,
                localityIbgeId: locality.localityIbgeId,
                source: 'IBGE_CENSO_2022',
              },
            },
            create: {
              surnameNormalized: normalizeSurname(item.sobrenome),
              surnameDisplay: item.sobrenome,
              localityType: locality.localityType,
              localityIbgeId: locality.localityIbgeId,
              localityName: locality.localityName,
              stateSigla: locality.stateSigla,
              rank: item.popularidade.rank,
              frequency: item.frequencia,
              percent: item.percentual,
            },
            update: {
              surnameDisplay: item.sobrenome,
              localityName: locality.localityName,
              stateSigla: locality.stateSigla,
              rank: item.popularidade.rank,
              frequency: item.frequencia,
              percent: item.percentual,
              collectedAt: new Date(),
            },
          }),
        ),
      );

      await prisma.syncStatus.update({
        where: {
          localityType_localityIbgeId_source: {
            localityType: locality.localityType,
            localityIbgeId: locality.localityIbgeId,
            source: 'IBGE_CENSO_2022',
          },
        },
        data: {
          lastPage: page,
          totalItems,
        },
      });

      logger.log(
        `${locality.localityType} ${locality.localityIbgeId}: pagina ${page}/${ranking.pagination.totalPages}`,
      );

      if (!ranking.pagination.hasNextPage) {
        break;
      }
      page += 1;
    }

    await prisma.syncStatus.update({
      where: {
        localityType_localityIbgeId_source: {
          localityType: locality.localityType,
          localityIbgeId: locality.localityIbgeId,
          source: 'IBGE_CENSO_2022',
        },
      },
      data: {
        status: 'COMPLETED',
        totalItems,
        lastPage: page,
        completedAt: new Date(),
      },
    });
  } catch (error: unknown) {
    await prisma.syncStatus.update({
      where: {
        localityType_localityIbgeId_source: {
          localityType: locality.localityType,
          localityIbgeId: locality.localityIbgeId,
          source: 'IBGE_CENSO_2022',
        },
      },
      data: {
        status: 'FAILED',
        errorMessage: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }
}

void run();
