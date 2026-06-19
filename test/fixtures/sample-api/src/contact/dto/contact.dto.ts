import { IsEmail, IsOptional, IsString } from 'class-validator'

export class ContactDto {
  @IsString() lastName!: string
  @IsString() firstName!: string
  @IsEmail() email!: string
  @IsOptional() @IsString() phoneNumber?: string
  @IsString() message!: string
}
