import { AttributeDto } from './attribute.dto.js'

export interface SessionDtoProps {
  id: string
  cinemaId: string
  isSoldOut: boolean
  sessionId: string
  filmId: string
  scheduledFilmId: string
  globalEventId: string | null
  attributes: AttributeDto[]
}

export class SessionDto {
  id!: string
  cinemaId!: string
  isSoldOut!: boolean
  sessionId!: string
  filmId!: string
  scheduledFilmId!: string
  globalEventId!: string | null
  attributes!: AttributeDto[]
}
