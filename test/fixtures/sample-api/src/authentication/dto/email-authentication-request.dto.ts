import { IsEmail, IsString } from 'class-validator'

export class EmailAuthenticationRequestDto {
  @IsEmail() email!: string
  @IsString() password!: string
}
