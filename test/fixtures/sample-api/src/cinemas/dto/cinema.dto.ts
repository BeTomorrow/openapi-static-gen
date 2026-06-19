export interface CinemaDtoProps {
  id: string
  slug: string
  name: string
}

export class CinemaDto {
  id!: string
  slug!: string
  name!: string
}

export type CinemaMinimalDtoProps = Pick<CinemaDtoProps, 'id' | 'name'>

export class CinemaMinimalDto {
  id!: string
  name!: string
}
