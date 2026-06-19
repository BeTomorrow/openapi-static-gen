import { FilmDto, FilmDtoProps } from '../../films/dto/film.dto.js'

export interface ScheduledFilmDtoProps extends FilmDtoProps {
  nextSessionDateByCinema: Record<string, string>
}

export class ScheduledFilmDto extends FilmDto {
  nextSessionDateByCinema!: Record<string, string>
}
