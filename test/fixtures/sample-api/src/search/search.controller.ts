import { Controller, Get, Param, Query } from '@nestjs/common'
import { CollectionDto } from '../common/dto/collection.dto.js'
import { EventCardDto, FilmCardDto } from './dto/search-cards.dto.js'
import { SearchParamsDto } from './dto/search-params.dto.js'

@Controller('search')
export class SearchController {
  @Get('/:term')
  async search(
    @Param() params: SearchParamsDto,
    @Query('cinema-group') cinemaGroupSlug?: string,
    @Query('ref') ref?: string,
  ): Promise<CollectionDto<EventCardDto | FilmCardDto>> {
    return new CollectionDto([])
  }
}
