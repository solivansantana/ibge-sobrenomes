import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { EstadoDto, MunicipioDto } from '../dto/localidades.dto';
import { LocalidadesService } from '../services/localidades.service';

@ApiTags('Localidades')
@Controller('api/v1/localidades')
export class LocalidadesController {
  constructor(private readonly localidades: LocalidadesService) {}

  @Get('estados')
  @ApiOperation({
    summary: 'Lista estados brasileiros',
    description:
      'Consome a API publica de Localidades do IBGE e retorna id IBGE, sigla, nome e regiao.',
  })
  getEstados(): Promise<EstadoDto[]> {
    return this.localidades.getEstados();
  }

  @Get('municipios')
  @ApiOperation({
    summary: 'Lista municipios brasileiros',
    description:
      'Retorna municipios com codigo IBGE, estado e regiao. Codigos municipais sao usados nas consultas de sobrenomes por municipio.',
  })
  getMunicipios(): Promise<MunicipioDto[]> {
    return this.localidades.getMunicipios();
  }

  @Get('estados/:uf/municipios')
  @ApiOperation({ summary: 'Lista municipios de uma UF' })
  @ApiParam({ name: 'uf', example: 'SP' })
  getMunicipiosByUf(@Param('uf') uf: string): Promise<MunicipioDto[]> {
    return this.localidades.getMunicipiosByUf(uf);
  }
}
