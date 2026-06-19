import { CinemaDto } from './cinema.dto.js'

export class CinemaGroupDto {
  id!: string
  name!: string
  cinemas!: CinemaDto[]
}
