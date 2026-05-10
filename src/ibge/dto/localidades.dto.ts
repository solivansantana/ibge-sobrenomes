import { ApiProperty } from '@nestjs/swagger';

export class EstadoDto {
  @ApiProperty({ example: 35 })
  id!: number;

  @ApiProperty({ example: 'SP' })
  sigla!: string;

  @ApiProperty({ example: 'Sao Paulo' })
  nome!: string;

  @ApiProperty({
    example: { id: 3, sigla: 'SE', nome: 'Sudeste' },
  })
  regiao!: {
    id: number;
    sigla: string;
    nome: string;
  };
}

export class MunicipioDto {
  @ApiProperty({ example: 3550308 })
  id!: number;

  @ApiProperty({ example: 'Sao Paulo' })
  nome!: string;

  @ApiProperty({ example: 35 })
  estadoId!: number;

  @ApiProperty({ example: 'SP' })
  estadoSigla!: string;

  @ApiProperty({ example: 'Sao Paulo' })
  estadoNome!: string;

  @ApiProperty({
    example: { id: 3, sigla: 'SE', nome: 'Sudeste' },
  })
  regiao!: {
    id: number;
    sigla: string;
    nome: string;
  };
}
