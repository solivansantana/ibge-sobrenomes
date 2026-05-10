import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  const config = new DocumentBuilder()
    .setTitle('API IBGE Sobrenomes')
    .setDescription(
      [
        'API propria para consultar sobrenomes brasileiros com base nos dados publicos do IBGE.',
        'A fonte principal de sobrenomes e o endpoint v3 empirico do Censo 2022.',
        'Localidade 0 representa Brasil; estados e municipios usam codigos IBGE.',
        'frequencia e quantidade de pessoas, percent e percentual da populacao local, rank e posicao no ranking.',
        'Ausencia de sobrenome nao significa frequencia zero; pode indicar omissao por sigilo estatistico.',
      ].join('\n\n'),
    )
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`API pronta em http://localhost:${port}`, 'Bootstrap');
  Logger.log(`Swagger em http://localhost:${port}/docs`, 'Bootstrap');
}

void bootstrap();
