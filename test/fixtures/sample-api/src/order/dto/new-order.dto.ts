import { Exclude, Type } from 'class-transformer'
import { ArrayNotEmpty, IsOptional, IsString, ValidateIf, ValidateNested } from 'class-validator'
import { OrderType } from '../enum/order-type.enum.js'
import { EditOrderSessionDto } from './edit-order.dto.js'

export abstract class NewOrderDto {
  protected abstract type: OrderType
  protected abstract subType: string | null
  abstract cinemaId: string
}

export class NewCinemaOrderDto extends NewOrderDto {
  @Exclude() protected type = OrderType.CINEMA_SESSIONS
  @Exclude() protected subType = null
  @IsString() cinemaId!: string
  @Type(() => EditOrderSessionDto)
  @ValidateNested({ each: true })
  @ValidateIf((obj) => !obj.clickAndCollectConcessions)
  @ArrayNotEmpty()
  sessions!: EditOrderSessionDto[]
  @IsOptional() clickAndCollectConcessions?: Record<string, unknown>
}
