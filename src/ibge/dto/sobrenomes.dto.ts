import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class RankingQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 30;

  @ApiPropertyOptional({
    description:
      'Busca textual aplicada preferencialmente sobre dados indexados/cacheados; o IBGE v3 nao e tratado como busca textual oficial.',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ['rank', 'frequencia', 'percent'] })
  @IsOptional()
  @IsIn(['rank', 'frequencia', 'percent'])
  sort?: 'rank' | 'frequencia' | 'percent';
}

export class SobrenomeMunicipiosQueryDto extends RankingQueryDto {
  @ApiPropertyOptional({ example: 'SP' })
  @IsOptional()
  @IsString()
  uf?: string;

  @ApiPropertyOptional({ enum: ['frequencia', 'percent', 'rank'] })
  @IsOptional()
  @IsIn(['frequencia', 'percent', 'rank'])
  orderBy: 'frequencia' | 'percent' | 'rank' = 'frequencia';

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction: 'asc' | 'desc' = 'desc';
}

export class SobrenomeRankingItemDto {
  @ApiProperty({ example: 'Silva' })
  sobrenome!: string;

  @ApiProperty({ example: 34030104 })
  frequencia!: number;

  @ApiProperty({ example: 16.7569 })
  percentual!: number;

  @ApiProperty({ example: { rank: 1 } })
  popularidade!: { rank: number };
}

export class SobrenomeNaoEncontradoDto {
  @ApiProperty({ example: false })
  found!: false;

  @ApiProperty({
    example: 'NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY',
  })
  reason!: string;

  @ApiProperty({
    example:
      'O sobrenome nao foi encontrado na base publica do IBGE ou pode ter sido omitido por regra de sigilo estatistico.',
  })
  message!: string;
}
