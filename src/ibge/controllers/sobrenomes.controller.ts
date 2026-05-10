import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from "@nestjs/swagger";
import {
  RankingQueryDto,
  SobrenomeMunicipiosQueryDto,
  SobrenomeRankingItemDto,
} from "../dto/sobrenomes.dto";
import { SobrenomesService } from "../services/sobrenomes.service";
import { PaginatedResponse } from "../../common/utils/pagination";

@ApiTags("Sobrenomes")
@Controller("api/v1/sobrenomes")
export class SobrenomesController {
  constructor(private readonly sobrenomes: SobrenomesService) {}

  @Get("ranking/brasil")
  @ApiOperation({
    summary: "Ranking nacional de sobrenomes",
    description:
      "Consulta a localidade 0 do endpoint v3 empirico de nomes/sobrenomes do IBGE Censo 2022. Localidade 0 representa Brasil.",
  })
  getRankingBrasil(
    @Query() query: RankingQueryDto,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    return this.sobrenomes.getRankingBrasil(query);
  }

  @Get("ranking/estados/:uf")
  @ApiOperation({
    summary: "Ranking de sobrenomes por estado",
    description:
      "Aceita UF como SP, RJ ou MG, converte para o codigo IBGE do estado e consulta o ranking da localidade.",
  })
  @ApiParam({ name: "uf", example: "SP" })
  getRankingEstado(
    @Param("uf") uf: string,
    @Query() query: RankingQueryDto,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    return this.sobrenomes.getRankingByUf(uf, query);
  }

  @Get("ranking/municipios/:municipio")
  @ApiOperation({
    summary: "Ranking de sobrenomes por municipio",
    description:
      "Aceita o codigo IBGE ou o nome do municipio. Quando buscar por nome, informe uf para desambiguar municipios homonimos.",
  })
  @ApiParam({ name: "municipio", example: "Sao Paulo" })
  @ApiQuery({ name: "uf", required: false, example: "SP" })
  getRankingMunicipio(
    @Param("municipio") municipio: string,
    @Query() query: RankingQueryDto,
    @Query("uf") uf?: string,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    return this.sobrenomes.getRankingByMunicipio(municipio, query, uf);
  }

  @Get(":sobrenome/estados")
  @ApiOperation({
    summary: "Presenca de um sobrenome por estado",
    description:
      "Retorna encontrado=true/false por UF. Ausencia nao significa frequencia zero; pode indicar ausencia na base publica ou sigilo estatistico.",
  })
  getSobrenomeEstados(@Param("sobrenome") sobrenome: string) {
    return this.sobrenomes.getSobrenomeEstados(sobrenome);
  }

  @Get(":sobrenome/estados/:uf")
  @ApiOperation({
    summary: "Busca um sobrenome em um estado especifico",
    description:
      "Aceita UF como SP, RJ ou MG e retorna a presenca do sobrenome apenas nessa localidade.",
  })
  @ApiParam({ name: "sobrenome", example: "Silva" })
  @ApiParam({ name: "uf", example: "SP" })
  getSobrenomeEstado(
    @Param("sobrenome") sobrenome: string,
    @Param("uf") uf: string,
  ) {
    return this.sobrenomes.getSobrenomeEstado(sobrenome, uf);
  }

  @Get(":sobrenome/municipios")
  @ApiOperation({
    summary: "Presenca de um sobrenome por municipio",
    description:
      "Nao varre todos os municipios do Brasil em tempo real. Sem dados indexados, informe uf para limitar a consulta por estado.",
  })
  @ApiQuery({ name: "uf", required: false, example: "SP" })
  getSobrenomeMunicipios(
    @Param("sobrenome") sobrenome: string,
    @Query() query: SobrenomeMunicipiosQueryDto,
  ) {
    return this.sobrenomes.getSobrenomeMunicipios(sobrenome, query);
  }

  @Get(":sobrenome/municipios/:municipio")
  @ApiOperation({
    summary: "Busca um sobrenome em um municipio especifico",
    description:
      "Aceita o codigo IBGE ou o nome do municipio. Quando buscar por nome, informe uf para desambiguar municipios homonimos.",
  })
  @ApiParam({ name: "sobrenome", example: "Silva" })
  @ApiParam({ name: "municipio", example: "Sao Paulo" })
  @ApiQuery({ name: "uf", required: false, example: "SP" })
  getSobrenomeMunicipio(
    @Param("sobrenome") sobrenome: string,
    @Param("municipio") municipio: string,
    @Query("uf") uf?: string,
  ) {
    return this.sobrenomes.getSobrenomeMunicipio(sobrenome, municipio, uf);
  }

  @Get(":sobrenome")
  @ApiOperation({
    summary: "Visao nacional consolidada de um sobrenome",
    description:
      "Busca o sobrenome no ranking nacional. Se nao encontrar, retorna motivo NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY sem inferir frequencia zero.",
  })
  @ApiParam({ name: "sobrenome", example: "Silva" })
  getSobrenomeBrasil(@Param("sobrenome") sobrenome: string) {
    return this.sobrenomes.getSobrenomeBrasil(sobrenome);
  }
}
