import { BoundariesDto } from '../../../common/dto/boundaries.dto.js'
import { ScheduledFilmDto } from '../../../sessions/dto/scheduled-film.dto.js'

export class EventListDto {
  type = 'event-list' as const
  title!: string
}

export class ExternalLinkListDto {
  type = 'external-link-list' as const
  title!: string
}

export class ExternalLinkCardDto {
  type = 'external-link-card' as const
  title!: string
}

export class MixedContentListGroupByRatingDto {
  type = 'mixed-by-rating' as const
  title!: string
}

export class AdvertisementCardDto {
  type = 'advertisement-card' as const
  title!: string
}

export class FilmAndEventListDto {
  type = 'film-and-event-list' as const
  title!: string
}

export class BannerDto {
  type = 'banner' as const
  title!: string
}

export class FilmListDto {
  type = 'film-list' as const
  slug!: string
  title!: string
  boundaries!: BoundariesDto
  films!: ScheduledFilmDto[]
}

export type ContentDto =
  | FilmListDto
  | EventListDto
  | ExternalLinkListDto
  | ExternalLinkCardDto
  | MixedContentListGroupByRatingDto
  | AdvertisementCardDto
  | FilmAndEventListDto
  | BannerDto

export interface WithContent {
  content: ContentDto[]
}
