import { Controller, Get, Query } from '@nestjs/common'
import { CollectionDto } from '../common/dto/collection.dto.js'
import { CinemaGroupDto } from './dto/cinema-group.dto.js'

@Controller('cinema-groups')
export class CinemaGroupsController {
  @Get()
  async getCinemas(@Query('ref') ref?: string): Promise<CollectionDto<CinemaGroupDto>> {
    return new CollectionDto([])
  }
}
