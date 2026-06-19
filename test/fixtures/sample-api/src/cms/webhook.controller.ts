import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { WebhookPayloadDto } from './dto/webhook-payload.dto.js'

@Controller('cms')
export class CmsWebhookController {
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async postWebhook(@Body() body: WebhookPayloadDto): Promise<void> {
    return
  }
}
