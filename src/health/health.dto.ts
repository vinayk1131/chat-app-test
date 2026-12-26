import { ApiProperty } from '@nestjs/swagger';

export class HealthStatusDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';
}

export class ReadinessStatusDto {
  @ApiProperty({ example: 'ready' })
  status!: 'ready';
}
