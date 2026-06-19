import { Controller, Get } from '@nestjs/common'
import { ItemGenreDto } from './dto/item-genre.dto.js'

@Controller('catalog')
export class CatalogGenresController {
  @Get('/genres')
  async getGenres(): Promise<ItemGenreDto> {
    return new ItemGenreDto(1, 'Action', ['adventure'])
  }
}
