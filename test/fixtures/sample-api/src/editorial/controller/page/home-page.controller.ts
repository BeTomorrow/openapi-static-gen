import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common'
import { ContentDto } from '../../dto/page/content.dto.js'
import { HomePageDto } from '../../dto/page/home-page.dto.js'

@Controller('home-page')
export class HomePageController {
  /**
   * Load the home page content.
   * @param ref Preview reference for draft content
   * @param cinemaGroup Locale group used to localize page content
   * @returns Assembled home page with featured blocks and metadata
   */
  @Get()
  async getHome(
    @Query('ref') ref?: string,
    @Query('cinema-group') cinemaGroup?: string,
  ): Promise<HomePageDto> {
    return { featured: [], content: [], metaData: {} } as HomePageDto
  }

  @Get('/slugs')
  async getSlugsOfHomePage(): Promise<string[]> {
    return []
  }

  /**
   * @throws NotFoundException When the slug does not match any section
   */
  @Get(':slug')
  async getHomePart(
    @Param('slug') slug: string,
    @Query('ref') ref?: string,
    @Query('cinema-group') cinemaGroup?: string,
  ): Promise<ContentDto> {
    if (!slug) {
      throw new NotFoundException()
    }
    return { type: 'film-list' } as ContentDto
  }
}
