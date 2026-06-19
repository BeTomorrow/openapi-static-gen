import { IsDateString, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator'
import { gender, type Gender } from '../../integration/dto/create-member.js'

export class CreateMemberPayloadDto {
  @IsEmail() @IsNotEmpty() email!: string
  @IsString() @IsNotEmpty() firstName!: string
  @IsString() @IsNotEmpty() lastName!: string
  @IsString() password!: string
  @IsOptional() @IsDateString() birthDate?: string
  @IsOptional() @IsString() @IsIn(gender) gender?: Gender
}
