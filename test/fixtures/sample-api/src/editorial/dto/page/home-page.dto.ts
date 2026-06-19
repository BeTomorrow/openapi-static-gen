import { Seo, SeoMetaData, SeoProps } from '../../../common/seo/types.js'
import { ContentDto, WithContent } from './content.dto.js'
import { FeaturedContentDto } from './featured-content.dto.js'
import { HighlightDto } from './highlight-content.dto.js'

export interface HomePageDtoProps extends SeoProps {
  featured: FeaturedContentDto[]
  highlight?: HighlightDto
  content: ContentDto[]
}

export class HomePageDto implements WithContent, Seo {
  featured!: FeaturedContentDto[]
  highlight?: HighlightDto
  content!: ContentDto[]
  metaData!: SeoMetaData
}
