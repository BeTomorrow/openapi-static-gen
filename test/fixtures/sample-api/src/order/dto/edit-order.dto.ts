import { IsNumber, IsObject, IsOptional, IsString, Max } from 'class-validator'

export class EditOrderSessionDto {
  @IsString() sessionId!: string
  @IsObject() tickets!: Record<string, unknown>
  @IsObject() userTokenCards!: Record<string, unknown>
  @IsOptional() @IsNumber() @Max(10) nbUGCTickets?: number
  @IsObject() unitaryCandies!: Record<string, unknown>
  @IsObject() dealCandies!: Record<string, unknown>
  promoCodes!: string[]
}

export class EditOrderDto {
  @IsOptional() sessions?: EditOrderSessionDto[]
}
