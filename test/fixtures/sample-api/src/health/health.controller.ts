import { Controller, Get } from '@nestjs/common'
import { HealthStatusDto } from './health-status.dto.js'

@Controller('health')
export class HealthController {
  @Get()
  check(): Promise<HealthStatusDto> {
    return Promise.resolve({ status: 'ok' })
  }
}
