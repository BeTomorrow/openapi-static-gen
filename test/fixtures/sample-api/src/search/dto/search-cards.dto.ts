import { FilmDto } from '../../films/dto/film.dto.js'

export class FilmCardDto {
  type = 'film-card' as const
  film!: FilmDto
}

export class EventCardDto {
  type = 'event-card' as const
  eventId!: string
}
