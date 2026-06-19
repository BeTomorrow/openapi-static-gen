import { IsString } from 'class-validator'

export class TokensRefreshBodyDto {
  @IsString() refreshToken!: string
}
