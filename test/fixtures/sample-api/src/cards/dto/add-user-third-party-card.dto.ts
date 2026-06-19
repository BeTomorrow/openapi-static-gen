import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator'

export enum UserThirdPartyCardType {
  LOYALTY = 'LOYALTY',
  PARTNER = 'PARTNER',
}

export class AddUserThirdPartyCardDto {
  @MaxLength(50) @IsString() @IsNotEmpty() cardNumber!: string
  @IsEnum(UserThirdPartyCardType) @IsNotEmpty() type!: UserThirdPartyCardType
}
