import { CurrencyType } from '@config/static-types'
import { OrderType } from '../enum/order-type.enum.js'

export interface OrderDtoProps {
  id: string
  type: OrderType
  currencyCode: CurrencyType
}

export class OrderDto {
  id!: string
  type!: OrderType
  currencyCode!: CurrencyType
}
