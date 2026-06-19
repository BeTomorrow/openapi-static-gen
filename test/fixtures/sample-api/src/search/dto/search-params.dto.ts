import { IsString, MinLength } from 'class-validator'

export class SearchParamsDto {
  @IsString() @MinLength(2) term!: string
}
