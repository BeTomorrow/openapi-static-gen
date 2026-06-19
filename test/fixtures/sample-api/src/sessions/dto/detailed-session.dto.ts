import { FilmDto } from '../../films/dto/film.dto.js'
import { CinemaDto } from '../../cinemas/dto/cinema.dto.js'
import { SessionDto, SessionDtoProps } from './session.dto.js'

export interface DetailedSessionDtoProps extends SessionDtoProps {
  film: FilmDto
  cinema: CinemaDto
}

export class DetailedSessionDto extends SessionDto {
  film!: FilmDto
  cinema!: CinemaDto
}
