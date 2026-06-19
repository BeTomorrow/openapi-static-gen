import { IsEnum, IsNumber, IsObject, IsString } from 'class-validator'

export enum PaymentIntentStatus {
  REQUIRES_PAYMENT_METHOD = 'requires_payment_method',
  REQUIRES_CONFIRMATION = 'requires_confirmation',
  REQUIRES_ACTION = 'requires_action',
  PROCESSING = 'processing',
  REQUIRES_CAPTURE = 'requires_capture',
  CANCELED = 'canceled',
  SUCCEEDED = 'succeeded',
}

export class PaymentIntentDto {
  @IsString() id!: string
  @IsNumber() amount!: number
  @IsObject() metadata!: Record<string, unknown>
  @IsEnum(PaymentIntentStatus) status!: PaymentIntentStatus
}
