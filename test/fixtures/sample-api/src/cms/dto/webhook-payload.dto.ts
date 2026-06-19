import { IsOptional, IsString } from 'class-validator'

/** Body shape for POST /cms/webhook. */
export class WebhookPayloadDto {
  @IsString() type!: string
  @IsOptional() @IsString() masterRef?: string
  /** Present on signed webhooks; null on test-trigger payloads. */
  @IsOptional() secret?: string | null
}
